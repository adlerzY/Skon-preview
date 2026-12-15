import { notFound } from "next/navigation";
import SandboxCheckout from "./sandbox-checkout";

export const dynamic = "force-dynamic";
export default function Page() {
  if (process.env.APP_ENV !== "staging") notFound();
  return <SandboxCheckout />;
}
