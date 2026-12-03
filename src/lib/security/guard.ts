import "server-only";
import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getClientIp } from "@/lib/rateLimit";
import { runCounters, setFlag, type CounterOp } from "./counters";
import { turnstileConfigured, verifyTurnstile } from "./turnstile";
import { DEVICE_COOKIE } from "./constants";

export type GuardScope = "otp-request" | "login" | "reset-request" | "content";

type Pair = readonly [soft: number, hard: number];

interface Policy {
  window: number;
  ip: Pair;
  device: Pair;
  id: Pair;
  global: number;
  failIp: number;
  failId: number;
}

const POLICIES: Record<GuardScope, Policy> = {
  "otp-request":   { window: 600,  ip: [100, 500], device: [3, 8],   id: [3, 5],   global: 400,  failIp: 999, failId: 999 },
  "login":         { window: 600,  ip: [120, 600], device: [10, 30], id: [6, 20],  global: 1500, failIp: 120, failId: 3 },
  "reset-request": { window: 600,  ip: [60, 300],  device: [3, 8],   id: [3, 5],   global: 200,  failIp: 999, failId: 999 },
  "content":       { window: 3600, ip: [120, 600],  device: [8, 40],  id: [10, 60], global: 800,  failIp: 999, failId: 999 },
};

const PASS_TTL_SECONDS = 10 * 60;
const BOT_UA = /curl|wget|python|httpclient|axios|node-fetch|undici|go-http|java\/|libwww|scrapy|headless|phantom|selenium|puppeteer|playwright|postman/i;
const DID_FORMAT = /^[0-9a-f-]{36}$/i;
const noStore = { "Cache-Control": "no-store" };

const sha = (value: string) => createHash("sha256").update(value).digest("hex").slice(0, 24);

function ipBucket(ip: string): string {
  if (!ip.includes(":")) return ip;
  if (ip.toLowerCase().startsWith("::ffff:")) return ip.slice(7);
  const [head, tail = ""] = ip.split("::");
  const h = head ? head.split(":") : [];
  const t = tail ? tail.split(":") : [];
  const full = ip.includes("::") ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t] : h;
  return full.slice(0, 4).map((part) => part || "0").join(":") + "::/64";
}

function normalizeIdentifier(raw?: string | null): string {
  if (!raw) return "";
  const value = raw
    .trim()
    .toLowerCase()
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));
  if (!value.includes("@")) {
    const digits = value.replace(/\D/g, "");
    if (digits.length >= 10) return digits.slice(-10);
  }
  return value.slice(0, 190);
}

function botScore(request: NextRequest, hasDevice: boolean): number {
  let score = 0;
  const ua = request.headers.get("user-agent") ?? "";
  if (!ua || BOT_UA.test(ua)) score += 3;
  if (!request.headers.get("accept-language")) score += 1;
  if (!hasDevice) score += 2;
  return score;
}

const tooMany = () =>
  NextResponse.json(
    { error: "تعداد درخواست‌ها بیش از حد مجاز است؛ چند دقیقه بعد دوباره تلاش کنید.", code: "RATE_LIMITED" },
    { status: 429, headers: { ...noStore, "Retry-After": "120" } }
  );

const blocked = () =>
  NextResponse.json({ error: "درخواست شما پذیرفته نشد.", code: "BLOCKED" }, { status: 403, headers: noStore });

const challenge = () =>
  NextResponse.json(
    {
      error: "برای ادامه، تأیید امنیتی لازم است. اگر کادر تأیید نمایش داده نشد، صفحه را رفرش کنید و دوباره تلاش کنید.",
      code: "CHALLENGE_REQUIRED",
    },
    { status: 403, headers: noStore }
  );

export async function guardRequest(
  request: NextRequest,
  scope: GuardScope,
  opts: { identifier?: string | null } = {}
): Promise<NextResponse | null> {
  const p = POLICIES[scope];
  const rawIp = getClientIp(request);
  const ip = rawIp !== "unknown" ? ipBucket(rawIp) : "";

  const didRaw = request.cookies.get(DEVICE_COOKIE)?.value ?? "";
  const did = DID_FORMAT.test(didRaw) ? didRaw : "";
  const identifier = normalizeIdentifier(opts.identifier);
  const idKey = identifier ? sha(identifier) : "";
  const ua = request.headers.get("user-agent") ?? "";
  const who = did || sha(`${ip}|${ua}`);
  const score = botScore(request, Boolean(did));

  const ops: CounterOp[] = [];
  const at: Record<string, number> = {};
  const add = (name: string, op: CounterOp) => {
    at[name] = ops.length;
    ops.push(op);
  };

  if (ip) {
    add("ip", { type: "hit", key: `g:${scope}:ip:${ip}`, ttl: p.window });
    add("failIp", { type: "peek", key: `f:${scope}:ip:${ip}` });
  }
  if (did) add("dev", { type: "hit", key: `g:${scope}:dev:${did}`, ttl: p.window });
  if (idKey) {
    add("id", { type: "hit", key: `g:${scope}:id:${idKey}`, ttl: p.window });
    add("failId", { type: "peek", key: `f:${scope}:id:${idKey}` });
  }
  add("all", { type: "hit", key: `g:${scope}:all`, ttl: 3600 });
  add("pass", { type: "peek", key: `pass:${scope}:${who}` });

  const result = await runCounters(ops);
  const v = (name: string) => (name in at ? result[at[name]] : 0);

  const ipN = v("ip"), devN = v("dev"), idN = v("id"), glN = v("all");
  const failIp = v("failIp"), failId = v("failId");
  const passed = v("pass") > 0;

  if (ipN > p.ip[1] || devN > p.device[1] || idN > p.id[1]) {
    console.warn(`[guard] hard-limit scope=${scope} ip=${ip ? sha(ip) : "-"} id=${idKey || "-"}`);
    return tooMany();
  }

  if (score >= 6) {
    console.warn(`[guard] bot-score=${score} scope=${scope}`);
    return blocked();
  }

  const soft =
    score >= 3 ||
    ipN > p.ip[0] ||
    devN > p.device[0] ||
    idN > p.id[0] ||
    glN > p.global ||
    failIp >= p.failIp ||
    failId >= p.failId;

  if (!soft || passed) return null;
  if (!turnstileConfigured()) return null;

  const mild =
    Boolean(did) &&
    score < 3 &&
    devN <= p.device[0] * 2 &&
    idN <= p.id[0] * 2 &&
    glN <= p.global * 2 &&
    failId <= p.failId * 2;

  const token = request.headers.get("x-turnstile-token");
  if (token) {
    const verdict = await verifyTurnstile(token, ip ? rawIp : undefined);
    if (verdict === "ok") {
      await setFlag(`pass:${scope}:${who}`, PASS_TTL_SECONDS);
      return null;
    }
    if (verdict === "unavailable") return mild ? null : challenge();
    return challenge();
  }

  if (request.headers.get("x-challenge-unavailable") === "1" && mild) return null;
  return challenge();
}

export async function noteFailure(request: NextRequest, scope: GuardScope, identifier?: string | null): Promise<void> {
  const p = POLICIES[scope];
  const rawIp = getClientIp(request);
  const ip = rawIp !== "unknown" ? ipBucket(rawIp) : "";
  const id = normalizeIdentifier(identifier);
  const ops: CounterOp[] = [];
  if (ip) ops.push({ type: "hit", key: `f:${scope}:ip:${ip}`, ttl: p.window });
  if (id) ops.push({ type: "hit", key: `f:${scope}:id:${sha(id)}`, ttl: p.window });
  await runCounters(ops);
}

function cleanText(text: string) {
  return text.replace(/\s+/g, " ").trim().toLowerCase();
}

function dupKey(userKey: string | number, target: string | number, clean: string) {
  return `dup:${userKey}:${target}:${sha(clean)}`;
}

export async function contentGuard(
  userKey: string | number | null,
  text: string,
  opts: { target?: string | number; links?: boolean } = {}
): Promise<NextResponse | null> {
  const clean = cleanText(text);

  if (opts.links !== false) {
    const links = (clean.match(/https?:\/\/|www\.|t\.me\/|wa\.me\//g) ?? []).length;
    if (links > 3) {
      return NextResponse.json({ error: "درج لینک‌های متعدد در متن مجاز نیست." }, { status: 400, headers: noStore });
    }
  }
  if (/(.)\1{39,}/u.test(clean)) {
    return NextResponse.json({ error: "متن واردشده معتبر نیست." }, { status: 400, headers: noStore });
  }

  if (userKey && clean.length >= 20) {
    const [count] = await runCounters([{ type: "peek", key: dupKey(userKey, opts.target ?? 0, clean) }]);
    if (count > 0) {
      return NextResponse.json({ error: "این متن را قبلاً ارسال کرده‌اید." }, { status: 409, headers: noStore });
    }
  }
  return null;
}

export async function markContent(userKey: string | number | null, text: string, target: string | number = 0): Promise<void> {
  const clean = cleanText(text);
  if (!userKey || clean.length < 20) return;
  await runCounters([{ type: "hit", key: dupKey(userKey, target, clean), ttl: 6 * 3600 }]);
}
