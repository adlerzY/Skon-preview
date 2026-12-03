import { NextRequest, NextResponse } from "next/server";
import { fetchGraphQLWithErrors } from "@/lib/graphql/rawFetch";
import { LOGIN_WITH_PASSWORD_MUTATION } from "@/lib/graphql/auth";
import { completeLogin } from "@/lib/auth/completeLogin";
import { guardRequest, noteFailure } from "@/lib/security/guard";
import { readJsonBody, requestBodyErrorResponse } from "@/lib/requestBody";

export async function POST(request: NextRequest) {
  try {
    const body = await readJsonBody(request, 4 * 1024);
    const identifier = typeof body?.identifier === "string" ? body.identifier.trim().slice(0, 190) : "";
    const password = typeof body?.password === "string" ? body.password.slice(0, 256) : "";

    if (!identifier || !password) {
      return NextResponse.json({ error: "شماره موبایل یا ایمیل و رمز عبور الزامی است" }, { status: 400 });
    }

    const blocked = await guardRequest(request, "login", { identifier });
    if (blocked) return blocked;

    const { data, errorMessage } = await fetchGraphQLWithErrors(LOGIN_WITH_PASSWORD_MUTATION, { identifier, password });

    const result = data?.loginWithPassword;
    if (!result) {
      await noteFailure(request, "login", identifier);
      return NextResponse.json({ error: errorMessage || "اطلاعات ورود اشتباه است" }, { status: 401 });
    }

    if (result.requiresAdminTotp || result.requiresAdminTotpSetup) {
      return NextResponse.json({
        requiresAdminTotp: Boolean(result.requiresAdminTotp),
        requiresAdminTotpSetup: Boolean(result.requiresAdminTotpSetup),
        pendingTicket: result.pendingTicket,
      });
    }

    if (!result.authToken) {
      return NextResponse.json({ error: "ورود با خطا مواجه شد" }, { status: 500 });
    }

    return completeLogin(request, { authToken: result.authToken, refreshToken: result.refreshToken });
  } catch (error) {
    const bodyError = requestBodyErrorResponse(error);
    if (bodyError) return bodyError;
    console.error("Login with password error:", error);
    return NextResponse.json({ error: "خطا در ارتباط با سرور" }, { status: 500 });
  }
}