import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAuthToken, getCurrentUser } from "@/lib/auth/session";
import { fetchGraphQL } from "@/lib/graphql";
import { MY_REVIEWS_QUERY } from "@/lib/graphql/auth";
import MyReviewsList from "@/components/account/MyReviewsList";
import AccountPageFrame from "@/components/account/AccountPageFrame";
import { AccountReviewsLoadingShell } from "@/components/account/AccountPageLoadingShell";

type ReviewsData = Awaited<ReturnType<typeof fetchGraphQL>>;

async function ReviewsDataStream({ dataPromise }: { dataPromise: Promise<ReviewsData> }) {
  const data = await dataPromise;
  const reviews = data?.myReviews?.nodes ?? [];
  const pageInfo = data?.myReviews?.pageInfo ?? { hasNextPage: false, endCursor: null };
  return <MyReviewsList initialReviews={reviews} initialPageInfo={pageInfo} />;
}

export default async function MyReviewsPage() {
  const tokenPromise = getAuthToken();
  const dataPromise = tokenPromise.then((token) =>
    fetchGraphQL(MY_REVIEWS_QUERY, {}, [], "no-store", token || undefined)
  );
  const user = await getCurrentUser();

  if (!user) redirect("/my-account");

  return (
    <AccountPageFrame title="دیدگاه‌های من" description="نظراتی که برای محصولات ثبت کرده‌اید و پاسخ‌های پشتیبانی.">
      <Suspense fallback={<AccountReviewsLoadingShell />}>
        <ReviewsDataStream dataPromise={dataPromise} />
      </Suspense>
    </AccountPageFrame>
  );
}