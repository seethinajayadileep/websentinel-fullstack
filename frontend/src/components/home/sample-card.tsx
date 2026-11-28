const TICKS = ["The link", "Certificate", "Domain age", "The page"];

export function SampleCard() {
  return (
    <div className="sample-card relative mx-auto w-full max-w-[440px]" aria-hidden>
      <div className="sample-card-inner sample-story relative overflow-hidden px-8 pb-8 pt-7 sm:px-10">
        <span className="sweep pointer-events-none absolute inset-x-6 z-10 h-px bg-orange" />
        <p className="text-center text-[11px] font-medium tracking-[0.18em] text-muted">SAMPLE SCAN</p>
        <div className="mt-4 border-t border-ink/15 pt-4">
          <p className="flex h-8 items-center justify-center font-sans tracking-tight text-[1.55rem] leading-none text-ink">
            <span className="type-line">bank-secure-login.co</span>
            <span className="type-caret" />
          </p>
        </div>

        <div className="relative mx-auto mt-3 h-[168px] w-full">
          <ul className="checks absolute inset-x-0 top-6 space-y-2">
            {TICKS.map((tick) => (
              <li key={tick} className="tick flex items-center gap-3 text-[14px] text-ink">
                <span className="grid h-4 w-4 place-items-center rounded-full border border-sage text-[10px] text-sage-ink">
                  ✓
                </span>
                {tick}
              </li>
            ))}
          </ul>
          <div className="finale absolute inset-0">
            <div className="relative mx-auto h-[158px] w-[230px]">
              <svg viewBox="0 0 200 120" className="h-full w-full">
                <path d="M22 108 A78 78 0 0 1 178 108" fill="none" stroke="#3A3A42" strokeWidth="14" strokeLinecap="butt" />
                <path
                  className="hero-arc"
                  d="M22 108 A78 78 0 0 1 178 108"
                  fill="none"
                  stroke="#E5484D"
                  strokeWidth="14"
                  strokeLinecap="butt"
                  pathLength={245}
                />
              </svg>
              <div className="absolute inset-x-0 bottom-1 text-center">
                <p className="font-sans tracking-tight text-[4.4rem] leading-none text-orange">81</p>
                <p className="text-[12px] tracking-wide text-muted">/ 100</p>
              </div>
            </div>
          </div>
        </div>

        <div className="hero-verdict mt-2 border-t border-ink/15 pt-4">
          <p className="text-center font-sans tracking-tight text-[1.7rem] leading-tight text-ink">Looks like a fake bank login</p>
          <p className="mt-3 flex items-center justify-center gap-2 text-[13px] text-orange-ink">
            <span className="grid h-5 w-5 place-items-center rounded-full border border-orange text-[12px]">!</span>
            High risk · Do not enter info
          </p>
        </div>
      </div>
    </div>
  );
}
