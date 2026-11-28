"use client";

import { useEffect, useState } from "react";
import { Badge, Card } from "./sentinel-shell";
import { getJson, type FlagsmithSnapshot } from "../lib/api";

export function FeatureControlSection() {
  const [snapshot, setSnapshot] = useState<FlagsmithSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);

    getJson<FlagsmithSnapshot>("/api/flagsmith/environments")
      .then((result) => {
        if (active) {
          setSnapshot(result);
        }
      })
      .catch(() => {
        if (active) {
          setError(true);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [refreshKey]);

  const environments = snapshot?.environments ?? [];

  return (
    <section aria-labelledby="feature-controls-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="feature-controls-heading" className="m-0 text-xl font-black">
            Feature controls
          </h2>
          <p className="mt-1 text-sm text-[rgba(245,245,245,0.55)]">
            Read-only values synchronized from the Flagsmith Management API.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Badge tone={error ? "high" : snapshot ? "low" : "info"}>
            {error ? "Connection issue" : snapshot ? "Connected" : "Checking"}
          </Badge>
          <button
            type="button"
            onClick={() => setRefreshKey((current) => current + 1)}
            disabled={loading}
            className="rounded-md border border-[rgba(255,15,123,0.24)] px-3 py-2 text-xs font-semibold text-[rgba(245,245,245,0.78)] hover:border-[#ff0f7b] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            Refresh
          </button>
        </div>
      </div>

      {loading && !snapshot ? (
        <Card className="p-5">
          <p role="status" className="m-0 text-sm text-[rgba(245,245,245,0.62)]">
            Connecting to Flagsmith and loading current feature values…
          </p>
        </Card>
      ) : null}

      {error ? (
        <Card className="border-[rgba(255,184,0,0.35)] p-5">
          <p role="alert" className="m-0 text-sm text-[#ffb800]">
            Unable to retrieve live Flagsmith values. Check the backend configuration and Flagsmith connection, then refresh.
          </p>
        </Card>
      ) : null}

      {snapshot ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[rgba(245,245,245,0.5)]">
            <span>Project: {snapshot.project.name}</span>
            <span>
              Last successful sync:{" "}
              <time dateTime={snapshot.lastSyncedAt}>
                {formatSyncTime(snapshot.lastSyncedAt)}
              </time>
            </span>
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            {environments.map((environment) => {
              const isProduction = environment.key === "production";
              const accent = isProduction
                ? "border-[rgba(255,15,123,0.38)] bg-[rgba(255,15,123,0.035)]"
                : "border-[rgba(100,150,255,0.38)] bg-[rgba(100,150,255,0.035)]";
              const badgeTone = isProduction ? "high" : "info";

              return (
                <Card key={environment.key} className={`overflow-hidden ${accent}`}>
                  <div className="flex items-center justify-between border-b border-[rgba(255,255,255,0.08)] px-5 py-4">
                    <h3 className="m-0 text-base font-bold">{environment.name}</h3>
                    <Badge tone={badgeTone}>{isProduction ? "Production" : "Development"}</Badge>
                  </div>
                  <ul className="m-0 list-none divide-y divide-[rgba(255,255,255,0.05)] p-0">
                    {environment.flags.map((flag) => (
                      <li
                        key={flag.name}
                        className="flex items-center justify-between gap-4 px-5 py-3"
                      >
                        <span className="break-all font-mono text-sm text-[rgba(245,245,245,0.78)]">
                          {flag.name}
                        </span>
                        <span
                          className={`shrink-0 rounded px-2.5 py-1 text-xs font-bold ${
                            flag.enabled
                              ? "bg-[rgba(0,200,120,0.14)] text-[#00c878]"
                              : "bg-[rgba(255,255,255,0.08)] text-[rgba(245,245,245,0.55)]"
                          }`}
                        >
                          {flag.enabled ? "ON" : "OFF"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </Card>
              );
            })}
          </div>
        </>
      ) : null}
    </section>
  );
}

function formatSyncTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Unavailable";
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
