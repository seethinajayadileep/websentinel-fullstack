import type { Scan } from "@/lib/types";

export function RedirectPath({ scan }: { scan: Scan }) {
  const data = scan.modules?.redirects?.data;
  const chain = data?.chain?.filter((hop) => hop.url) ?? [];
  if (!data || chain.length === 0) return null;

  const hops = data.hops ?? 0;
  const forwarded = hops > 0 || chain.length > 1 || data.crossDomain || data.downgradedToHttp;

  return (
    <section className="mt-8 max-w-2xl border border-line bg-card px-4 py-4">
      <h2 className="text-[15px] text-ink">Where this link went</h2>
      <p className="mt-1.5 text-[14px] leading-relaxed text-ink-soft">
        {forwarded
          ? `It did not stay on the first address. WebSentinel followed ${hops || chain.length - 1} forward${
              (hops || chain.length - 1) === 1 ? "" : "s"
            } and the last stop is ${data.finalDomain || "another site"}.`
          : `It opened directly at ${data.finalDomain || scan.host}. Nothing forwarded it onward.`}
        {data.downgradedToHttp ? " One hop dropped the connection from HTTPS to plain HTTP." : ""}
      </p>
      <ol className="mt-3 space-y-2">
        {chain.map((hop, index) => (
          <li key={`${hop.url}-${index}`} className="flex gap-3 text-[13px] leading-relaxed">
            <span className="mt-0.5 w-8 shrink-0 text-faint">{index === 0 ? "Start" : `${index}`}</span>
            <span className="min-w-0">
              <span className="block break-all text-ink">{hop.url}</span>
              <span className="text-muted">
                {hop.status ?? "—"}
                {hop.location ? ` → ${hop.location}` : ""}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
