import { Suspense } from "react";
import { ScanForm } from "@/components/scan/scan-form";
import { PreviewWindow } from "./preview-window";
import { WhatThisIs } from "./what-this-is";

export function Hero() {
  return (
    <section className="px-5 pb-16 pt-16 sm:px-8 sm:pb-24 sm:pt-24">
      <div className="mx-auto max-w-4xl text-center">
        <h1 className="text-[clamp(2.15rem,4.2vw,3.15rem)] font-medium leading-[1.08] tracking-[-0.045em] text-ink">
          Check any link before you trust it.
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-muted">
          WebSentinel scans links for phishing, suspicious redirects, impersonation, and other risks, so you can click with confidence.
        </p>
        <div className="mx-auto mt-8 max-w-xl text-left">
          <Suspense fallback={<div className="h-11 rounded-lg border border-line bg-card" />}>
            <ScanForm />
          </Suspense>
        </div>
        <WhatThisIs />
      </div>
      <PreviewWindow />
    </section>
  );
}
