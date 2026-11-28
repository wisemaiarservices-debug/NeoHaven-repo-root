"use client";

import { useEffect, useState } from "react";
import { Panel } from "./Panel";
import { Brain, RefreshCw, Sparkles } from "lucide-react";

type CoreSnapshot = {
  health: { status?: string; service?: string; time?: string } | null;
  catalogue: { status?: string; returned?: number; summary?: unknown } | null;
  storage: { status?: string; engine?: string; missing_tables?: string[] } | null;
  errors: string[];
  checkedAt: string | null;
};

const emptySnapshot: CoreSnapshot = {
  health: null,
  catalogue: null,
  storage: null,
  errors: [],
  checkedAt: null,
};

async function readEndpoint<T>(name: string): Promise<T> {
  const response = await fetch(`/api/nova-core/${name}`, {
    cache: "no-store",
    headers: { accept: "application/json" },
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(
      typeof payload?.error === "string" ? payload.error : `HTTP ${response.status}`,
    );
  }
  return payload as T;
}

export function NovaCorePanel() {
  const [snapshot, setSnapshot] = useState<CoreSnapshot>(emptySnapshot);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const refresh = async () => {
      const [health, catalogue, storage] = await Promise.allSettled([
        readEndpoint<NonNullable<CoreSnapshot["health"]>>("health"),
        readEndpoint<NonNullable<CoreSnapshot["catalogue"]>>("catalogue"),
        readEndpoint<NonNullable<CoreSnapshot["storage"]>>("storage"),
      ]);

      if (!active) return;

      const errors: string[] = [];
      if (health.status === "rejected") errors.push("Health endpoint unavailable");
      if (catalogue.status === "rejected") errors.push("Dataset catalogue unavailable");
      if (storage.status === "rejected") errors.push("Storage status unavailable");

      setSnapshot({
        health: health.status === "fulfilled" ? health.value : null,
        catalogue: catalogue.status === "fulfilled" ? catalogue.value : null,
        storage: storage.status === "fulfilled" ? storage.value : null,
        errors,
        checkedAt: new Date().toISOString(),
      });
      setLoading(false);
    };

    void refresh();
    const interval = setInterval(() => void refresh(), 60_000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const connected = snapshot.health?.status === "ok";
  const storageStatus = snapshot.storage?.status || "unavailable";
  const catalogueCount = snapshot.catalogue?.returned;

  return (
    <Panel
      module="NOVA Core"
      title="Live shared intelligence services"
      subtitle="Live read-only connection to the deployed NOVA Core API · refreshes every 60 seconds"
      right={
        <span className={`chip ${connected ? "border-neo-green/40 text-neo-green bg-neo-green/10" : "border-solar-gold/40 text-solar-gold bg-solar-gold/10"}`}>
          <Sparkles className="w-3 h-3" /> {connected ? "API reachable" : loading ? "Connecting" : "Connection issue"}
        </span>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Metric
          label="Core API"
          value={connected ? "Online" : loading ? "Checking…" : "Unavailable"}
          detail={snapshot.health?.service || "nova-core-api"}
          healthy={connected}
        />
        <Metric
          label="Dataset catalogue"
          value={typeof catalogueCount === "number" ? String(catalogueCount) : "Unavailable"}
          detail={snapshot.catalogue?.status || "No live catalogue response"}
          healthy={typeof catalogueCount === "number"}
        />
        <Metric
          label="Storage"
          value={storageStatus}
          detail={snapshot.storage?.engine || "Cloudflare D1"}
          healthy={storageStatus === "ready"}
        />
      </div>

      <div className="mt-3 rounded-md border border-border/60 bg-panel-elevated/40 p-3">
        <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-muted-foreground font-mono">
          <Brain className="w-3 h-3" /> Live integration diagnostics
        </div>
        <p className="mt-2 text-[12px] leading-relaxed text-foreground/85">
          {connected
            ? "The Command Center is receiving live responses from NOVA Core. Catalogue and storage values below are returned by the Core API, not demo fixtures."
            : "The Command Center is configured to call NOVA Core, but a successful live response has not yet been confirmed."}
        </p>
        {snapshot.errors.length > 0 && (
          <ul className="mt-2 space-y-1 text-[11px] text-solar-gold">
            {snapshot.errors.map((error) => <li key={error}>· {error}</li>)}
          </ul>
        )}
        {snapshot.storage?.missing_tables?.length ? (
          <p className="mt-2 text-[11px] text-solar-gold">
            Missing storage tables: {snapshot.storage.missing_tables.join(", ")}
          </p>
        ) : null}
        <div className="mt-3 flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
          <span>{snapshot.checkedAt ? `Last checked ${new Date(snapshot.checkedAt).toLocaleTimeString()}` : "Waiting for first response"}</span>
          <span className="inline-flex items-center gap-1"><RefreshCw className="w-3 h-3" /> 60s polling</span>
        </div>
      </div>
    </Panel>
  );
}

function Metric({
  label,
  value,
  detail,
  healthy,
}: {
  label: string;
  value: string;
  detail: string;
  healthy: boolean;
}) {
  return (
    <div className="rounded-md border border-border/60 bg-panel-elevated/60 px-3 py-3">
      <div className="stat-label">{label}</div>
      <div className={`mt-2 text-lg font-semibold ${healthy ? "text-neo-green" : "text-foreground"}`}>{value}</div>
      <div className="mt-1 text-[10px] text-muted-foreground break-words">{detail}</div>
    </div>
  );
}
