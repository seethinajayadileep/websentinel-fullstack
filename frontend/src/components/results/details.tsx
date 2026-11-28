import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { InfoTip } from "@/components/ui/info-tip";
import { formatAge, formatDay, yesNo } from "@/lib/format";
import { CHECK_NOTES, type NoteId } from "@/lib/guide";
import type { CheckModule, Scan, Signal } from "@/lib/types";

function Note({ id }: { id: NoteId }) {
  const note = CHECK_NOTES[id];
  return (
    <div className="mb-3 flex items-start justify-between gap-3">
      <p className="text-[15px] leading-relaxed text-ink">{note.means}</p>
      <InfoTip label={`Why ${note.title} matters`}>{note.why}</InfoTip>
    </div>
  );
}

function Facts({ rows }: { rows: [string, unknown][] }) {
  const visible = rows.filter(([, value]) => value !== undefined && value !== null && value !== "");
  if (visible.length === 0) return null;
  return (
    <dl className="mt-4">
      {visible.map(([label, value]) => (
        <div key={label} className="grid grid-cols-1 gap-1 border-t border-line py-2.5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-4">
          <dt className="text-[12px] uppercase tracking-[0.12em] text-faint">{label}</dt>
          <dd className="break-words text-[14px] leading-relaxed text-ink">{yesNo(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

function Signals({ module }: { module?: CheckModule }) {
  const signals = module?.signals?.filter((signal) => signal.reason) ?? [];
  if (!module) return <p className="text-sm text-muted">This check did not return any detail.</p>;
  return (
    <div>
      {module.error && <p className="text-sm text-orange-ink">This check could not run: {module.error}</p>}
      {module.skipped && !module.error && <p className="text-sm text-muted">This check did not run for this address.</p>}
      {typeof module.ms === "number" && <p className="text-[12px] text-faint">Finished in {Math.round(module.ms)} ms</p>}
      {signals.length > 0 && (
        <ul className="mt-3 space-y-2">
          {signals.map((signal: Signal, index) => (
            <li key={`${signal.id ?? signal.reason}-${index}`} className="flex gap-2 text-[14px] leading-relaxed text-ink-soft">
              <span className="mt-0.5 shrink-0 rounded border border-line px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted">
                {signal.severity || "note"}
              </span>
              <span>{signal.reason}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function domainLead(scan: Scan) {
  const data = scan.modules?.domain?.data;
  if (!data) return "Registration details were not available.";
  if (data.ageDays == null) return "The registration record did not include an age.";
  const fresh = data.ageDays < 30 ? " That is new enough to treat carefully." : "";
  const via = data.registrar ? `, registered through ${data.registrar}` : "";
  return `The domain is ${formatAge(data.ageDays)} old${via}.${fresh}`;
}

function tlsLead(scan: Scan) {
  const data = scan.modules?.tls?.data;
  if (!data) return "Certificate details were not available.";
  if (data.hostnameMismatch) return "The certificate was issued for a different address than this one.";
  if (data.selfSigned) return "The certificate is self-signed. Nobody else vouches for this site.";
  if (data.expired) return `The certificate expired on ${formatDay(data.validTo)}.`;
  if (data.notYetValid) return "The certificate is not valid yet.";
  if (data.hardFail || data.authorized === false) {
    return data.authorizationError
      ? `The certificate is not trusted (${data.authorizationError}).`
      : "The certificate is not trusted.";
  }
  if (typeof data.daysToExpiry === "number" && data.daysToExpiry < 30) {
    return `The certificate expires in ${data.daysToExpiry} days.`;
  }
  const issuer = data.issuerOrg || data.issuer;
  return issuer ? `The certificate is valid and was issued by ${issuer}.` : "The certificate is valid.";
}

function dnsLead(scan: Scan) {
  const hosting = scan.modules?.dns?.data?.hosting;
  if (!hosting?.org && !hosting?.asn) return "DNS records for this address are below.";
  const where = [hosting.org, hosting.asn, hosting.country].filter(Boolean).join(" · ");
  return `The address is hosted with ${where}.`;
}

function redirectLead(scan: Scan) {
  const data = scan.modules?.redirects?.data;
  if (!data) return "Redirect details were not available.";
  const hops = data.hops ?? data.chain?.length ?? 0;
  if (data.downgradedToHttp) return "A redirect dropped the connection from HTTPS to plain HTTP.";
  if (data.crossDomain) return `The link changed domain after ${hops} hop${hops === 1 ? "" : "s"}, ending at ${data.finalDomain || "another site"}.`;
  if (!hops) return "The address did not redirect.";
  return `${hops} redirect hop${hops === 1 ? "" : "s"}, staying with ${data.finalDomain || "the same domain"}.`;
}

export function Details({ scan }: { scan: Scan }) {
  const domain = scan.modules?.domain?.data;
  const tls = scan.modules?.tls?.data;
  const dns = scan.modules?.dns?.data;
  const redirects = scan.modules?.redirects?.data;
  const tech = scan.modules?.tech?.data;
  const lexical = scan.modules?.lexical?.data;
  const page = scan.modules?.page?.data;
  const brand = scan.modules?.brand?.data;
  const threat = scan.modules?.threatIntel?.data;
  const ai = scan.modules?.ai?.data;

  return (
    <Accordion type="single" collapsible className="border-t border-line">
      <AccordionItem value="domain">
        <AccordionTrigger>Domain and registration</AccordionTrigger>
        <AccordionContent>
          <Note id="age" />
          <Signals module={scan.modules?.domain} />
          <p className="mt-3 text-[15px] leading-relaxed text-ink">{domainLead(scan)}</p>
          <Facts
            rows={[
              ["Domain", domain?.domain],
              ["Source", domain?.source],
              ["Registration directory", domain?.rdapServer],
              ["Created", domain?.createdAt ? formatDay(domain.createdAt) : undefined],
              ["Updated", domain?.updatedAt ? formatDay(domain.updatedAt) : undefined],
              ["Expires", domain?.expiresAt ? formatDay(domain.expiresAt) : undefined],
              ["Age", domain?.ageDays != null ? `${domain.ageDays} days` : undefined],
              ["Registrar", domain?.registrar],
              ["Registrant", domain?.registrantOrg],
              ["Name servers", domain?.nameServers],
              ["Status", domain?.status],
            ]}
          />
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="certificate">
        <AccordionTrigger>Certificate</AccordionTrigger>
        <AccordionContent>
          <Note id="certificate" />
          <Signals module={scan.modules?.tls} />
          <p className="mt-3 text-[15px] leading-relaxed text-ink">{tlsLead(scan)}</p>
          <Facts
            rows={[
              ["Host", tls?.host],
              ["Protocol", tls?.protocol],
              ["Issuer", tls?.issuerOrg || tls?.issuer],
              ["Subject", tls?.subjectOrg || tls?.subject],
              ["Valid from", tls?.validFrom ? formatDay(tls.validFrom) : undefined],
              ["Valid to", tls?.validTo ? formatDay(tls.validTo) : undefined],
              ["Days left", tls?.daysToExpiry],
              ["Names", tls?.sans],
              ["Self-signed", tls?.selfSigned],
              ["Expired", tls?.expired],
              ["Hostname mismatch", tls?.hostnameMismatch],
              ["Fingerprint", tls?.fingerprint256],
            ]}
          />
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="dns">
        <AccordionTrigger>DNS and hosting</AccordionTrigger>
        <AccordionContent>
          <Note id="dns" />
          <Signals module={scan.modules?.dns} />
          <p className="mt-3 text-[15px] leading-relaxed text-ink">{dnsLead(scan)}</p>
          <Facts
            rows={[
              ["A", dns?.a],
              ["AAAA", dns?.aaaa],
              ["CNAME", dns?.cname],
              ["MX", dns?.mx],
              ["Name servers", dns?.ns],
              ["SPF", dns?.spf],
              ["DMARC", dns?.dmarc],
              ["DNSSEC", dns?.dnssec],
              ["Hosting IP", dns?.hosting?.ip],
              ["ASN", dns?.hosting?.asn],
              ["Organisation", dns?.hosting?.org],
              ["Country", dns?.hosting?.country],
              ["Lookup notes", dns?.errors],
            ]}
          />
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="redirects">
        <AccordionTrigger>Redirects</AccordionTrigger>
        <AccordionContent>
          <Note id="redirects" />
          <Signals module={scan.modules?.redirects} />
          <p className="mt-3 text-[15px] leading-relaxed text-ink">{redirectLead(scan)}</p>
          <Facts
            rows={[
              ["Hops", redirects?.hops],
              ["Final domain", redirects?.finalDomain],
              ["Domains visited", redirects?.domainsVisited],
              ["Cross-domain", redirects?.crossDomain],
              ["Loop", redirects?.loop],
              ["Dropped to HTTP", redirects?.downgradedToHttp],
            ]}
          />
          {redirects?.chain && redirects.chain.length > 0 && (
            <ol className="mt-4 space-y-3">
              {redirects.chain.map((hop, index) => (
                <li key={`${hop.url}-${index}`} className="border-t border-line pt-3 text-[13px]">
                  <p className="break-all text-ink">{hop.url}</p>
                  <p className="mt-1 text-muted">
                    {hop.status ?? "—"}
                    {hop.location ? ` → ${hop.location}` : ""}
                    {hop.ip ? ` · ${hop.ip}` : ""}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="technology">
        <AccordionTrigger>Technology</AccordionTrigger>
        <AccordionContent>
          <Note id="tech" />
          <Signals module={scan.modules?.tech} />
          <Facts
            rows={[
              ["Server", tech?.server],
              ["Powered by", tech?.poweredBy],
              ["Generator", tech?.generator],
              ["Technologies", tech?.technologies],
              ["Missing security headers", tech?.missingSecurityHeaders],
              ["Cookies without Secure", tech?.cookiesWithoutSecure],
            ]}
          />
          {tech?.securityHeaders && (
            <ul className="mt-3 space-y-1 text-[13px] text-ink-soft">
              {Object.entries(tech.securityHeaders).map(([name, present]) => (
                <li key={name}>
                  {name}: {present ? "present" : "missing"}
                </li>
              ))}
            </ul>
          )}
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="findings">
        <AccordionTrigger>Findings</AccordionTrigger>
        <AccordionContent>
          <div className="space-y-6">
            <div>
              <Note id="link" />
              <p className="text-[12px] uppercase tracking-[0.14em] text-faint">The link</p>
              <Signals module={scan.modules?.lexical} />
              <Facts
                rows={[
                  ["Host", lexical?.host],
                  ["Ending", lexical?.tld],
                  ["Suspicious ending", lexical?.suspiciousTld],
                  ["Shortener", lexical?.shortener],
                  ["Punycode", lexical?.isPunycode],
                  ["IP address as host", lexical?.isIpHost],
                  ["Free hosting", lexical?.freeHosting],
                  ["Path keywords", lexical?.pathKeywords],
                  ["Look-alikes", lexical?.lookalikes],
                  ["Known organisation", lexical?.official],
                ]}
              />
            </div>
            <div>
              <Note id="page" />
              <p className="text-[12px] uppercase tracking-[0.14em] text-faint">The page</p>
              <Signals module={scan.modules?.page} />
              <Facts
                rows={[
                  ["Fetched", page?.fetched],
                  ["Status", page?.status],
                  ["Final URL", page?.finalUrl],
                  ["Title", page?.content?.title],
                  ["Description", page?.content?.metaDescription],
                  ["Asks for", page?.content?.sensitiveFields],
                  ["Forms", page?.content?.forms?.length],
                  ["External form posts", page?.content?.externalFormPosts],
                  ["Hidden iframes", page?.content?.hiddenIframes],
                  ["Meta refresh", page?.content?.metaRefresh],
                ]}
              />
            </div>
            <div>
              <Note id="brand" />
              <p className="text-[12px] uppercase tracking-[0.14em] text-faint">Brand</p>
              <Signals module={scan.modules?.brand} />
              <Facts
                rows={[
                  ["Page claims", brand?.claimedBrand],
                  ["Claim source", brand?.claimedBrandSource],
                  ["Known brand", brand?.knownBrand],
                  ["Official domains", brand?.officialDomains],
                  ["Matches the domain", brand?.consistent],
                  ["Mismatch", brand?.mismatch],
                  ["Allowlisted", brand?.allowlisted],
                  ["Evidence", brand?.evidence],
                ]}
              />
            </div>
            <div>
              <Note id="lists" />
              <p className="text-[12px] uppercase tracking-[0.14em] text-faint">Scam lists</p>
              <Signals module={scan.modules?.threatIntel} />
              <p className="mt-2 text-[14px] text-ink">{threat?.hit ? "A configured list reported this address." : "No configured list reported a hit."}</p>
              <ul className="mt-3 space-y-2">
                {(threat?.sources ?? []).map((source, index) => (
                  <li key={`${source.source}-${index}`} className="text-[13px] leading-relaxed text-ink-soft">
                    <span className="text-ink">{source.source}</span>
                    {source.status ? ` · ${source.status}` : ""}
                    {source.detail ? ` — ${source.detail}` : ""}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-[12px] uppercase tracking-[0.14em] text-faint">Page read</p>
              <Signals module={scan.modules?.ai} />
              {ai?.skipped || !ai?.verdict ? (
                <p className="mt-2 text-sm text-muted">The page was not read for this check.</p>
              ) : (
                <Facts
                  rows={[
                    ["Model", ai.model],
                    ["Reading", ai.verdict.verdict],
                    ["Confidence", typeof ai.verdict.confidence === "number" ? `${Math.round(ai.verdict.confidence * 100)}%` : undefined],
                    ["Claims to be", ai.verdict.claimed_brand],
                    ["Page purpose", ai.verdict.page_purpose],
                    ["Asks for", ai.verdict.requests_sensitive_data],
                    ["Hidden instruction", ai.verdict.injection_attempt_detected],
                    ["Notes", ai.verdict.reasons],
                  ]}
                />
              )}
            </div>
            {scan.categories && scan.categories.length > 0 && (
              <div>
                <p className="text-[12px] uppercase tracking-[0.14em] text-faint">How the score was weighted</p>
                <ul className="mt-3 space-y-1 text-[13px] text-ink-soft">
                  {scan.categories.map((category) => (
                    <li key={category.category}>
                      {category.category}: contribution {category.contribution ?? 0}
                      {category.skipped ? " (skipped)" : ""}
                      {category.weight != null ? ` · weight ${category.weight}` : ""}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
