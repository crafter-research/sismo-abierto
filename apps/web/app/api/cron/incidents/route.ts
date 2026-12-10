import { getDefaultIncidentStore, syncIncidentSeismic } from "@sismo/incidents";
import { NextResponse } from "next/server";
import { runIncidentSync } from "@/lib/incidents-cron";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!getDefaultIncidentStore()) {
    return NextResponse.json(
      { error: "database_not_configured" },
      { status: 503 },
    );
  }
  return runIncidentSync(syncIncidentSeismic);
}
