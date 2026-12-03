import { NextRequest, NextResponse } from "next/server";
import { fetchGraphQLWithErrors } from "@/lib/graphql/rawFetch";
import { REQUEST_PHONE_OTP_MUTATION } from "@/lib/graphql/auth";
import { guardRequest } from "@/lib/security/guard";
import { readJsonBody, requestBodyErrorResponse } from "@/lib/requestBody";

const toEnglishDigits = (value: string) =>
  value
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));

export async function POST(request: NextRequest) {
  try {
    const body = await readJsonBody(request, 2 * 1024);
    const website = typeof body?.website === "string" ? body.website.trim() : "";
    if (website !== "") {
      return NextResponse.json({ success: true, cooldownSeconds: 60 });
    }

    const phone = toEnglishDigits(typeof body?.phone === "string" ? body.phone : "").replace(/\s/g, "");
    if (!/^(?:\+?98|0098|0)?9\d{9}$/.test(phone)) {
      return NextResponse.json({ error: "شماره موبایل را به‌درستی وارد کنید" }, { status: 400 });
    }

    const blocked = await guardRequest(request, "otp-request", { identifier: phone });
    if (blocked) return blocked;

    const { data, errorMessage } = await fetchGraphQLWithErrors(REQUEST_PHONE_OTP_MUTATION, { phone });

    if (!data?.requestPhoneOtp?.success) {
      return NextResponse.json({ error: errorMessage || "ارسال کد با خطا مواجه شد" }, { status: 400 });
    }

    return NextResponse.json({ success: true, cooldownSeconds: data.requestPhoneOtp.cooldownSeconds ?? 60 });
  } catch (error) {
    const bodyError = requestBodyErrorResponse(error);
    if (bodyError) return bodyError;
    console.error("Request phone OTP error:", error);
    return NextResponse.json({ error: "خطا در ارتباط با سرور" }, { status: 500 });
  }
}