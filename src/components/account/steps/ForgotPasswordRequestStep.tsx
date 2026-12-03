"use client";

import { useState } from "react";
import { secureFetch } from "@/lib/secureFetch";
import { Loader2, ArrowRight, KeyRound } from "lucide-react";

export default function ForgotPasswordRequestStep({
  onBack,
  onCodeSent,
}: {
  onBack: () => void;
  onCodeSent: (identifier: string, channel: string, cooldownSeconds: number) => void;
}) {
  const [identifier, setIdentifier] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const trimmed = identifier.trim();
    if (!trimmed) {
      setError("شماره موبایل یا ایمیل را وارد کنید");
      return;
    }

    setIsLoading(true);
    try {
      const res = await secureFetch("/api/auth/password/request-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: trimmed }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data?.error || "ارسال کد بازیابی با خطا مواجه شد");
        return;
      }

      onCodeSent(trimmed, data.channel ?? "sms", data.cooldownSeconds ?? 60);
    } catch {
      setError("خطا در ارتباط با سرور");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      <button
        type="button"
        onClick={onBack}
        className="self-start flex items-center gap-1 text-xs text-brand-m_khonsa hover:text-white transition-colors"
      >
        <ArrowRight size={14} />
        بازگشت به ورود
      </button>

      {error && (
        <p className="text-xs text-red-500 font-medium bg-red-500/10 border border-red-500/20 p-3 text-center">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-bold text-brand-surface_m">شماره موبایل یا ایمیل</label>
        <div className="relative">
          <KeyRound size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-surface_m" />
          <input
            type="text"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            dir="ltr"
            placeholder="09123456789 یا you@example.com"
            className="w-full bg-brand-bg border border-brand-surface_hover pr-10 pl-3 py-3 text-sm text-brand-active text-left focus:outline-none focus:border-brand-blue transition-colors"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={isLoading}
        className="bg-brand-blue hover:bg-[#0062d1] disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold py-3 flex items-center justify-center gap-2 transition-colors"
      >
        {isLoading && <Loader2 size={16} className="animate-spin" />}
        {isLoading ? "در حال ارسال..." : "ارسال کد بازیابی"}
      </button>
    </form>
  );
}
