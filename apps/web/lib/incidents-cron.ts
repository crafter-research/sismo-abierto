import { isSourceError } from "@sismo/data";
import { NextResponse } from "next/server";

type IncidentSyncResult = { id: string; observedAt: string } | null;

export async function runIncidentSync(
  sync: () => Promise<IncidentSyncResult>,
): Promise<NextResponse> {
  try {
    const version = await sync();
    return NextResponse.json({
      ranAt: new Date().toISOString(),
      versionId: version?.id ?? null,
      observedAt: version?.observedAt ?? null,
    });
  } catch (error) {
    if (!isSourceError(error)) throw error;
    console.warn(
      JSON.stringify({
        ts: new Date().toISOString(),
        level: "warn",
        app: "sismo-abierto",
        route: "/api/cron/incidents",
        status: 502,
        error: {
          name: error.name,
          code: `upstream_http_${error.httpStatus ?? "error"}`,
          message: error.message,
        },
        attributes: {
          sourceId: error.sourceId,
          kind: error.kind,
          httpStatus: error.httpStatus,
        },
      }),
    );
    return NextResponse.json(
      {
        ok: false,
        degraded: true,
        source: error.sourceId,
        kind: error.kind,
        httpStatus: error.httpStatus ?? null,
        message: error.message,
      },
      { status: 200 },
    );
  }
}
