import { redirect } from "next/navigation";
import { getAuthToken, getCurrentUser } from "@/lib/auth/session";
import { fetchGraphQL } from "@/lib/graphql";
import { CUSTOMER_ORDERS_LIGHT_QUERY } from "@/lib/graphql/auth";
import NewTicketForm from "@/components/account/NewTicketForm";
import AccountPageFrame from "@/components/account/AccountPageFrame";

export default async function NewTicketPage() {
  const token = await getAuthToken();
  const dataPromise = fetchGraphQL(CUSTOMER_ORDERS_LIGHT_QUERY, {}, [], "no-store", token || undefined);
  const userPromise = getCurrentUser();
  const [user, data] = await Promise.all([userPromise, dataPromise]);
  if (!user) redirect("/my-account");
  const orders = data?.customer?.orders?.nodes ?? [];

  return (
    <AccountPageFrame
      title="ارسال تیکت جدید"
      description="مشکل یا سؤال خود را برای تیم پشتیبانی بنویسید."
      backHref="/my-account/tickets"
      backLabel="بازگشت به تیکت‌ها"
    >
      <div className="max-w-2xl">
        <NewTicketForm orders={orders} />
      </div>
    </AccountPageFrame>
  );
}