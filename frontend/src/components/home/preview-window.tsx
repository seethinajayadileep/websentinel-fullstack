"use client";

import { useEffect, useRef } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  Calendar,
  FileText,
  Globe,
  Lock,
  Repeat,
  Shield,
} from "lucide-react";
import { InfoTip } from "@/components/ui/info-tip";
import { ScoreLegend } from "@/components/site/score-legend";
import { CHECK_NOTES, type NoteId } from "@/lib/guide";

const RECENT = [
  { host: "secure-hdfc-login.top", when: "Just now", tone: "high", active: true },
  { host: "amazon-security-alert.com", when: "2m ago", tone: "suspicious" },
  { host: "pay-pal-login.verify.net", when: "12m ago", tone: "suspicious" },
  { host: "login.microsoft-online.net", when: "1h ago", tone: "safe" },
  { host: "bankofamerica.verify-account.com", when: "3h ago", tone: "safe" },
] as const;

const DOT = {
  high: "bg-[#E5484D]",
  suspicious: "bg-[#C48A2A]",
  safe: "bg-[#3D9A6A]",
};

const ROWS: { icon: typeof Lock; label: string; value: string; warn: boolean; note: NoteId }[] = [
  { icon: Lock, label: "Certificate", value: "Valid, but issued for a different domain", warn: false, note: "certificate" },
  { icon: Globe, label: "DNS", value: "Resolves to a low-reputation IP", warn: true, note: "dns" },
  { icon: Calendar, label: "Domain age", value: "Registered 11 days ago", warn: true, note: "age" },
  { icon: Repeat, label: "Redirects", value: "Multiple redirects detected", warn: false, note: "redirects" },
  { icon: FileText, label: "Page content", value: "Imitates banking login page", warn: false, note: "page" },
  { icon: BadgeCheck, label: "Brand", value: "Impersonates HDFC Bank", warn: false, note: "brand" },
];

function CountUp({ to }: { to: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      node.textContent = String(to);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / 900);
      const eased = 1 - Math.pow(1 - progress, 3);
      node.textContent = String(Math.round(to * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [to]);
  return <span ref={ref}>0</span>;
}

export function PreviewWindow() {
  return (
    <div className="mx-auto mt-14 w-full max-w-5xl">
      <div className="overflow-hidden rounded-xl border border-line bg-[#111113] shadow-[0_30px_80px_rgba(0,0,0,0.45)]">
        <div className="grid lg:grid-cols-[240px_minmax(0,1fr)]">
          <aside className="border-b border-line p-3 lg:border-b-0 lg:border-r">
            <p className="px-2 py-2 text-[13px] text-ink">Recent checks</p>
            <ul>
              {RECENT.map((item) => (
                <li key={item.host}>
                  <div
                    className={`flex items-start gap-2.5 rounded-lg px-2 py-2 ${
                      "active" in item && item.active ? "bg-[#1C1C1F]" : ""
                    }`}
                  >
                    <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${DOT[item.tone]}`} />
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] text-ink">{item.host}</span>
                      <span className="block text-[12px] text-faint">{item.when}</span>
                    </span>
                  </div>
                </li>
              ))}
            </ul>
            <a href="/history" className="block px-2 pt-3 text-[13px] text-muted hover:text-ink">
              View all checks →
            </a>
          </aside>
          <div className="p-4 sm:p-5">
            <div className="flex items-start justify-between gap-4">
              <p className="flex items-center gap-2 text-sm text-ink">
                <Shield className="h-4 w-4 text-muted" />
                secure-hdfc-login.top
              </p>
              <div className="text-right">
                <p className="text-[11px] uppercase tracking-[0.12em] text-faint">Risk score</p>
                <p className="font-sans text-[2rem] leading-none tracking-tight text-ink tabular-nums">
                  <CountUp to={81} />
                  <span className="text-lg text-muted">/100</span>
                </p>
                <span className="mt-1 inline-flex rounded-full bg-[#E5484D]/15 px-2 py-0.5 text-[12px] text-[#F0B4B4]">
                  High risk
                </span>
                <ScoreLegend className="mt-2" />
              </div>
            </div>
            <p className="mt-5 text-[13px] text-ink">Scan results</p>
            <ul className="mt-2 overflow-hidden rounded-lg border border-line">
              {ROWS.map((row, index) => (
                <li
                  key={row.label}
                  className="preview-row border-b border-line px-3 py-2.5 last:border-b-0"
                  style={{ animationDelay: `${120 + index * 90}ms` }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="flex items-center gap-2 text-[13px] text-ink">
                      <row.icon className="h-3.5 w-3.5 text-muted" />
                      {row.label}
                    </span>
                    <span className="flex items-center gap-2">
                      {row.warn ? (
                        <AlertTriangle className="h-3.5 w-3.5 text-[#C48A2A]" />
                      ) : (
                        <FileText className="h-3.5 w-3.5 text-faint" />
                      )}
                      <InfoTip label={`Why ${row.label} matters`}>{CHECK_NOTES[row.note].why}</InfoTip>
                    </span>
                  </div>
                  <p className="mt-1 text-[13px] text-muted">{row.value}</p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-faint">{CHECK_NOTES[row.note].means}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      <p className="mt-3 text-center text-[12px] text-faint">A preview of the result screen. Your own checks use live scan data.</p>
    </div>
  );
}
