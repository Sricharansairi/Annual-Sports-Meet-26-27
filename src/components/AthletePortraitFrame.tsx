import { User } from 'lucide-react';

interface AthletePortraitFrameProps {
  src?: string;
  alt?: string;
  jersey?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Clean geometric tech-styled rounded-square athlete portrait frame
 * inspired by the official Sri Indu portfolio card design:
 * - Soft studio light background inside the rounded square
 * - Crisp blue inner border with diagonal speed-slash brackets
 * - Subtle circuit-node accent lines at top-left & bottom-right
 */
export default function AthletePortraitFrame({
  src,
  alt = 'Athlete portrait',
  jersey,
  size = 'md',
  className = '',
}: AthletePortraitFrameProps) {
  const dim =
    size === 'sm'
      ? 'h-20 w-20'
      : size === 'lg'
      ? 'h-64 w-64 sm:h-72 sm:w-72'
      : 'h-48 w-48 sm:h-52 sm:w-52';

  return (
    <div className={`relative inline-flex items-center justify-center ${dim} ${className}`}>
      {/* SVG Outer Tech Frame (Rounded square + Blue speed brackets + Circuit nodes) */}
      <svg
        viewBox="0 0 240 240"
        className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="si-frame-bg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f3f6fb" />
            <stop offset="100%" stopColor="#e6ecf5" />
          </linearGradient>
        </defs>

        {/* Soft Studio Background inside Rounded Square */}
        <rect
          x="20"
          y="20"
          width="200"
          height="200"
          rx="26"
          ry="26"
          fill="url(#si-frame-bg)"
        />

        {/* Subtle Inner Rounded Border */}
        <rect
          x="20"
          y="20"
          width="200"
          height="200"
          rx="26"
          ry="26"
          fill="none"
          stroke="#1d74b8"
          strokeWidth="3.5"
        />

        {/* Top-Right Bold Diagonal Bracket */}
        <path
          d="M 142 10 H 196 Q 228 10 228 42 V 92 L 220 100 V 42 Q 220 18 196 18 H 134 Z"
          fill="#1d74b8"
        />

        {/* Bottom-Left Bold Diagonal Bracket */}
        <path
          d="M 98 230 H 44 Q 12 230 12 198 V 148 L 20 140 V 198 Q 20 222 44 222 H 106 Z"
          fill="#1d74b8"
        />

        {/* Top-Left Circuit Accent Line & Nodes */}
        <path
          d="M 11 82 V 38 Q 11 11 38 11 H 72"
          fill="none"
          stroke="#1d74b8"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <circle cx="11" cy="86" r="3.5" fill="#ffffff" stroke="#1d74b8" strokeWidth="2.2" />
        <circle cx="76" cy="11" r="3.5" fill="#ffffff" stroke="#1d74b8" strokeWidth="2.2" />

        {/* Bottom-Right Circuit Accent Line & Nodes */}
        <path
          d="M 229 158 V 202 Q 229 229 202 229 H 168"
          fill="none"
          stroke="#1d74b8"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <circle cx="229" cy="154" r="3.5" fill="#ffffff" stroke="#1d74b8" strokeWidth="2.2" />
        <circle cx="164" cy="229" r="3.5" fill="#ffffff" stroke="#1d74b8" strokeWidth="2.2" />
      </svg>

      {/* Clipped Portrait Interior */}
      <div className="relative h-[82%] w-[82%] overflow-hidden rounded-[22px]">
        {/* Back Layer: Giant Jersey Number (number only, sits BEHIND transparent cutout) */}
        {jersey && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute right-2 top-0 z-0 select-none font-black leading-none tracking-tighter text-[#1d74b8]/22 ${
              size === 'sm'
                ? 'text-[3rem]'
                : size === 'lg'
                ? 'text-[9.5rem]'
                : 'text-[6.2rem]'
            }`}
            style={{ color: 'rgba(29, 116, 184, 0.22)' }}
          >
            {jersey}
          </span>
        )}

        {/* Front Layer: Player Cutout (sits in front of the jersey number) */}
        {src ? (
          <img
            src={src}
            alt={alt}
            className="relative z-10 h-full w-full object-cover object-top"
            draggable={false}
          />
        ) : (
          <div className="relative z-10 flex h-full w-full flex-col items-center justify-center text-slate-400">
            <User className={size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-24 w-24' : 'h-16 w-16'} strokeWidth={1.5} />
          </div>
        )}
      </div>
    </div>
  );
}

