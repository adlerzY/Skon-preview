import { NextRequest, NextResponse } from "next/server";
import { fetchGraphQLWithErrors } from "@/lib/graphql/rawFetch";
import { REQUEST_PASSWORD_RESET_MUTATION } from "@/lib/graphql/auth";
import { guardRequest } from "@/lib/security/guard";
import { readJsonBody, requestBodyErrorResponse } from "@/lib/requestBody";

export async function POST(request: NextRequest) {
  try {
    const body = await readJsonBody(request, 2 * 1024);
    const identifier = typeof body?.identifier === "string" ? body.identifier.trim().slice(0, 190) : "";

    if (!identifier) {
      return NextResponse.json({ error: "شماره موبایل یا ایمیل را وارد کنید" }, { status: 400 });
    }

    const blocked = await guardRequest(request, "reset-request", { identifier });
    if (blocked) return blocked;

    const { data, errorMessage } = await fetchGraphQLWithErrors(REQUEST_PASSWORD_RESET_MUTATION, { identifier });

    if (!data?.requestPasswordReset?.success) {
      return NextResponse.json({ error: errorMessage || "ارسال کد بازیابی با خطا مواجه شد" }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      channel: data.requestPasswordReset.channel ?? (identifier.includes("@") ? "email" : "sms"),
      cooldownSeconds: data.requestPasswordReset.cooldownSeconds ?? 60,
    });
  } catch (error) {
    const bodyError = requestBodyErrorResponse(error);
    if (bodyError) return bodyError;
    console.error("Request password reset error:", error);
    return NextResponse.json({ error: "خطا در ارتباط با سرور" }, { status: 500 });
  }
}