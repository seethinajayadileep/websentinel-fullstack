"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getHistory } from "@/lib/api";
import { bandKey, formatWhen } from "@/lib/format";
import type { HistoryItem } from "@/lib/types";

const PILL = {
  safe: "text-sage-ink",
  suspicious: "text-sand-ink",
  high: "text-orange-ink",
};

export function HistoryList() {
  const [items, setItems] = useState<HistoryItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancel = false;
    getHistory(20)
      .then((result) => {
        if (!cancel) setItems(result.items ?? []);
      })
      .catch((err: unknown) => {
        if (!cancel) setError(err instanceof Error ? err.message : "Recent checks could not be loaded.");
      });
    return () => {
      cancel = true;
    };
  }, []);

  if (error) return <p className="text-orange-ink">{error}</p>;
  if (!items) return <p className="text-muted">Loading recent checks…</p>;
  if (items.length === 0) return <p className="text-muted">No checks have been recorded yet.</p>;

  return (
    <ul className="border-t border-line">
      {items.map((item) => (
        <li key={item.id} className="border-b border-line">
          <Link href={`/scan/${item.id}`} className="grid gap-2 py-4 transition-colors hover:text-ink sm:grid-cols-[7rem_minmax(0,1fr)_8rem] sm:items-baseline">
            <span className={`text-sm ${PILL[bandKey(item.band)]}`}>
              {item.band} · {item.score}
            </span>
            <span className="min-w-0">
              <span className="block truncate font-sans tracking-tight text-xl text-ink">{item.host}</span>
              <span className="block truncate text-[13px] text-muted">{item.url}</span>
            </span>
            <span className="text-[13px] text-faint sm:text-right">{formatWhen(item.createdAt)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
