import "server-only";
import { Redis } from "@upstash/redis";

export type CounterOp =
  | { type: "hit"; key: string; ttl: number }
  | { type: "peek"; key: string };

const url = process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN;
const redis = url && token ? new Redis({ url, token }) : null;

const memory = new Map<string, { value: number; expiresAt: number }>();
let lastSweep = Date.now();
let warned = false;

function warnOnce(error?: unknown) {
  if (warned) return;
  warned = true;
  console.error("[security] Redis در دسترس نیست؛ شمارنده‌ها موقتاً در حافظه محلی هستند (fail-open).", error ?? "");
}

function sweep(now: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [key, entry] of memory) if (entry.expiresAt <= now) memory.delete(key);
}

function memoryRun(ops: CounterOp[]): number[] {
  const now = Date.now();
  sweep(now);
  return ops.map((op) => {
    const entry = memory.get(op.key);
    const live = entry && entry.expiresAt > now ? entry : undefined;
    if (op.type === "peek") return live?.value ?? 0;
    if (!live) {
      memory.set(op.key, { value: 1, expiresAt: now + op.ttl * 1000 });
      return 1;
    }
    live.value += 1;
    return live.value;
  });
}

export async function runCounters(ops: CounterOp[]): Promise<number[]> {
  if (ops.length === 0) return [];

  if (redis) {
    try {
      const pipeline = redis.pipeline();
      for (const op of ops) {
        if (op.type === "hit") {
          pipeline.incr(op.key);
          pipeline.expire(op.key, op.ttl, "NX");
        } else {
          pipeline.get(op.key);
        }
      }
      const raw = (await pipeline.exec()) as unknown[];
      let i = 0;
      return ops.map((op) => {
        const value = Number(raw[i]) || 0;
        i += op.type === "hit" ? 2 : 1;
        return value;
      });
    } catch (error) {
      warnOnce(error);
    }
  } else if (process.env.NODE_ENV === "production") {
    warnOnce();
  }

  return memoryRun(ops);
}

export async function setFlag(key: string, ttlSeconds: number): Promise<void> {
  if (redis) {
    try {
      await redis.set(key, "1", { ex: ttlSeconds });
      return;
    } catch (error) {
      warnOnce(error);
    }
  }
  memory.set(key, { value: 1, expiresAt: Date.now() + ttlSeconds * 1000 });
}