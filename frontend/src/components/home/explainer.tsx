"use client";

import { useEffect, useRef } from "react";
import { pinsAllowed } from "@/components/motion/pin-mode";
import { usePinAllowed } from "@/components/motion/use-pin-allowed";
import { CHECKS } from "@/lib/checks";
import { ILLUSTRATIONS } from "./illustrations";

const STATUS = [
  ...CHECKS.map((step) => step.status),
  "Score ready",
];

export function Explainer() {
  const rootRef = useRef<HTMLElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const allowed = usePinAllowed();

  useEffect(() => {
    const root = rootRef.current;
    const pin = pinRef.current;
    if (!root || !pin || !allowed || !pinsAllowed()) return;

    let dead = false;
    let revert: (() => void) | null = null;

    const setup = async () => {
      const [{ default: gsap }, { ScrollTrigger }] = await Promise.all([
        import("gsap"),
        import("gsap/ScrollTrigger"),
      ]);
      if (dead || !rootRef.current || !pinRef.current) return;
      gsap.registerPlugin(ScrollTrigger);

      const scope = pinRef.current;
      const panels = gsap.utils.toArray<HTMLElement>("[data-copy]", scope);
      const frames = gsap.utils.toArray<HTMLElement>("[data-frame]", scope);
      const nodes = gsap.utils.toArray<HTMLElement>("[data-node]", scope);
      const card = scope.querySelector<HTMLElement>("[data-card]");
      const line = scope.querySelector<HTMLElement>("[data-line]");
      const traveler = scope.querySelector<HTMLElement>("[data-traveler]");
      const track = scope.querySelector<HTMLElement>("[data-track]");
      const arc = scope.querySelector<SVGPathElement>("[data-arc]");
      const verdict = scope.querySelector<HTMLElement>("[data-verdict]");
      const status = scope.querySelector<HTMLElement>("[data-status]");
      const count = scope.querySelector<HTMLElement>("[data-count]");
      if (!card || !line || !track || !arc || !verdict || !status || !count || !traveler) return;

      const cardX = (index: number) => {
        const width = track.clientWidth;
        const cardWidth = card.offsetWidth;
        const node = (0.04 + (index / 7) * 0.92) * width;
        return Math.max(0, Math.min(Math.max(width - cardWidth, 0), node - cardWidth / 2));
      };

      const ctx = gsap.context(() => {
        panels.forEach((panel, index) => {
          gsap.set(panel, { autoAlpha: index === 0 ? 1 : 0, y: index === 0 ? 0 : 16 });
        });
        frames.forEach((frame, index) => {
          gsap.set(frame, { autoAlpha: index === 0 ? 1 : 0, y: index === 0 ? 0 : 12 });
        });
        gsap.set(nodes[0], { backgroundColor: "#E5484D", borderColor: "#E5484D" });
        gsap.set(card, { x: () => cardX(0) });
        gsap.set(line, { scaleX: 0, transformOrigin: "left center" });
        gsap.set(traveler, { x: 0 });
        const length = arc.getTotalLength();
        gsap.set(arc, { strokeDasharray: length, strokeDashoffset: length });

        let current = 0;
        const timeline = gsap.timeline({
          scrollTrigger: {
            trigger: rootRef.current,
            start: "top top",
            end: () => `+=${Math.round(window.innerHeight * (window.innerWidth < 768 ? 7.8 : 10))}`,
            pin: pinRef.current,
            pinSpacing: true,
            scrub: true,
            anticipatePin: 0,
            invalidateOnRefresh: true,
            onUpdate: (self) => {
              const time = self.progress * 9.4;
              let step = 0;
              for (let index = 0; index < 8; index += 1) {
                if (time >= index + 0.92) step = index + 1;
              }
              step = Math.min(8, step);
              if (step === current) return;
              current = step;
              status.textContent = STATUS[step] ?? "";
              count.textContent = step < 8 ? `${String(step + 1).padStart(2, "0")}  /  08` : "81";
              frames.forEach((frame, index) => frame.classList.toggle("is-on", index === step));
            },
          },
        });

        timeline.to(line, { scaleX: 1, ease: "none", duration: 8 }, 0);
        timeline.to(
          traveler,
          { x: () => (traveler.parentElement?.clientWidth ?? 0) - 8, ease: "none", duration: 8 },
          0,
        );

        for (let index = 0; index < 7; index += 1) {
          timeline.to(card, { x: () => cardX(index + 1), duration: 0.36, ease: "power2.inOut" }, index + 0.92);
          timeline.to(nodes[index], { backgroundColor: "#EDEDED", borderColor: "#EDEDED", duration: 0.18 }, index + 0.92);
          timeline.to(
            nodes[index + 1],
            { backgroundColor: "#E5484D", borderColor: "#E5484D", duration: 0.18 },
            index + 0.92,
          );
        }

        for (let index = 0; index < 8; index += 1) {
          const at = index + 0.78;
          timeline.to(panels[index], { autoAlpha: 0, duration: 0.12, ease: "power1.in" }, at);
          timeline.to(frames[index], { autoAlpha: 0, duration: 0.12, ease: "power1.in" }, at);
          timeline.fromTo(
            frames[index + 1],
            { autoAlpha: 0 },
            { autoAlpha: 1, duration: 0.16, ease: "power1.out" },
            at + 0.14,
          );
          timeline.fromTo(
            panels[index + 1],
            { autoAlpha: 0 },
            { autoAlpha: 1, duration: 0.16, ease: "power1.out" },
            at + 0.14,
          );
        }

        const verdicts = gsap.utils.toArray<HTMLElement>("[data-verdict]", scope);
        gsap.set(verdicts, { autoAlpha: 0, y: 10 });
        timeline.to(arc, { strokeDashoffset: length * 0.19, duration: 0.7, ease: "power2.out" }, 7.95);
        timeline.to(verdicts, { autoAlpha: 1, y: 0, duration: 0.3, ease: "power2.out" }, 8.4);
        timeline.set({}, {}, 9.4);
      }, rootRef.current);

      ScrollTrigger.refresh();
      revert = () => ctx.revert();
      frames[0]?.classList.add("is-on");
      void document.fonts?.ready.then(() => ScrollTrigger.refresh());
    };

    void setup();
    return () => {
      dead = true;
      revert?.();
    };
  }, [allowed]);

  return (
    <section ref={rootRef} className="relative" aria-label="How a check moves through eight signals">
      <p className="explainer-summary sr-only">
        A sample link, bank-secure-login.co, is walked through eight checks: the link itself, DNS and
        hosting, the certificate, redirects, domain age, scam lists, brand look-alikes, and a reading of
        the page. The sample ends at 81 out of 100, high risk, with the verdict “looks like a fake bank
        login.”
      </p>

      <div ref={pinRef} className="explainer-live flex h-dvh max-h-dvh flex-col overflow-hidden bg-paper px-5 pb-5 pt-20 sm:px-8">
        <div className="mx-auto flex h-full w-full max-w-6xl flex-col">
          <div className="flex items-baseline justify-between gap-4">
            <p className="eyebrow">How it works</p>
            <p data-count className="font-sans text-lg tracking-tight text-muted tabular-nums">
              01  /  08
            </p>
          </div>

          <div className="relative mt-3 h-[148px] overflow-hidden sm:h-[132px]">
            {CHECKS.map((step) => (
              <div key={step.num} data-copy className="absolute inset-0">
                <h3 className="font-sans tracking-tight text-[1.65rem] leading-[1.05] text-ink sm:text-[clamp(1.8rem,3.4vw,2.8rem)] sm:leading-[1.02]">
                  <span className="mr-3 text-faint">{step.num}</span>
                  {step.title}
                </h3>
                <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-ink-soft">{step.body}</p>
              </div>
            ))}
            <div data-copy className="absolute inset-0">
              <h3 className="font-sans tracking-tight text-[clamp(1.8rem,3.4vw,2.8rem)] leading-[1.02] text-ink">
                One score. A plain answer.
              </h3>
              <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-ink-soft">
                The eight signals fold into a risk score from 0 to 100. Higher means more risk.
              </p>
            </div>
          </div>

          <div className="relative mt-2 min-h-0 flex-1 overflow-hidden">
            {ILLUSTRATIONS.map((Illustration, index) => (
              <div
                key={CHECKS[index].num}
                data-frame
                className={index === 0 ? "is-on absolute inset-0 grid place-items-center" : "absolute inset-0 grid place-items-center"}
              >
                <div className="w-full max-w-[560px]">
                  <Illustration />
                </div>
              </div>
            ))}
            <div data-frame className="absolute inset-0 grid place-items-center">
              <div className="w-full max-w-[420px] text-center">
                <svg viewBox="0 0 200 120" className="mx-auto h-[150px] w-[240px]">
                  <path d="M22 108 A78 78 0 0 1 178 108" fill="none" stroke="#3A3A42" strokeWidth="12" />
                  <path data-arc d="M22 108 A78 78 0 0 1 178 108" fill="none" stroke="#E5484D" strokeWidth="12" />
                </svg>
                <p className="-mt-8 font-sans tracking-tight text-6xl leading-none text-ink">81</p>
                <p className="mt-1 text-xs tracking-[0.14em] text-muted">OUT OF 100</p>
                <p data-verdict className="mt-4 font-sans tracking-tight text-[1.7rem] leading-tight text-ink">
                  Looks like a fake bank login
                </p>
                <p data-verdict className="mt-2 text-sm text-orange-ink">
                  High risk · Do not enter info
                </p>
              </div>
            </div>
          </div>

          <div data-track className="relative mt-2 h-[132px] shrink-0">
            <div
              data-card
              className="absolute top-0 z-10 w-[210px] border border-line bg-card px-3 py-2 shadow-[0_10px_24px_rgba(20,35,29,0.06)] will-change-transform sm:w-[240px]"
            >
              <p className="text-[10px] tracking-[0.16em] text-faint">SAMPLE LINK</p>
              <p className="truncate font-sans tracking-tight text-lg leading-tight text-ink">bank-secure-login.co</p>
              <p data-status className="mt-0.5 text-[12px] text-muted">
                Reading the link
              </p>
            </div>
            <div className="absolute bottom-7 left-[4%] right-[4%] h-px bg-line">
              <div data-line className="h-px w-full origin-left scale-x-0 bg-ink will-change-transform" />
              <span data-traveler className="absolute left-0 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-ink will-change-transform" />
            </div>
            {CHECKS.map((step, index) => (
              <div
                key={step.num}
                className="absolute bottom-7"
                style={{ left: `${4 + (index / 7) * 92}%`, transform: "translate(-50%, 50%)" }}
              >
                <span
                  data-node
                  className="block h-2.5 w-2.5 rounded-full border border-ink bg-paper"
                  style={index === 0 ? { backgroundColor: "#E5484D", borderColor: "#E5484D" } : undefined}
                />
                <span className="absolute left-1/2 top-4 hidden -translate-x-1/2 whitespace-nowrap text-[10px] tracking-wide text-faint sm:block">
                  {step.short}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="explainer-still mx-auto max-w-6xl px-5 py-8 sm:px-8">
        <ol className="relative border-l border-ink">
          {CHECKS.map((step, index) => {
            const Illustration = ILLUSTRATIONS[index];
            return (
              <li key={step.num} className="grid gap-4 py-8 pl-8 sm:grid-cols-[180px_minmax(0,1fr)] sm:items-center">
                <div className="max-w-[200px]">
                  <div className="is-on">
                    <Illustration />
                  </div>
                </div>
                <div>
                  <p className="font-sans tracking-tight text-faint">{step.num}</p>
                  <h3 className="mt-1 font-sans tracking-tight text-3xl text-ink">{step.title}</h3>
                  <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-ink-soft">{step.body}</p>
                </div>
              </li>
            );
          })}
        </ol>
        <div className="mt-6 border-t border-line pt-8">
          <p className="eyebrow">Sample ending</p>
          <p className="mt-3 font-sans tracking-tight text-4xl text-ink">81 / 100 · High risk</p>
          <p className="mt-2 text-ink-soft">Looks like a fake bank login. Do not enter info.</p>
        </div>
      </div>
    </section>
  );
}
