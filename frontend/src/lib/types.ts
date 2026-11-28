export type BandName = "Safe" | "Suspicious" | "High risk";

export type Signal = {
  id?: string;
  points?: number;
  severity?: string;
  reason?: string;
};

export type CheckModule<T = Record<string, unknown>> = {
  module?: string;
  signals?: Signal[];
  points?: number;
  reasons?: string[];
  data?: T;
  ms?: number;
  error?: string;
  skipped?: boolean;
};

export type DomainData = {
  domain?: string;
  source?: string;
  createdAt?: string;
  updatedAt?: string;
  expiresAt?: string;
  ageDays?: number | null;
  registrar?: string;
  registrantOrg?: string;
  nameServers?: string[] | string;
  status?: string[] | string;
  attempts?: unknown;
  rdapServer?: string;
};

export type TlsData = {
  host?: string;
  port?: number;
  available?: boolean;
  authorized?: boolean;
  authorizationError?: string | null;
  protocol?: string;
  issuer?: string;
  issuerOrg?: string;
  subject?: string;
  subjectOrg?: string;
  sans?: string[] | string;
  validFrom?: string;
  validTo?: string;
  daysToExpiry?: number | null;
  certAgeDays?: number | null;
  selfSigned?: boolean;
  expired?: boolean;
  notYetValid?: boolean;
  hostnameMismatch?: boolean;
  hardFail?: boolean;
  fingerprint256?: string;
};

export type DnsData = {
  host?: string;
  domain?: string;
  a?: string[];
  aaaa?: string[];
  cname?: string[];
  mx?: { priority?: number; exchange?: string }[];
  ns?: string[];
  txt?: string[];
  spf?: string | null;
  dmarc?: string | null;
  dnssec?: boolean;
  hosting?: {
    ip?: string;
    asn?: string;
    org?: string;
    country?: string;
    provider?: string;
  };
  errors?: string[];
};

export type RedirectHop = {
  url?: string;
  status?: number;
  ip?: string;
  location?: string | null;
};

export type RedirectData = {
  chain?: RedirectHop[];
  hops?: number;
  loop?: boolean;
  tooMany?: boolean;
  crossDomain?: boolean;
  finalDomain?: string;
  domainsVisited?: string[];
  downgradedToHttp?: boolean;
};

export type LexicalData = {
  url?: string;
  host?: string;
  registrableDomain?: string;
  length?: number;
  hostLength?: number;
  pathLength?: number;
  hyphensInHost?: number;
  digitsInHost?: number;
  subdomainDepth?: number;
  hasAt?: boolean;
  isIpHost?: boolean;
  isPunycode?: boolean;
  unicodeHost?: string | null;
  tld?: string;
  suspiciousTld?: boolean;
  shortener?: boolean;
  freeHosting?: string | null;
  pathKeywords?: string[];
  lookalikes?: unknown[];
  encodedChars?: number;
  hasDoubleSlashInPath?: boolean;
  queryParamCount?: number;
  official?: string | null;
};

export type PageForm = {
  action?: string;
  actionResolved?: string;
  method?: string;
  external?: boolean;
  insecureAction?: boolean;
  inputs?: unknown[];
  sensitive?: string[];
};

export type PageData = {
  fetched?: boolean;
  finalUrl?: string;
  status?: number;
  ip?: string;
  contentType?: string;
  bytes?: number;
  truncated?: boolean;
  content?: {
    title?: string | null;
    metaDescription?: string | null;
    textLength?: number;
    forms?: PageForm[];
    sensitiveFields?: string[];
    externalFormPosts?: unknown[];
    iframes?: number;
    hiddenIframes?: number;
    metaRefresh?: string | null;
    links?: { total?: number; external?: number };
  };
};

export type TechData = {
  server?: string | null;
  poweredBy?: string | null;
  generator?: string | null;
  technologies?: string[];
  securityHeaders?: Record<string, boolean>;
  missingSecurityHeaders?: string[];
  cookiesWithoutSecure?: number;
};

export type ThreatSource = {
  source?: string;
  status?: string;
  detail?: string;
};

export type ThreatData = {
  hit?: boolean;
  sources?: ThreatSource[];
};

export type AiVerdict = {
  claimed_brand?: string | null;
  page_purpose?: string | null;
  requests_sensitive_data?: string[];
  verdict?: string;
  confidence?: number;
  reasons?: string[];
  injection_attempt_detected?: boolean;
};

export type AiData = {
  skipped?: boolean;
  model?: string;
  verdict?: AiVerdict | null;
  usage?: { total_tokens?: number; prompt_tokens?: number; completion_tokens?: number };
};

export type BrandData = {
  claimedBrand?: string | null;
  claimedBrandSource?: string | null;
  knownBrand?: string | null;
  officialDomains?: string[];
  host?: string;
  registrableDomain?: string;
  officialBrandForHost?: string | null;
  restrictedRegistry?: string | null;
  allowlisted?: boolean;
  consistent?: boolean;
  mismatch?: boolean;
  evidence?: string[];
};

export type TopReason = {
  module?: string;
  signal?: string;
  severity?: string;
  impact?: number;
  reason?: string;
};

export type CategoryScore = {
  category?: string;
  weight?: number;
  effectiveWeight?: number;
  raw?: number;
  contribution?: number;
  modules?: string[];
  skipped?: boolean;
};

export type Scan = {
  id: string;
  url: string;
  finalUrl?: string;
  host: string;
  registrableDomain?: string;
  scannedAt?: string;
  summary?: string;
  score: number;
  band: string;
  baseScore?: number;
  aiUsed?: boolean;
  overrides?: string[];
  topReasons?: TopReason[];
  positives?: string[];
  categories?: CategoryScore[];
  bands?: { safeBelow?: number; highAtOrAbove?: number; calibrated?: boolean };
  modules?: {
    lexical?: CheckModule<LexicalData>;
    redirects?: CheckModule<RedirectData>;
    domain?: CheckModule<DomainData>;
    dns?: CheckModule<DnsData>;
    tls?: CheckModule<TlsData>;
    page?: CheckModule<PageData>;
    tech?: CheckModule<TechData>;
    threatIntel?: CheckModule<ThreatData>;
    ai?: CheckModule<AiData>;
    brand?: CheckModule<BrandData>;
  };
  timings?: Record<string, number>;
  version?: string;
  disclaimer?: string;
};

export type HistoryItem = {
  id: string;
  url: string;
  host: string;
  score: number;
  band: string;
  createdAt: string;
};

export type HealthResponse = {
  status?: string;
  service?: string;
  version?: string;
  time?: string;
  db?: string;
  features?: Record<string, boolean | string>;
};
