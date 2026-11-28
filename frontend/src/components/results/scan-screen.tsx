"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ApiError, getScan, reportPdfUrl, scanUrl } from "@/lib/api";
import { bandKey, formatWhen, normalizeUrl, reasonLines, verdictCopy } from "@/lib/format";
import type { Scan } from "@/lib/types";
import { Header } from "@/components/site/header";
import { Footer } from "@/components/site/footer";
import { Limits } from "@/components/home/what-this-is";
import { Details } from "./details";
import { Gauge } from "./gauge";
import { RedirectPath } from "./redirect-path";

const PILL = {
  safe: "bg-sage/25 text-sage-ink",
  suspicious: "bg-sand text-sand-ink",
  high: "bg-orange/15 text-orange-ink",
};

export function ScanScreen() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params.id;
  const [loaded, setLoaded] = useState<{ id: string; scan?: Scan; error?: string } | null>(null);
  const [rescanError, setRescanError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ready = loaded?.id === id ? loaded : null;
  const scan = ready?.scan ?? null;
  const error = ready?.error ?? null;

  useEffect(() => {
    let cancel = false;
    getScan(id)
      .then((result) => {
        if (!cancel) setLoaded({ id, scan: result });
      })
      .catch((err: unknown) => {
        if (!cancel) {
          setLoaded({
            id,
            error: err instanceof Error ? err.message : "This check could not be loaded.",
          });
        }
      });
    return () => {
      cancel = true;
    };
  }, [id]);

  useEffect(() => {
    if (!scan) return;
    document.title = `${scan.host} · ${scan.band} ${scan.score}/100 · WebSentinel`;
  }, [scan]);

  async function rescan(ai: boolean) {
    if (!scan) return;
    setBusy(true);
    setRescanError(null);
    try {
      const next = await scanUrl(normalizeUrl(scan.url), ai);
      router.push(`/scan/${next.id}`);
      setBusy(false);
    } catch (err) {
      setBusy(false);
      setRescanError(err instanceof ApiError ? err.message : "The check could not be repeated.");
    }
  }

  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
        {!scan && !error && (
          <div className="animate-pulse space-y-4" aria-live="polite">
            <p className="eyebrow">Loading the check</p>
            <div className="h-16 max-w-xl bg-paper-2" />
            <div className="h-4 max-w-md bg-paper-2" />
            <div className="h-40 max-w-3xl bg-paper-2" />
          </div>
        )}

        {error && (
          <div className="max-w-xl py-16">
            <p className="eyebrow">Check unavailable</p>
            <h1 className="mt-3 font-sans tracking-tight text-4xl text-ink">This result could not be loaded.</h1>
            <p className="mt-3 text-ink-soft">{error}</p>
            <Link href="/#check" className="mt-6 inline-block text-sm underline underline-offset-4">
              Check another address
            </Link>
          </div>
        )}

        {scan && <Result scan={scan} busy={busy} rescanError={rescanError} onRescan={rescan} />}
      </main>
      <Footer />
    </>
  );
}

function Result({
  scan,
  busy,
  rescanError,
  onRescan,
}: {
  scan: Scan;
  busy: boolean;
  rescanError: string | null;
  onRescan: (ai: boolean) => void;
}) {
  const copy = verdictCopy(scan);
  const lines = reasonLines(scan);
  const tone = bandKey(scan.band);
  const safe = scan.band === "Safe";

  return (
    <article className="rise-in">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div>
          <p className="eyebrow">Checked address</p>
          <p className="mt-1 max-w-xl break-all font-sans tracking-tight text-xl text-ink">{scan.url}</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-[13px] ${PILL[tone]}`}>{scan.band}</span>
      </div>

      <div className="mt-8 grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div>
          <h1 className="font-sans text-[clamp(2.4rem,4.6vw,3.7rem)] leading-[1.02] tracking-[-0.03em] text-ink">
            {copy.title}
          </h1>
          {scan.summary && <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-ink-soft">{scan.summary}</p>}
          <div className="mt-6 max-w-2xl border border-line bg-card px-4 py-4">
            <p className="text-[12px] uppercase tracking-[0.14em] text-faint">What should I do?</p>
            <p className="mt-1.5 text-[16px] leading-relaxed text-ink">{copy.action}</p>
          </div>
          <div className="mt-8 max-w-2xl">
            <h2 className="font-sans text-2xl tracking-tight text-ink">Why we think so</h2>
            {lines.length === 0 ? (
              <p className="mt-3 text-sm text-muted">No individual signs were strong enough to list.</p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {lines.map((line, index) => (
                  <li
                    key={line}
                    className="reason-in flex gap-3 text-[15px] leading-relaxed text-ink"
                    style={{ animationDelay: `${index * 90}ms` }}
                  >
                    <span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${safe ? "bg-sage" : "bg-orange"}`} />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {scan.overrides && scan.overrides.length > 0 && (
            <div className="mt-4 max-w-2xl">
              <p className="text-[12px] uppercase tracking-[0.14em] text-orange-ink">Rules that raised the score</p>
              <ul className="mt-2 space-y-1 text-sm text-ink-soft">
                {scan.overrides.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <Gauge score={scan.score} band={scan.band} />
      </div>

      <RedirectPath scan={scan} />

      <div className="mt-12">
        <h2 className="font-sans text-3xl tracking-tight text-ink">Technical detail</h2>
        <p className="mt-2 max-w-xl text-sm text-muted">For people who want the raw checks. The verdict above is the part to read first.</p>
        <div className="mt-4">
          <Details scan={scan} />
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
          <a href={reportPdfUrl(scan.id)} className="underline decoration-line-strong underline-offset-4 hover:decoration-ink">
            Download report (PDF) ↓
          </a>
          <button type="button" disabled={busy} onClick={() => onRescan(true)} className="text-ink-soft hover:text-ink disabled:opacity-40">
            {busy ? "Checking again…" : "Check again"}
          </button>
          <button type="button" disabled={busy} onClick={() => onRescan(false)} className="text-faint hover:text-ink disabled:opacity-40">
            Rules-only check
          </button>
          <Link href="/history" className="text-faint hover:text-ink">
            Recent checks
          </Link>
        </div>
        {rescanError && (
          <p role="alert" className="mt-3 text-sm text-orange-ink">
            {rescanError}
          </p>
        )}
      </div>

      <dl className="mt-10 grid gap-4 border-t border-line pt-6 text-[13px] text-muted sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <dt className="uppercase tracking-[0.12em] text-faint">Host</dt>
          <dd className="mt-1 break-all text-ink">{scan.host}</dd>
        </div>
        <div>
          <dt className="uppercase tracking-[0.12em] text-faint">Final address</dt>
          <dd className="mt-1 break-all text-ink">{scan.finalUrl || scan.url}</dd>
        </div>
        <div>
          <dt className="uppercase tracking-[0.12em] text-faint">Checked</dt>
          <dd className="mt-1 text-ink">{formatWhen(scan.scannedAt)}</dd>
        </div>
        <div>
          <dt className="uppercase tracking-[0.12em] text-faint">Page read</dt>
          <dd className="mt-1 text-ink">{scan.aiUsed ? "Used" : "Not used"}</dd>
        </div>
      </dl>

      <Limits className="mt-10" />
      {scan.disclaimer && <p className="mt-4 max-w-3xl text-[12px] leading-relaxed text-faint">{scan.disclaimer}</p>}
    </article>
  );
}
