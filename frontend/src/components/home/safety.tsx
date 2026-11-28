import { Reveal } from "./reveal";

const POINTS = [
  {
    num: "01",
    title: "Fake login pages",
    body: "A page can look like your bank, your mail, or a payment service and still be somebody else. WebSentinel reads the page and notes when it asks for a password, a one-time code, or a card.",
    art: "login",
  },
  {
    num: "02",
    title: "Brand look-alikes",
    body: "Scam addresses often borrow a name you trust and change one letter, a number, or the ending. The check compares the name you see with the site the page claims to be.",
    art: "look",
  },
  {
    num: "03",
    title: "Scam links",
    body: "A link in a message can hop through redirects, land on a domain registered days ago, or already sit on a phishing feed. Those signals are part of the score, in words you can read.",
    art: "shield",
  },
] as const;

function SafetyArt({ kind }: { kind: (typeof POINTS)[number]["art"] }) {
  if (kind === "login") {
    return (
      <svg viewBox="0 0 220 140" className="safe-art h-32 w-full" aria-hidden>
        <rect x="28" y="18" width="164" height="104" rx="8" fill="#111113" stroke="#EDEDED" strokeWidth="1.4" />
        <path d="M46 46 H150" stroke="#8A8A93" strokeWidth="2" strokeLinecap="round" />
        <path d="M46 68 H132" stroke="#EDEDED" strokeWidth="2" strokeLinecap="round" />
        <rect x="46" y="86" width="72" height="18" rx="4" fill="#EDEDED" />
        <path className="safe-draw" d="M40 28 L176 112" fill="none" stroke="#E5484D" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === "look") {
    return (
      <svg viewBox="0 0 220 140" className="safe-art h-32 w-full" aria-hidden>
        <text x="24" y="58" fill="#EDEDED" fontFamily="ui-sans-serif, system-ui" fontSize="22">
          paypal.com
        </text>
        <text x="24" y="100" fill="#EDEDED" fontFamily="ui-sans-serif, system-ui" fontSize="22">
          paypa
        </text>
        <text x="104" y="100" fill="#E5484D" fontFamily="ui-sans-serif, system-ui" fontSize="22">
          1
        </text>
        <text x="116" y="100" fill="#EDEDED" fontFamily="ui-sans-serif, system-ui" fontSize="22">
          .com
        </text>
        <circle className="safe-ring" cx="110" cy="92" r="14" fill="none" stroke="#E5484D" strokeWidth="1.4" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 220 140" className="safe-art h-32 w-full" aria-hidden>
      <path
        d="M110 18 L168 40 V78 C168 108 140 124 110 132 C80 124 52 108 52 78 V40 Z"
        fill="#111113"
        stroke="#EDEDED"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path className="safe-draw" d="M88 74 L104 90 L136 56" fill="none" stroke="#9DCEB4" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Safety() {
  return (
    <section id="safety" className="scroll-mt-16 border-t border-line">
      <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
        <Reveal>
          <p className="eyebrow">How WebSentinel keeps you safe</p>
          <h2 className="mt-4 max-w-3xl font-sans tracking-tight text-[clamp(2.5rem,5vw,4.2rem)] leading-[0.98] tracking-[-0.02em] text-ink">
            The dangerous part is usually the moment before you type.
          </h2>
        </Reveal>
        <div className="mt-14 grid gap-5 lg:grid-cols-3">
          {POINTS.map((point, index) => (
            <Reveal key={point.num} delay={index * 80}>
              <article className="group flex h-full flex-col border border-line bg-card p-6 transition-transform duration-300 hover:-translate-y-1">
                <SafetyArt kind={point.art} />
                <p className="mt-4 font-sans tracking-tight text-faint">{point.num}</p>
                <h3 className="mt-1 font-sans tracking-tight text-[1.7rem] leading-tight text-ink">{point.title}</h3>
                <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">{point.body}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
