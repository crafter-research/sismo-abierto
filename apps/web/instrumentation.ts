import {
  createOnRequestError,
  registerCrafterTelemetry,
} from "@crafter/telemetry/next";

export function register() {
  registerCrafterTelemetry({
    serviceName: process.env.VERCEL_PROJECT_NAME ?? "sismo-abierto",
  });
}

export const onRequestError = createOnRequestError({
  app: "sismo-abierto",
  repo: "crafter-research/sismo-abierto",
  release: process.env.VERCEL_GIT_COMMIT_SHA,
  ingestUrl: process.env.CRAFTER_TELEMETRY_INGEST_URL,
  ingestToken: process.env.CRAFTER_TELEMETRY_INGEST_TOKEN,
});
