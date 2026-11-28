import type { HealthResponse, HistoryItem, Scan } from "./types";

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 0, code = "request_failed") {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

async function read<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: {
        accept: "application/json",
        ...(init?.body ? { "content-type": "application/json" } : {}),
        ...init?.headers,
      },
    });
  } catch {
    throw new ApiError("Could not reach WebSentinel. Check your connection and try again.", 0, "network_error");
  }

  const text = await response.text();
  let payload: { message?: string; error?: string } | null = null;
  try {
    payload = text ? (JSON.parse(text) as { message?: string; error?: string }) : null;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw new ApiError(
      payload?.message || "The check could not be completed. Please try again.",
      response.status,
      payload?.error || "request_failed",
    );
  }

  return payload as T;
}

export function scanUrl(url: string, ai = true) {
  const body = ai ? { url } : { url, ai: false };
  return read<Scan>("/api/ws/scan", { method: "POST", body: JSON.stringify(body) });
}

export function getScan(id: string) {
  return read<Scan>(`/api/ws/scan/${encodeURIComponent(id)}`);
}

export function getHistory(limit = 20) {
  return read<{ items?: HistoryItem[] }>(`/api/ws/history?limit=${limit}`);
}

export function getHealth() {
  return read<HealthResponse>("/api/ws/health");
}

export function reportPdfUrl(id: string) {
  return `/api/ws/scan/${encodeURIComponent(id)}/report.pdf`;
}
