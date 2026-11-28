"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ApiError, scanUrl } from "@/lib/api";
import { normalizeUrl, validateUrl } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Magnetic } from "@/components/motion/magnetic";
import { CHECKS } from "@/lib/checks";
import { EXAMPLES } from "@/lib/guide";

export function ScanForm() {
  const router = useRouter();
  const params = useSearchParams();
  const preset = params.get("url") ?? "";
  const [value, setValue] = useState(preset);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [stage, setStage] = useState(0);
  const [ai, setAi] = useState(true);

  useEffect(() => {
    if (!pending) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      setStage((current) => (current >= CHECKS.length - 1 ? current : current + 1));
    }, ai ? 420 : 80);
    return () => window.clearInterval(timer);
  }, [pending, ai]);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const problem = validateUrl(value);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setStage(0);
    setPending(true);
    try {
      const scan = await scanUrl(normalizeUrl(value), ai);
      if (!scan?.id) throw new ApiError("The check finished without a result id.");
      router.push(`/scan/${scan.id}`);
    } catch (err) {
      setPending(false);
      setError(err instanceof Error ? err.message : "The check could not be completed. Please try again.");
    }
  }

  return (
    <div id="check" className="scroll-mt-24">
      <form onSubmit={onSubmit} className="flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor="site-url">
          Website address
        </label>
        <Input
          id="site-url"
          name="url"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Enter a URL to check"
          value={value}
          disabled={pending}
          onChange={(event) => setValue(event.target.value)}
        />
        <Magnetic className="w-full sm:w-auto">
          <Button type="submit" disabled={pending} className="w-full shrink-0 sm:w-auto">
            {pending ? "Checking…" : "Check"}
          </Button>
        </Magnetic>
      </form>

      {error && (
        <p role="alert" className="mt-3 text-sm text-orange-ink">
          {error}
        </p>
      )}

      {pending && (
        <div className="scan-wait relative mt-6 overflow-hidden border border-line bg-card px-5 py-5" aria-live="polite">
          <span className="scan-wait-line" />
          <p className="eyebrow">Checking now</p>
          <p className="mt-2 break-all font-sans tracking-tight text-2xl text-ink">{normalizeUrl(value)}</p>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {ai
              ? "A full check usually finishes in a few seconds. Reading the page is the slow part."
              : "A rules-only check usually finishes in under a second."}
          </p>
          <ol className="mt-4 grid gap-1.5 sm:grid-cols-2">
            {CHECKS.map((step, index) => {
              const active = index === stage;
              const passed = index < stage;
              return (
                <li
                  key={step.num}
                  className={`flex items-center gap-2 text-[13px] transition-colors duration-300 ${
                    active ? "text-ink" : passed ? "text-ink-soft" : "text-faint"
                  }`}
                >
                  <span
                    className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border font-sans tracking-tight text-[10px] ${
                      active ? "border-ink text-ink" : passed ? "border-[#3A3A3E] text-muted" : "border-line text-faint"
                    }`}
                  >
                    {step.num}
                  </span>
                  {active ? step.status : step.title}
                </li>
              );
            })}
          </ol>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-[12px] text-faint">Try a real check</span>
        {EXAMPLES.map((example) => (
          <button
            key={example.url}
            type="button"
            disabled={pending}
            className="rounded-full border border-line px-2.5 py-1 text-[12px] text-ink-soft transition-colors hover:border-line-strong hover:text-ink disabled:opacity-40"
            onClick={() => {
              setValue(example.url);
              setError(null);
              setStage(0);
              setPending(true);
              void scanUrl(example.url, true)
                .then((scan) => {
                  if (!scan?.id) throw new ApiError("The check finished without a result id.");
                  router.push(`/scan/${scan.id}`);
                })
                .catch((err: unknown) => {
                  setPending(false);
                  setError(err instanceof Error ? err.message : "The check could not be completed. Please try again.");
                });
            }}
          >
            {example.label}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="mt-3 text-[12px] text-faint underline-offset-4 hover:text-ink hover:underline disabled:opacity-40"
        disabled={pending}
        onClick={() => setAi((current) => !current)}
      >
        {ai ? "Page read is on. Use a faster rules-only check." : "Rules only. Turn the page read back on."}
      </button>
    </div>
  );
}
