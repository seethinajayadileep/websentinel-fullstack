import { SCORE_BANDS } from "@/lib/guide";

const TONE = {
  safe: "bg-sage",
  suspicious: "bg-sand",
  high: "bg-orange",
};

export function ScoreLegend({ className = "" }: { className?: string }) {
  return (
    <div className={className}>
      <p className="text-[12px] text-muted">Higher means more risk.</p>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
        {SCORE_BANDS.map((band) => (
          <li key={band.name} className="flex items-center gap-1.5 text-[12px] text-ink-soft">
            <span className={`h-1.5 w-1.5 rounded-full ${TONE[band.tone]}`} />
            <span>
              {band.name} {band.range}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
