const STEPS = [
  { n: "1", title: "Paste a link", body: "Any http or https address. You don’t need an account." },
  { n: "2", title: "We run 8 checks", body: "Usually a few seconds. Reading the page is the slow part." },
  { n: "3", title: "You get a plain verdict", body: "Safe, Suspicious, or High risk, then what to do." },
];

export function WhatThisIs() {
  return (
    <div className="mx-auto mt-8 max-w-3xl text-left">
      <p className="text-[15px] leading-relaxed text-ink">
        <span className="text-muted">What is this? </span>
        Paste a link. WebSentinel checks the public page and tells you, in plain words, whether it looks risky.
      </p>
      <ol className="mt-4 grid gap-3 sm:grid-cols-3">
        {STEPS.map((step, index) => (
          <li
            key={step.n}
            className="lift rounded-lg border border-line bg-card px-3.5 py-3"
            style={{ animationDelay: `${index * 80}ms` }}
          >
            <p className="text-[12px] text-faint">{step.n}</p>
            <p className="mt-1 text-[14px] text-ink">{step.title}</p>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">{step.body}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function Limits({ className = "" }: { className?: string }) {
  return (
    <aside className={`max-w-2xl text-[13px] leading-relaxed text-muted ${className}`}>
      <p className="text-[12px] uppercase tracking-[0.14em] text-faint">What WebSentinel can’t do</p>
      <p className="mt-2">
        This is not a guarantee. It checks the public page and public records it can see. It cannot see a site that
        blocks it, a page that changes after the check, or anything behind a login. A Safe result still means you
        should not type a password or a card number you were not expecting to enter.
      </p>
    </aside>
  );
}
