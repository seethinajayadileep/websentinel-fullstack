"use client";

import { useEffect, useRef } from "react";
import { bandKey } from "@/lib/format";
import { ScoreLegend } from "@/components/site/score-legend";

const STROKE = {
  safe: "var(--sage)",
  suspicious: "var(--sand)",
  high: "var(--orange)",
};

export function Gauge({ score, band }: { score: number; band: string }) {
  const arcRef = useRef<SVGPathElement>(null);
  const numberRef = useRef<HTMLParagraphElement>(null);
  const tone = bandKey(band);
  const clamped = Math.max(0, Math.min(100, score));

  useEffect(() => {
    const arc = arcRef.current;
    const number = numberRef.current;
    if (!arc || !number) return;
    const length = arc.getTotalLength();
    const target = length * (1 - clamped / 100);
    arc.style.strokeDasharray = `${length}`;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      arc.style.strokeDashoffset = `${target}`;
      number.textContent = String(Math.round(clamped));
      return;
    }
    arc.style.strokeDashoffset = `${length}`;
    number.textContent = "0";
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / 1100);
      const eased = 1 - Math.pow(1 - progress, 3);
      arc.style.strokeDashoffset = `${length - (length - target) * eased}`;
      number.textContent = String(Math.round(clamped * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [clamped]);

  return (
    <div className="mx-auto w-[240px] text-center">
      <svg viewBox="0 0 200 118" className="h-auto w-full">
        <path d="M22 104 A78 78 0 0 1 178 104" fill="none" stroke="var(--line-strong)" strokeWidth="12" strokeLinecap="butt" />
        <path
          ref={arcRef}
          d="M22 104 A78 78 0 0 1 178 104"
          fill="none"
          stroke={STROKE[tone]}
          strokeWidth="12"
          strokeLinecap="butt"
        />
      </svg>
      <p ref={numberRef} className="-mt-14 font-sans tracking-tight text-[5.5rem] leading-none tabular-nums text-ink">
        0
      </p>
      <p className="mt-1 text-sm text-muted">out of 100</p>
      <ScoreLegend className="mt-4 text-left" />
    </div>
  );
}
