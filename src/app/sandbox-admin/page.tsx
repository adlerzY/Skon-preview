import { notFound } from "next/navigation";
import { sandboxOrigin } from "@/lib/staging";
import SandboxAdmin from "./panel";

export const dynamic = "force-dynamic";
export default function Page() {
  if (!sandboxOrigin()) notFound();
  return <SandboxAdmin />;
}
