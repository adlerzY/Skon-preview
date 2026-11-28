import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAuthToken, getCurrentUser } from "@/lib/auth/session";
import { fetchGraphQL } from "@/lib/graphql";
import TicketsPaginated from "@/components/account/TicketsPaginated";
import AccountPageFrame, { NewTicketLink } from "@/components/account/AccountPageFrame";
import { AccountTicketsLoadingShell } from "@/components/account/AccountPageLoadingShell";

const TICKETS_QUERY = `
  query GetMyTickets($after: String) {
    myTickets(first: 20, after: $after) {
      pageInfo { hasNextPage endCursor }
      nodes {
        id
        databaseId
        title
        date
        ticketStatus
        linkedOrderId
        customerName
      }
    }
  }
`;

type TicketsData = Awaited<ReturnType<typeof fetchGraphQL>>;

async function TicketsDataStream({ dataPromise }: { dataPromise: Promise<TicketsData> }) {
  const data = await dataPromise;
  const tickets = data?.myTickets?.nodes ?? [];
  const pageInfo = data?.myTickets?.pageInfo ?? { hasNextPage: false, endCursor: null };
  return <TicketsPaginated initialTickets={tickets} initialPageInfo={pageInfo} />;
}

export default async function TicketsPage() {
  const tokenPromise = getAuthToken();
  const dataPromise = tokenPromise.then((token) =>
    fetchGraphQL(TICKETS_QUERY, {}, [], "no-store", token || undefined)
  );
  const user = await getCurrentUser();

  if (!user) redirect("/my-account");

  return (
    <AccountPageFrame
      title="تیکت‌های پشتیبانی"
      description="گفتگوهای شما با تیم پشتیبانی؛ پاسخ‌ها همین‌جا نمایش داده می‌شوند."
      action={<NewTicketLink />}
    >
      <Suspense fallback={<AccountTicketsLoadingShell />}>
        <TicketsDataStream dataPromise={dataPromise} />
      </Suspense>
    </AccountPageFrame>
  );
}