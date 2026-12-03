import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { fetchGraphQL } from "@/lib/graphql";
import { CREATE_SUPPORT_TICKET_MUTATION } from "@/lib/graphql/auth";
import { AUTH_TOKEN_COOKIE } from "@/lib/auth/constants";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { readJsonBody, requestBodyErrorResponse } from "@/lib/requestBody";
import { guardRequest, contentGuard, markContent } from "@/lib/security/guard";
import { getJwtDatabaseId } from "@/lib/auth/jwt";

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  if (!(await checkRateLimit(`ticket-create:${ip}`, { max: 60, windowMs: 10 * 60 * 1000 }))) {
    return NextResponse.json({ error: "تعداد درخواست بیش از حد مجاز است" }, { status: 429 });
  }

  const token = (await cookies()).get(AUTH_TOKEN_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ error: "ابتدا وارد حساب کاربری شوید" }, { status: 401 });
  }

  const userKey = getJwtDatabaseId(token);
  const blockedByGuard = await guardRequest(request, "content", { identifier: userKey ? String(userKey) : null });
  if (blockedByGuard) return blockedByGuard;

  try {
    const body = await readJsonBody(request, 32 * 1024);
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    const content = typeof body?.content === "string" ? body.content.trim() : "";
    const linkedOrderId = Number.isInteger(body?.linkedOrderId) ? body.linkedOrderId : undefined;

    if (title.length < 3 || title.length > 160) {
      return NextResponse.json({ error: "عنوان تیکت باید بین ۳ تا ۱۶۰ کاراکتر باشد" }, { status: 400 });
    }
    if (content.length < 5 || content.length > 10000) {
      return NextResponse.json({ error: "متن تیکت باید بین ۵ تا ۱۰٬۰۰۰ کاراکتر باشد" }, { status: 400 });
    }

    const dirty = await contentGuard(userKey, `${title} ${content}`, { links: false });
    if (dirty) return dirty;

    const data = await fetchGraphQL(
      CREATE_SUPPORT_TICKET_MUTATION,
      { title, content, linkedOrderId },
      [],
      "no-store",
      token
    );

    const ticketId = data?.submitSupportTicket?.ticketId;
    if (!ticketId) {
      return NextResponse.json({ error: "ثبت تیکت با خطا مواجه شد" }, { status: 500 });
    }

    await markContent(userKey, `${title} ${content}`);

    return NextResponse.json({ success: true, ticketId });
  } catch (error) {
    const bodyError = requestBodyErrorResponse(error);
    if (bodyError) return bodyError;
    console.error("Create ticket error:", error);
    return NextResponse.json({ error: "خطا در ارتباط با سرور" }, { status: 500 });
  }
}
