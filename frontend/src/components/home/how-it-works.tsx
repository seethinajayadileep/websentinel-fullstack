import { Explainer } from "./explainer";
import { Reveal } from "./reveal";

export function HowItWorks() {
  return (
    <div id="how" className="scroll-mt-16 border-t border-line">
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:py-28">
        <Reveal>
          <p className="eyebrow">How it works</p>
          <h2 className="mt-4 font-sans tracking-tight text-[clamp(2.6rem,5vw,4.4rem)] leading-[0.96] tracking-[-0.02em] text-ink">
            Eight checks.
            <span className="block">One clear answer.</span>
          </h2>
          <div className="mt-6 h-px w-16 bg-sage" />
        </Reveal>
        <Reveal delay={80}>
          <p className="max-w-md pt-2 text-[16px] leading-relaxed text-ink-soft lg:pt-16">
            WebSentinel looks at eight signals on the address you paste. Scroll to watch a sample link move through them. They combine into one risk score.
          </p>
        </Reveal>
      </div>
      <Explainer />
      <div className="mx-auto max-w-6xl px-5 pb-20 sm:px-8">
        <Reveal>
          <p className="eyebrow">The score, 0–100</p>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted">
            Higher means more risk. These are the bands the checker uses.
          </p>
          <div className="relative mt-8">
            <div
              className="absolute -top-3 h-0 w-0 border-x-[6px] border-t-[8px] border-x-transparent border-t-ink"
              style={{ left: "29.5%", transform: "translateX(-50%)" }}
              aria-hidden
            />
            <div className="grid h-11 grid-cols-[29fr_35fr_36fr] overflow-hidden rounded-md text-[12px] sm:text-sm">
              <div className="flex items-center justify-center bg-[#163028] text-[#9DCEB4]">
                <span>
                  Safe <span className="hidden sm:inline">0 to 29</span>
                </span>
              </div>
              <div className="flex items-center justify-center bg-[#3A2A12] text-[#E4C48A]">
                <span>
                  Suspicious <span className="hidden sm:inline">30 to 64</span>
                </span>
              </div>
              <div className="flex items-center justify-center bg-[#3A1A1C] text-[#F0B4B4]">
                <span>
                  High risk <span className="hidden sm:inline">65 to 100</span>
                </span>
              </div>
            </div>
            <div className="mt-2 flex justify-between text-[11px] tracking-wide text-faint sm:hidden">
              <span>0–29</span>
              <span>30–64</span>
              <span>65–100</span>
            </div>
          </div>
        </Reveal>
      </div>
    </div>
  );
}
