import { IS_STAGING, STAGING_NO_STORE } from "@/lib/staging";
import { NextResponse } from "next/server";
import { getHeaderPublicNavigationData } from "@/lib/graphql";

export async function GET() {
  try {
    const { shopItems: games } = await getHeaderPublicNavigationData();
    return NextResponse.json(
      { games },
      {
        headers: IS_STAGING ? STAGING_NO_STORE : { "Cache-Control": "public, max-age=300, stale-while-revalidate=3600" },
      },
    );
  } catch {
    return NextResponse.json(
      { games: [] },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
