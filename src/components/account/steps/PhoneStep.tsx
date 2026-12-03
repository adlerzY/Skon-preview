"use client";

import { useState } from "react";
import Link from "next/link";
import { DEFAULT_REGION } from "@/lib/regions";
import { secureFetch } from "@/lib/secureFetch";
import { Loader2, Phone } from "lucide-react";

export default function PhoneStep({
  onOtpSent,
}: {
  onOtpSent: (phone: string, cooldownSeconds: number) => void;
}) {
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const trimmed = phone.trim();
    if (!/^09\d{9}$/.test(trimmed)) {
      setError("شماره موبایل را به‌درستی وارد کنید (مثلاً ۰۹۱۲۳۴۵۶۷۸۹)");
      return;
    }

    setIsLoading(true);
    try {
      const res = await secureFetch("/api/auth/phone/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: trimmed, website }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data?.error || "ارسال کد با خطا مواجه شد");
        return;
      }

      onOtpSent(trimmed, data.cooldownSeconds ?? 60);
    } catch {
      setError("خطا در ارتباط با سرور. اتصال اینترنت خود را بررسی کنید");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      {error && (
        <p className="text-xs text-red-500 font-medium bg-red-500/10 border border-red-500/20 p-3 text-center">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-bold text-brand-surface_m">
          شماره موبایل
        </label>
        <div className="relative">
          <Phone
            size={16}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-surface_m"
          />
          <input
            type="tel"
            inputMode="numeric"
            value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/[^\d]/g, ""))}
            autoComplete="tel"
            dir="ltr"
            placeholder="09123456789"
            maxLength={11}
            className="w-full bg-brand-bg border border-brand-surface_hover pr-10 pl-3 py-3 text-sm text-brand-active text-left focus:outline-none focus:border-brand-blue transition-colors"
          />
        </div>
      </div>

      <input
        type="text"
        name="website"
        value={website}
        onChange={(e) => setWebsite(e.target.value)}
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="sr-only"
      />

      <button
        type="submit"
        disabled={isLoading}
        className="bg-brand-blue hover:bg-[#0062d1] disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold py-3 flex items-center justify-center gap-2 transition-colors"
      >
        {isLoading && <Loader2 size={16} className="animate-spin" />}
        {isLoading ? "در حال ارسال کد..." : "دریافت کد تأیید"}
      </button>

      <p className="text-center text-[11px] leading-6 text-brand-surface_m">
        با ادامه،{" "}
        <Link
          href={`/${DEFAULT_REGION}/terms`}
          target="_blank"
          className="font-bold text-brand-blue hover:text-white"
        >
          قوانین و مقررات
        </Link>{" "}
        را می‌پذیرید.
      </p>
    </form>
  );
}
