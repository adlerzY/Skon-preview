"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";

type Role = "customer" | "admin";

export function sandboxRequest(data: Record<string, unknown>) {
  return fetch("/api/sandbox/order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    cache: "no-store",
  });
}

export default function SandboxSession({ role, children }: { role: Role; children: ReactNode }) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    sandboxRequest({ action: "session", role })
      .then((response) => { if (current) setSignedIn(response.ok); })
      .catch(() => { if (current) setSignedIn(false); });
    return () => { current = false; };
  }, [role]);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError("");
    try {
      const response = await sandboxRequest({
        action: "login", role, username: data.get("username"), password: data.get("password"),
        code: role === "admin" ? data.get("code") : "",
      });
      if (response.ok) setSignedIn(true);
      else setError(response.status === 429 ? "کمی بعد دوباره تلاش کنید." : "ورود آزمایشی انجام نشد.");
    } catch {
      setError("ارتباط با Sandbox برقرار نشد.");
    } finally {
      form.reset();
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);
    setError("");
    try {
      const response = await sandboxRequest({ action: "logout", role });
      if (!response.ok) throw new Error();
      setSignedIn(false);
    } catch {
      setError("خروج انجام نشد. دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  if (signedIn === null) return <p role="status">بررسی نشست آزمایشی…</p>;
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4">
      {signedIn ? (
        <>
          <button type="button" disabled={busy} onClick={() => void logout()}>خروج از Sandbox</button>
          {children}
        </>
      ) : (
        <form className="grid gap-3" onSubmit={login}>
          <h1>{role === "admin" ? "ورود ادمین آزمایشی" : "ورود مشتری آزمایشی"}</h1>
          <label>نام کاربری <input name="username" required maxLength={100} autoComplete="username" /></label>
          <label>رمز <input name="password" type="password" required maxLength={256} autoComplete="current-password" /></label>
          {role === "admin" && (
            <label>کد Authenticator <input name="code" required pattern="[0-9]{6}" inputMode="numeric" autoComplete="one-time-code" /></label>
          )}
          <button type="submit" disabled={busy}>ورود</button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
