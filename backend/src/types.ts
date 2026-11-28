export type Severity = 'info' | 'low' | 'medium' | 'high' | 'critical';

export interface Signal {
  /** machine id, e.g. tls.expired */
  id: string;
  /** risk points this signal adds inside its category (before category cap) */
  points: number;
  severity: Severity;
  /** plain-language explanation */
  reason: string;
}

export interface AnalyzerResult<D = Record<string, unknown>> {
  module: string;
  signals: Signal[];
  /** sum of signal points (raw, before category cap) */
  points: number;
  reasons: string[];
  data: D;
  ms: number;
  error?: string;
  skipped?: boolean;
}

export type Band = 'Safe' | 'Suspicious' | 'High risk';

export function makeResult<D>(module: string, signals: Signal[], data: D, ms: number, extra: Partial<AnalyzerResult<D>> = {}): AnalyzerResult<D> {
  return {
    module,
    signals,
    points: signals.reduce((s, x) => s + x.points, 0),
    reasons: signals.filter((s) => s.points > 0).map((s) => s.reason),
    data,
    ms,
    ...extra,
  };
}
