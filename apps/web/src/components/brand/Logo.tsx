import { useId } from 'react';

export function LogoMark({ className = 'h-9 w-auto' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  const mesh = `w2o-mesh-${uid}`;
  const pin = `w2o-pin-${uid}`;
  return (
    <svg
      className={className}
      viewBox="2 -20.5 176 176"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={mesh} x1="15" y1="25" x2="165" y2="115" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0A2A52" />
          <stop offset="50%" stopColor="#1464A5" />
          <stop offset="100%" stopColor="#1B85D1" />
        </linearGradient>
        <linearGradient id={pin} x1="90" y1="8" x2="90" y2="76" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1B85D1" />
          <stop offset="100%" stopColor="#0E4F8A" />
        </linearGradient>
      </defs>
      <circle cx="90" cy="67.5" r="88" fill="#FFFFFF" />
      <g stroke={`url(#${mesh})`} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="20,28 54,116 90,82 126,116 160,28" />
        <polyline points="20,28 46,66 54,116" />
        <polyline points="20,28 66,74 90,82" />
        <line x1="46" y1="66" x2="66" y2="74" />
        <line x1="54" y1="116" x2="66" y2="74" />
        <polyline points="160,28 134,66 126,116" />
        <polyline points="160,28 114,74 90,82" />
        <line x1="134" y1="66" x2="114" y2="74" />
        <line x1="126" y1="116" x2="114" y2="74" />
        <line x1="66" y1="74" x2="114" y2="74" />
      </g>
      <g fill={`url(#${mesh})`}>
        <circle cx="20" cy="28" r="5.5" />
        <circle cx="46" cy="66" r="4.5" />
        <circle cx="66" cy="74" r="4.8" />
        <circle cx="54" cy="116" r="5.5" />
        <circle cx="90" cy="82" r="5" />
        <circle cx="114" cy="74" r="4.8" />
        <circle cx="134" cy="66" r="4.5" />
        <circle cx="126" cy="116" r="5.5" />
        <circle cx="160" cy="28" r="5.5" />
      </g>
      <path
        d="M90 8C74.5 8 62 20.3 62 35.5C62 53.5 90 77 90 77C90 77 118 53.5 118 35.5C118 20.3 105.5 8 90 8Z"
        fill={`url(#${pin})`}
        stroke="#FFFFFF"
        strokeWidth="2.5"
      />
      <circle cx="90" cy="34" r="15" fill="#FFFFFF" />
      <path
        d="M90 23.5L81.5 43H86.2L87.9 38.8H92.1L93.8 43H98.5L90 23.5ZM89.1 35.2L90 32.8L90.9 35.2H89.1Z"
        fill="#0E4F8A"
      />
    </svg>
  );
}

export function LogoWordmark({ className = 'text-xl' }: { className?: string }) {
  return (
    <span className={`font-extrabold tracking-tight ${className}`}>
      <span className="text-[#0A2A52] dark:text-[#e8eefb]">Where2</span>
      <span className="text-[#1670B8] dark:text-[#5aa9f0]">OPEN</span>
    </span>
  );
}

export default function Logo({
  markClassName,
  textClassName,
  className = '',
}: {
  markClassName?: string;
  textClassName?: string;
  className?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <LogoMark className={markClassName} />
      <LogoWordmark className={textClassName} />
    </span>
  );
}
