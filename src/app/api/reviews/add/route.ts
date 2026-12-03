import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { fetchGraphQL } from "@/lib/graphql";
import { WRITE_REVIEW_MUTATION } from "@/lib/graphql/auth";
import { AUTH_TOKEN_COOKIE } from "@/lib/auth/constants";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { readJsonBody, requestBodyErrorResponse } from "@/lib/requestBody";
import { guardRequest, contentGuard, markContent } from "@/lib/security/guard";
import { getJwtDatabaseId } from "@/lib/auth/jwt";

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  if (!(await checkRateLimit(`review:${ip}`, { max: 60, windowMs: 15 * 60 * 1000 }))) {
    return NextResponse.json(
      { error: "تعداد نظرات ثبت‌شده بیش از حد مجاز است. کمی بعد دوباره تلاش کنید" },
      { status: 429, headers: { "Retry-After": "900" } }
    );
  }

  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(AUTH_TOKEN_COOKIE)?.value;

    if (!token) {
      return NextResponse.json(
        { error: "برای ثبت نظر ابتدا وارد حساب کاربری خود شوید" },
        { status: 401 }
      );
    }

    const userKey = getJwtDatabaseId(token);
    const blockedByGuard = await guardRequest(request, "content", {
      identifier: userKey ? String(userKey) : null,
    });
    if (blockedByGuard) return blockedByGuard;

    const body = await readJsonBody(request, 32 * 1024);
    const productId = Number(body?.productId);
    const rating = Number(body?.rating);
    const content = typeof body?.content === "string" ? body.content.trim() : "";

    if (!Number.isInteger(productId) || productId <= 0) {
      return NextResponse.json({ error: "شناسه محصول نامعتبر است" }, { status: 400 });
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return NextResponse.json({ error: "امتیاز باید بین ۱ تا ۵ باشد" }, { status: 400 });
    }
    if (content.length < 3 || content.length > 1000) {
      return NextResponse.json({ error: "متن نظر باید بین ۳ تا ۱٬۰۰۰ کاراکتر باشد" }, { status: 400 });
    }

    const dirty = await contentGuard(userKey, content, { target: productId });
    if (dirty) return dirty;

    const data = await fetchGraphQL(
      WRITE_REVIEW_MUTATION,
      { productId, rating, content: content.slice(0, 1000) },
      [],
      "no-store",
      token
    );

    if (!data?.writeReview?.review) {
      return NextResponse.json(
        { error: "ثبت نظر با خطا مواجه شد. لطفاً دوباره تلاش کنید" },
        { status: 500 }
      );
    }

    await markContent(userKey, content, productId);

    return NextResponse.json({
      success: true,
      message: "نظر شما با موفقیت ثبت شد و پس از تأیید ادمین نمایش داده می‌شود.",
    });
  } catch (error) {
    const bodyError = requestBodyErrorResponse(error);
    if (bodyError) return bodyError;
    console.error("Add review error:", error);
    return NextResponse.json({ error: "خطا در ارتباط با سرور" }, { status: 500 });
  }
}
