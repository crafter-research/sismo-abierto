#!/usr/bin/env bun
import { createHash } from "node:crypto";
import type { SourceCheck } from "../packages/contracts/src/index.ts";
import {
  buildProbeConfigs,
  getDefaultStore,
  runSourceChecks,
} from "../packages/source-health/src/index.ts";

const TELEMETRY_APP = "sismo-abierto";
const TELEMETRY_REPO = "crafter-research/sismo-abierto";

function computeDriftFingerprint(sourceId: string, status: string): string {
  return createHash("sha256")
    .update(`${TELEMETRY_REPO}|/sources/${sourceId}|${status}`)
    .digest("hex")
    .slice(0, 16);
}

export async function reportDriftFailures(
  brokenChecks: SourceCheck[],
): Promise<void> {
  const ingestUrl = process.env.CRAFTER_TELEMETRY_INGEST_URL?.trim();
  if (!ingestUrl || brokenChecks.length === 0) {
    return;
  }

  const ingestToken = process.env.CRAFTER_TELEMETRY_INGEST_TOKEN?.trim();
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (ingestToken) {
    headers.authorization = `Bearer ${ingestToken}`;
  }

  const release = process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GITHUB_SHA;

  await Promise.allSettled(
    brokenChecks.map(async (check) => {
      try {
        const route = `/sources/${check.sourceId}`;
        const payload = {
          timestamp: check.checkedAt || new Date().toISOString(),
          level: "error",
          app: TELEMETRY_APP,
          repo: TELEMETRY_REPO,
          ...(release ? { release } : {}),
          source: "synthetic_drift",
          category: "schema_drift",
          event: "source.drift.detected",
          route,
          fingerprint: computeDriftFingerprint(check.sourceId, check.status),
          message: `${check.sourceId}: ${check.status} (${check.evidence})`,
          error: {
            name: check.status,
            message: `${check.sourceId}: ${check.evidence}`,
          },
          attributes: {
            sourceId: check.sourceId,
            status: check.status,
            httpStatus: check.httpStatus,
            durationMs: check.durationMs,
            contentType: check.contentType,
            schemaValid: check.schemaValid,
            recordCount: check.recordCount,
            evidence: check.evidence,
            category: "schema_drift",
            source: "synthetic_drift",
          },
        };

        await fetch(ingestUrl, {
          method: "POST",
          headers,
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(5000),
        });
      } catch {
        return;
      }
    }),
  );
}

async function main(): Promise<void> {
  const store = getDefaultStore();
  const checks = await runSourceChecks(store, buildProbeConfigs());

  const EXPECTED_UNKNOWN = new Set(["igp-wfs-volcanes"]);
  const brokenChecks: SourceCheck[] = [];
  let degraded = 0;

  console.log(`${"Fuente".padEnd(26)}${"Estado".padEnd(19)}Evidencia`);
  console.log("-".repeat(90));
  for (const check of checks) {
    console.log(
      check.sourceId.padEnd(26) + check.status.padEnd(19) + check.evidence,
    );
    if (check.status === "UNAVAILABLE" || check.status === "SCHEMA_CHANGED") {
      brokenChecks.push(check);
    } else if (check.status === "DEGRADED") {
      degraded++;
    } else if (
      check.status === "FRESHNESS_UNKNOWN" &&
      !EXPECTED_UNKNOWN.has(check.sourceId)
    ) {
      degraded++;
    }
  }

  console.log("-".repeat(90));
  if (brokenChecks.length > 0) {
    await reportDriftFailures(brokenChecks);
    console.error(
      `${brokenChecks.length} fuente(s) con contrato roto o inaccesible. Revisa la evidencia de arriba.`,
    );
    process.exit(1);
  }
  if (degraded > 0) {
    console.warn(
      `${degraded} fuente(s) degradada(s). Sin ruptura de contrato.`,
    );
  }
  console.log("Contratos externos OK.");
}

if (import.meta.main) {
  await main();
}
