/// <reference types="bun" />
import { describe, expect, spyOn, test } from "bun:test";
import { SourceError } from "@sismo/data";
import { runIncidentSync } from "../lib/incidents-cron.ts";

function sourceError() {
  return new SourceError({
    kind: "http",
    sourceId: "sgc-sismos",
    httpStatus: 403,
    message: "HTTP 403 desde sgc-sismos",
  });
}

describe("runIncidentSync", () => {
  test("degrades to 200 when the upstream source fails", async () => {
    const warn = spyOn(console, "warn").mockImplementation(() => {});

    const response = await runIncidentSync(async () => {
      throw sourceError();
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({
      ok: false,
      degraded: true,
      source: "sgc-sismos",
      kind: "http",
      httpStatus: 403,
      message: "HTTP 403 desde sgc-sismos",
    });
    expect(warn).toHaveBeenCalledTimes(1);
    const payload = JSON.parse(String(warn.mock.calls[0]?.[0]));
    expect(payload).toMatchObject({
      level: "warn",
      app: "sismo-abierto",
      route: "/api/cron/incidents",
      status: 502,
      error: {
        name: "SourceError",
        code: "upstream_http_403",
        message: "HTTP 403 desde sgc-sismos",
      },
      attributes: {
        sourceId: "sgc-sismos",
        kind: "http",
        httpStatus: 403,
      },
    });

    warn.mockRestore();
  });

  test("rethrows non-source errors so internal bugs stay 500", async () => {
    await expect(
      runIncidentSync(async () => {
        throw new Error("database down");
      }),
    ).rejects.toThrow("database down");
  });

  test("returns version metadata when the sync succeeds", async () => {
    const response = await runIncidentSync(async () => ({
      id: "version-1",
      observedAt: "2026-12-10T00:00:00.000Z",
    }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      versionId: "version-1",
      observedAt: "2026-12-10T00:00:00.000Z",
    });
  });
});
