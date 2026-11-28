"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getHealth } from "@/lib/api";

const LINKS = [
  { href: "/#how", label: "How it works" },
  { href: "/#safety", label: "How it keeps you safe" },
  { href: "/#who", label: "Who it’s for" },
  { href: "/#faq", label: "FAQ" },
  { href: "/history", label: "Recent checks" },
];

export function Footer() {
  const [online, setOnline] = useState<boolean | null>(null);

  useEffect(() => {
    let cancel = false;
    getHealth()
      .then((health) => {
        if (!cancel) setOnline(health.status === "ok");
      })
      .catch(() => {
        if (!cancel) setOnline(false);
      });
    return () => {
      cancel = true;
    };
  }, []);

  return (
    <footer className="border-t border-line">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <p className="font-sans tracking-tight text-3xl text-ink">WebSentinel</p>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">
            Paste a link before you click. A single risk score, explained in plain words, with the technical detail underneath.
          </p>
        </div>
        <ul className="space-y-2 text-sm">
          {LINKS.map((link) => (
            <li key={link.href}>
              <Link href={link.href} className="text-ink-soft transition-colors hover:text-ink">
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="text-sm leading-relaxed text-muted">
          <p className="flex items-center gap-2">
            <span
              className={`h-1.5 w-1.5 rounded-full ${online ? "bg-sage" : online === false ? "bg-orange" : "bg-line-strong"}`}
            />
            {online === null ? "Checking the service…" : online ? "Checks are online" : "Checks are unreachable"}
          </p>
          <p className="mt-4">
            A low score is not a promise. WebSentinel is an advisory check. Never type a password or card number only because a page asks.
          </p>
        </div>
      </div>
    </footer>
  );
}
