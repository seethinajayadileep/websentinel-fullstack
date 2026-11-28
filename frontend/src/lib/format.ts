import type { Scan } from "./types";

export function normalizeUrl(input: string) {
  const raw = input.trim();
  if (!raw) return "";
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw)) return raw;
  return `https://${raw}`;
}

export function validateUrl(input: string): string | null {
  const value = normalizeUrl(input);
  if (!value) return "Enter a website address.";
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return "That does not look like a website address.";
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return "Use an http or https address.";
  }
  const host = parsed.hostname.replace(/^\[|\]$/g, "");
  const ip = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":");
  if (!host || (!host.includes(".") && !ip)) {
    return "Enter a full address, like example.com.";
  }
  return null;
}

export function bandKey(band?: string) {
  if (band === "Suspicious") return "suspicious";
  if (band === "High risk") return "high";
  return "safe";
}

export function formatWhen(iso?: string | null) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatDay(iso?: string | null) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatAge(days?: number | null) {
  if (days == null || Number.isNaN(days)) return "Unknown";
  if (days < 1) return "Less than a day";
  const years = Math.floor(days / 365);
  if (years >= 1) return `${years} year${years === 1 ? "" : "s"}`;
  return `${days} day${days === 1 ? "" : "s"}`;
}

export function yesNo(value: unknown) {
  if (value === true) return "Yes";
  if (value === false) return "No";
  if (value == null || value === "") return "—";
  if (Array.isArray(value)) {
    if (value.length === 0) return "—";
    return value
      .map((item) => {
        if (item == null) return "";
        if (typeof item === "string" || typeof item === "number") return String(item);
        if (typeof item === "object") {
          const record = item as Record<string, unknown>;
          if (record.exchange) return `${record.priority ?? ""} ${record.exchange}`.trim();
          return Object.values(record)
            .filter((part) => part != null && part !== "")
            .join(" ");
        }
        return String(item);
      })
      .filter(Boolean)
      .join(", ");
  }
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export function unique(lines: string[]) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of lines) {
    const clean = line.trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out;
}

export function verdictCopy(scan: Scan) {
  const brand = scan.modules?.brand?.data;
  const ai = scan.modules?.ai?.data?.verdict;

  if (brand?.mismatch && brand.claimedBrand) {
    return {
      title: `Don’t sign in here. This page is pretending to be ${brand.claimedBrand}.`,
      action: "Close the page. Do not type a password, a one-time code, or a card number.",
    };
  }

  if (ai?.verdict === "phishing") {
    return {
      title: ai.claimed_brand
        ? `Don’t sign in here. This reads like a fake ${ai.claimed_brand} page.`
        : "Don’t sign in here. This reads like a phishing page.",
      action: "Close the page. If you already entered a password, change it from a device you trust.",
    };
  }

  if (scan.band === "Safe") {
    return {
      title: "This looks safe to visit.",
      action:
        "Nothing alarming turned up. Still, never share a password or card number just because a page asks.",
    };
  }

  if (scan.band === "Suspicious") {
    return {
      title: "Be careful with this site.",
      action:
        "Confirm the address through a source you already trust before you sign in, pay, or download anything.",
    };
  }

  return {
    title: "Don’t enter any details here.",
    action: "Close the page. If you already typed a password, change it from a device you trust.",
  };
}

export function reasonLines(scan: Scan) {
  if (scan.band === "Safe") return unique(scan.positives ?? []).slice(0, 6);

  const lines: string[] = [];
  const brand = scan.modules?.brand?.data;
  if (brand?.mismatch && Array.isArray(brand.evidence)) lines.push(...brand.evidence);
  for (const reason of scan.topReasons ?? []) {
    if (reason.reason) lines.push(reason.reason);
  }
  if (lines.length === 0) {
    for (const entry of Object.values(scan.modules ?? {})) {
      for (const signal of entry?.signals ?? []) {
        if (!signal.reason) continue;
        if (signal.severity === "info" || signal.severity === "low") continue;
        lines.push(signal.reason);
      }
    }
  }
  return unique(lines).slice(0, 6);
}
