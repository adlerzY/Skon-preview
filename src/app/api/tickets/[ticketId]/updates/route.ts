import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { fetchGraphQL } from "@/lib/graphql";
import { AUTH_TOKEN_COOKIE } from "@/lib/auth/constants";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";

const NO_STORE = { "Cache-Control": "private, no-store" };

const QUERY = `
  query GetTicketUpdates($id: Int!, $after: Int) {
    myTicketUpdates(id: $id, afterReplyId: $after) {
      ticketStatus
      replies { id authorRole authorName content createdAt }
    }
  }
`;

export async function GET(request: NextRequest, { params }: { params: Promise<{ ticketId: string }> }) {
  const ip = getClientIp(request);
  if (!(await checkRateLimit(`ticket-updates:${ip}`, { max: 40, windowMs: 60 * 1000 }))) {
    return NextResponse.json({ error: "تعداد درخواست بیش از حد مجاز است" }, { status: 429, headers: NO_STORE });
  }

  const token = (await cookies()).get(AUTH_TOKEN_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ error: "ابتدا وارد حساب کاربری شوید" }, { status: 401, headers: NO_STORE });
  }

  const { ticketId } = await params;
  const id = Number(ticketId);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "شناسه تیکت نامعتبر است" }, { status: 400, headers: NO_STORE });
  }

  const afterRaw = Number(request.nextUrl.searchParams.get("after") || 0);
  const after = Number.isInteger(afterRaw) && afterRaw > 0 ? afterRaw : 0;

  const data = await fetchGraphQL(QUERY, { id, after }, [], "no-store", token);
  const updates = data?.myTicketUpdates;

  if (!updates) {
    return NextResponse.json({ error: "دریافت بروزرسانی انجام نشد" }, { status: 502, headers: NO_STORE });
  }

  return NextResponse.json(
    { ticketStatus: updates.ticketStatus ?? "open", replies: updates.replies ?? [] },
    { headers: NO_STORE }
  );
}