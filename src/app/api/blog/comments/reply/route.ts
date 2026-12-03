import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { fetchGraphQL } from "@/lib/graphql";
import { REPLY_BLOG_COMMENT_MUTATION } from "@/lib/graphql/blog";
import { AUTH_TOKEN_COOKIE } from "@/lib/auth/constants";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { readJsonBody, requestBodyErrorResponse } from "@/lib/requestBody";
import { guardRequest, contentGuard, markContent } from "@/lib/security/guard";
import { getJwtDatabaseId } from "@/lib/auth/jwt";

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  if (!(await checkRateLimit(`blog-comment-reply:${ip}`, { max: 120, windowMs: 10 * 60 * 1000 }))) {
    return NextResponse.json({ error: "تعداد درخواست بیش از حد مجاز است" }, { status: 429 });
  }

  const token = (await cookies()).get(AUTH_TOKEN_COOKIE)?.value;
  if (!token) return NextResponse.json({ error: "ابتدا وارد حساب کاربری شوید" }, { status: 401 });

  const userKey = getJwtDatabaseId(token);
  const blockedByGuard = await guardRequest(request, "content", { identifier: userKey ? String(userKey) : null });
  if (blockedByGuard) return blockedByGuard;

  try {
    const body = await readJsonBody(request, 32 * 1024);
    const commentId = Number(body?.commentId);
    const content = typeof body?.content === "string" ? body.content.trim() : "";

    if (!Number.isInteger(commentId) || commentId <= 0) {
      return NextResponse.json({ error: "شناسه نظر نامعتبر است" }, { status: 400 });
    }
    if (content.length < 2 || content.length > 5000) {
      return NextResponse.json({ error: "متن پاسخ باید بین ۲ تا ۵٬۰۰۰ کاراکتر باشد" }, { status: 400 });
    }

    const dirty = await contentGuard(userKey, content, { target: commentId });
    if (dirty) return dirty;

    const data = await fetchGraphQL(REPLY_BLOG_COMMENT_MUTATION, { commentId, content }, [], "no-store", token);
    if (!data?.replyToBlogComment?.success) {
      return NextResponse.json({ error: "ثبت پاسخ با خطا مواجه شد" }, { status: 500 });
    }

    await markContent(userKey, content, commentId);

    return NextResponse.json({ success: true, approved: Boolean(data.replyToBlogComment.approved) });
  } catch (error) {
    const bodyError = requestBodyErrorResponse(error);
    if (bodyError) return bodyError;
    console.error("Reply blog comment error:", error);
    return NextResponse.json({ error: "خطا در ارتباط با سرور" }, { status: 500 });
  }
}
