export function LinkIllu() {
  return (
    <svg viewBox="0 0 480 320" className="illu h-full w-full" aria-hidden>
      <rect x="54" y="118" width="372" height="72" rx="10" fill="#111113" stroke="#EDEDED" strokeWidth="1.6" />
      <text x="74" y="161" fill="#EDEDED" fontFamily="ui-sans-serif, system-ui" fontSize="22">
        bank-secure-login.co
      </text>
      <path className="draw underline" d="M78 172 H250" stroke="#E5484D" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <rect className="cursor" x="392" y="142" width="2" height="24" fill="#EDEDED" />
    </svg>
  );
}

export function DnsIllu() {
  return (
    <svg viewBox="0 0 480 320" className="illu h-full w-full" aria-hidden>
      <circle cx="92" cy="160" r="42" fill="none" stroke="#EDEDED" strokeWidth="1.6" />
      <path d="M92 118c18 14 18 70 0 84M92 118c-18 14-18 70 0 84M54 160h76M62 140h60M62 180h60" fill="none" stroke="#EDEDED" strokeWidth="1.2" />
      <path id="dns-path" d="M140 160 H300" fill="none" stroke="#8A8A93" strokeWidth="1.4" />
      <circle className="packet" r="5" fill="#E5484D" style={{ offsetPath: "path('M 140 160 H 300')" }} />
      <g stroke="#EDEDED" fill="#111113" strokeWidth="1.6">
        <rect x="312" y="112" width="112" height="36" rx="4" />
        <rect x="312" y="158" width="112" height="36" rx="4" />
      </g>
      <g fill="#8AA384">
        <circle cx="332" cy="130" r="3" />
        <circle cx="332" cy="176" r="3" />
      </g>
      <g fill="#E5484D">
        <circle cx="346" cy="130" r="3" />
        <circle cx="346" cy="176" r="3" />
      </g>
    </svg>
  );
}

export function CertIllu() {
  return (
    <svg viewBox="0 0 480 320" className="illu h-full w-full" aria-hidden>
      <rect x="96" y="68" width="230" height="184" rx="6" fill="#111113" stroke="#EDEDED" strokeWidth="1.6" />
      <path d="M120 104 H250 M120 124 H230 M120 144 H210" stroke="#8A8A93" strokeWidth="2" strokeLinecap="round" />
      <g className="seal">
        <circle cx="286" cy="196" r="38" fill="#0A0A0B" stroke="#E5484D" strokeWidth="2" />
        <circle cx="286" cy="196" r="28" fill="none" stroke="#E5484D" strokeWidth="1" />
        <text x="286" y="201" textAnchor="middle" fill="#E5484D" fontSize="11" fontFamily="ui-sans-serif, system-ui" letterSpacing="1.5">
          VALID
        </text>
      </g>
    </svg>
  );
}

export function RedirectIllu() {
  return (
    <svg viewBox="0 0 480 320" className="illu h-full w-full" aria-hidden>
      <g fill="#111113" stroke="#EDEDED" strokeWidth="1.5">
        <rect x="48" y="128" width="84" height="56" rx="6" />
        <rect x="198" y="128" width="84" height="56" rx="6" />
        <rect x="348" y="128" width="84" height="56" rx="6" />
      </g>
      <path d="M140 156 H190" className="arrow-draw draw" stroke="#E5484D" strokeWidth="1.8" fill="none" />
      <path d="M290 156 H340" className="arrow-draw draw" stroke="#E5484D" strokeWidth="1.8" fill="none" />
      <circle className="hopper" r="5" fill="#EDEDED" style={{ offsetPath: "path('M 70 156 H 390')" }} />
      <text x="90" y="214" textAnchor="middle" fill="#8A8A8E" fontSize="12" fontFamily="ui-sans-serif, system-ui">
        start
      </text>
      <text x="240" y="214" textAnchor="middle" fill="#8A8A8E" fontSize="12" fontFamily="ui-sans-serif, system-ui">
        hop
      </text>
      <text x="390" y="214" textAnchor="middle" fill="#8A8A8E" fontSize="12" fontFamily="ui-sans-serif, system-ui">
        final
      </text>
    </svg>
  );
}

export function CalendarIllu() {
  return (
    <svg viewBox="0 0 480 320" className="illu h-full w-full" aria-hidden>
      <rect x="130" y="58" width="220" height="200" rx="8" fill="#111113" stroke="#EDEDED" strokeWidth="1.6" />
      <path d="M130 98 H350" stroke="#EDEDED" strokeWidth="1.4" />
      <rect x="168" y="48" width="8" height="22" rx="2" fill="#EDEDED" />
      <rect x="304" y="48" width="8" height="22" rx="2" fill="#EDEDED" />
      {Array.from({ length: 20 }).map((_, index) => {
        const col = index % 5;
        const row = Math.floor(index / 5);
        const marked = index === 12;
        return (
          <rect
            key={index}
            className={marked ? "day" : undefined}
            x={156 + col * 36}
            y={116 + row * 30}
            width="18"
            height="16"
            rx="2"
            fill={marked ? "transparent" : "none"}
            stroke={marked ? "#E5484D" : "#8A8A93"}
            strokeWidth="1.2"
          />
        );
      })}
    </svg>
  );
}

export function ListIllu() {
  return (
    <svg viewBox="0 0 480 320" className="illu h-full w-full" aria-hidden>
      <rect x="120" y="54" width="240" height="210" rx="8" fill="#111113" stroke="#EDEDED" strokeWidth="1.6" />
      {[0, 1, 2, 3].map((row) => (
        <path key={row} d={`M156 ${104 + row * 40} H312`} stroke="#8A8A93" strokeWidth="2" strokeLinecap="round" />
      ))}
      <path className="draw" d="M168 168 l8 8 l16 -18" fill="none" stroke="#9DCEB4" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path className="draw" d="M164 214 l18 18 M182 214 l-18 18" fill="none" stroke="#E5484D" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function LookalikeIllu() {
  return (
    <svg viewBox="0 0 480 320" className="illu h-full w-full" aria-hidden>
      <text x="70" y="130" fill="#EDEDED" fontFamily="ui-sans-serif, system-ui" fontSize="34">
        paypal.com
      </text>
      <text x="70" y="196" fill="#EDEDED" fontFamily="ui-sans-serif, system-ui" fontSize="34">
        paypa
      </text>
      <text x="196" y="196" fill="#E5484D" fontFamily="ui-sans-serif, system-ui" fontSize="34">
        1
      </text>
      <text x="214" y="196" fill="#EDEDED" fontFamily="ui-sans-serif, system-ui" fontSize="34">
        .com
      </text>
      <circle className="ring" cx="204" cy="184" r="18" fill="none" stroke="#E5484D" strokeWidth="1.6" />
    </svg>
  );
}

export function PageIllu() {
  return (
    <svg viewBox="0 0 480 320" className="illu h-full w-full" aria-hidden>
      <rect x="110" y="48" width="260" height="220" rx="8" fill="#111113" stroke="#EDEDED" strokeWidth="1.6" />
      <path d="M136 92 H300" stroke="#EDEDED" strokeWidth="2" strokeLinecap="round" />
      <path d="M136 122 H328" stroke="#8A8A93" strokeWidth="2" strokeLinecap="round" />
      <path d="M136 146 H310" stroke="#8A8A93" strokeWidth="2" strokeLinecap="round" />
      <path d="M136 170 H292" stroke="#8A8A93" strokeWidth="2" strokeLinecap="round" />
      <path d="M136 194 H320" stroke="#8A8A93" strokeWidth="2" strokeLinecap="round" />
      <path d="M136 218 H250" stroke="#8A8A93" strokeWidth="2" strokeLinecap="round" />
      <rect className="scanbar" x="124" y="78" width="232" height="18" rx="2" fill="#E5484D" opacity="0.18" />
    </svg>
  );
}

export const ILLUSTRATIONS = [
  LinkIllu,
  DnsIllu,
  CertIllu,
  RedirectIllu,
  CalendarIllu,
  ListIllu,
  LookalikeIllu,
  PageIllu,
];
