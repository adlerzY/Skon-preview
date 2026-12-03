"use client";

type TurnstileApi = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const LOAD_TIMEOUT_MS = 5000;
const SOLVE_TIMEOUT_MS = 90_000;

let scriptPromise: Promise<boolean> | null = null;

function loadScript(): Promise<boolean> {
  if (typeof window === "undefined" || !SITE_KEY) return Promise.resolve(false);
  if (window.turnstile) return Promise.resolve(true);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<boolean>((resolve) => {
    const script = document.createElement("script");
    const timer = window.setTimeout(() => {
      scriptPromise = null;
      script.remove();
      resolve(false);
    }, LOAD_TIMEOUT_MS);

    script.src = SCRIPT_SRC;
    script.async = true;
    script.onload = () => {
      window.clearTimeout(timer);
      resolve(Boolean(window.turnstile));
    };
    script.onerror = () => {
      window.clearTimeout(timer);
      scriptPromise = null;
      script.remove();
      resolve(false);
    };
    document.head.appendChild(script);
  });

  return scriptPromise;
}

export function warmChallenge() {
  void loadScript();
}

async function solveChallenge(): Promise<string | null> {
  if (!(await loadScript()) || !window.turnstile) return null;
  const api = window.turnstile;

  return new Promise<string | null>((resolve) => {
    const overlay = document.createElement("div");
    overlay.dir = "rtl";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    const hide = "position:fixed;inset:0;z-index:100050;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.7);padding:16px;visibility:hidden;opacity:0;pointer-events:none";
    const show = "position:fixed;inset:0;z-index:100050;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.7);padding:16px;visibility:visible;opacity:1;pointer-events:auto";
    overlay.style.cssText = hide;

    const card = document.createElement("div");
    card.style.cssText = "background:#1a1c23;border:1px solid #313339;border-radius:5px;padding:20px;max-width:340px;width:100%;text-align:center;color:#fff";

    const title = document.createElement("p");
    title.textContent = "برای ادامه، تأیید امنیتی را انجام دهید";
    title.style.cssText = "margin:0 0 14px;font-size:13px;font-weight:700";

    const box = document.createElement("div");
    box.style.cssText = "display:flex;justify-content:center;min-height:65px";

    card.append(title, box);
    overlay.append(card);
    document.body.append(overlay);

    let widgetId: string | null = null;
    let done = false;

    const finish = (token: string | null) => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      try {
        if (widgetId !== null) api.remove(widgetId);
      } catch {}
      overlay.remove();
      resolve(token);
    };

    const timer = window.setTimeout(() => finish(null), SOLVE_TIMEOUT_MS);

    try {
      widgetId = api.render(box, {
        sitekey: SITE_KEY,
        theme: "dark",
        language: "fa",
        appearance: "interaction-only",
        callback: (token: string) => finish(token),
        "error-callback": () => finish(null),
        "timeout-callback": () => finish(null),
        "unsupported-callback": () => finish(null),
        "before-interactive-callback": () => {
          overlay.style.cssText = show;
        },
      });
    } catch {
      finish(null);
    }
  });
}

export async function secureFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const first = await fetch(input, init);
  if (first.status !== 403) return first;

  const data = await first.clone().json().catch(() => null);
  if (data?.code !== "CHALLENGE_REQUIRED") return first;

  const token = await solveChallenge();
  const headers = new Headers(init.headers);
  if (token) headers.set("x-turnstile-token", token);
  else headers.set("x-challenge-unavailable", "1");

  return fetch(input, { ...init, headers });
}