const ROWS = Array.from({ length: 14 }, (_, i) => -300 + i * 118);
const COLS = Array.from({ length: 12 }, (_, i) => -200 + i * 138);

/** A soft, decorative street map. Pure SVG: no tiles, no network, no scripts. */
export default function AuthMapBackdrop() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-y-0 right-0 hidden w-[62%] opacity-90 md:block dark:opacity-25"
      style={{
        maskImage: 'linear-gradient(to right, transparent 0%, black 42%)',
        WebkitMaskImage: 'linear-gradient(to right, transparent 0%, black 42%)',
      }}
    >
      <svg viewBox="0 0 800 900" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
        <rect width="800" height="900" fill="#f1f6fd" />
        <g transform="rotate(-28 400 450)" fill="none" strokeLinecap="round">
          <g stroke="#dde8f7" strokeWidth="13">
            {ROWS.map((y, i) => (
              <line key={`ro${y}`} x1="-400" x2="1200" y1={y + (i % 3) * 6} y2={y - (i % 2) * 10} />
            ))}
            {COLS.map((x, i) => (
              <line key={`co${x}`} y1="-400" y2="1300" x1={x + (i % 3) * 8} x2={x - (i % 2) * 14} />
            ))}
          </g>
          <g stroke="#ffffff" strokeWidth="9">
            {ROWS.map((y, i) => (
              <line key={`r${y}`} x1="-400" x2="1200" y1={y + (i % 3) * 6} y2={y - (i % 2) * 10} />
            ))}
            {COLS.map((x, i) => (
              <line key={`c${x}`} y1="-400" y2="1300" x1={x + (i % 3) * 8} x2={x - (i % 2) * 14} />
            ))}
          </g>
          <g stroke="#dde8f7" strokeWidth="26">
            <line x1="-400" x2="1200" y1={ROWS[6]} y2={ROWS[6]! - 4} />
            <line y1="-400" y2="1300" x1={COLS[5]} x2={COLS[5]! - 14} />
          </g>
          <g stroke="#ffffff" strokeWidth="20">
            <line x1="-400" x2="1200" y1={ROWS[6]} y2={ROWS[6]! - 4} />
            <line y1="-400" y2="1300" x1={COLS[5]} x2={COLS[5]! - 14} />
          </g>
        </g>
        <path
          d="M-40 640 C 160 600, 300 720, 470 690 S 760 600, 860 650"
          fill="none"
          stroke="#d6e4f7"
          strokeWidth="78"
          strokeLinecap="round"
        />
        <path
          d="M-40 640 C 160 600, 300 720, 470 690 S 760 600, 860 650"
          fill="none"
          stroke="#e4eefb"
          strokeWidth="58"
          strokeLinecap="round"
        />
        <g transform="translate(560 250)">
          <ellipse cx="0" cy="38" rx="14" ry="5" fill="#9db9e0" opacity="0.35" />
          <path
            d="M0 36 C-18 14 -24 4 -24 -8 a24 24 0 1 1 48 0 c0 12 -6 22 -24 44z"
            fill="#7fb2f2"
            opacity="0.9"
          />
          <circle cx="0" cy="-8" r="9" fill="#ffffff" />
        </g>
      </svg>
    </div>
  );
}
