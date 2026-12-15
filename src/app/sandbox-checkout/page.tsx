import { notFound, redirect } from "next/navigation";
import { sandboxOrigin } from "@/lib/staging";

export const dynamic = "force-dynamic";
export default function Page() {
  if (!sandboxOrigin()) notFound();
  redirect("/cart");
}
