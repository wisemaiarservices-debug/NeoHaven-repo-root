import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const CORE_API_BASE_URL = (
  process.env.NOVA_CORE_API_URL || "https://neohaven.workers.dev"
).replace(/\/+$/, "");

const endpoints: Record<string, string> = {
  health: "/health",
  catalogue: "/api/v1/data/catalogue",
  storage: "/api/v1/storage/status",
};

export async function GET(
  _request: Request,
  { params }: { params: { endpoint: string[] } },
) {
  const endpoint = params.endpoint.join("/");
  const upstreamPath = endpoints[endpoint];

  if (!upstreamPath) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const upstream = await fetch(`${CORE_API_BASE_URL}${upstreamPath}`, {
      method: "GET",
      headers: { accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: controller.signal,
    });

    const contentType = upstream.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      return NextResponse.json(
        { error: "core_returned_non_json", upstream_status: upstream.status },
        { status: upstream.ok ? 502 : upstream.status },
      );
    }

    const payload: unknown = await upstream.json();
    return NextResponse.json(payload, {
      status: upstream.status,
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch {
    return NextResponse.json(
      { error: "core_unreachable" },
      { status: 502, headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } finally {
    clearTimeout(timeout);
  }
}
