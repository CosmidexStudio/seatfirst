import { useId, type ReactNode } from 'react';
import { createRng, hashString } from '@seatfirst/seat-picker/core';
import type { Movie } from '../data/movies';

interface PosterProps {
  movie: Movie;
  className?: string;
}

/**
 * A poster drawn from the movie's motif and colors, the same every time
 * (seeded by the movie id). Decorative: the title is in the page text too.
 */
export function Poster({ movie, className = '' }: PosterProps) {
  const uid = useId().replace(/:/g, '');
  const { colors } = movie.poster;
  const rng = createRng(hashString(movie.id));

  return (
    <div
      className={`@container relative aspect-[2/3] overflow-hidden rounded-lg shadow-[0_18px_40px_-18px_rgba(0,0,0,0.8)] ring-1 ring-white/10 ${className}`}
      style={{ background: colors.ground }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 200 300" className="absolute inset-0 size-full" preserveAspectRatio="xMidYMid slice">
        {motifs[movie.poster.motif](colors, rng, uid)}
        {/* A darker foot so the title always reads. */}
        <defs>
          <linearGradient id={`${uid}-foot`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0.55" stopColor="#000" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity={0.55} />
          </linearGradient>
        </defs>
        <rect width="200" height="300" fill={`url(#${uid}-foot)`} />
      </svg>
      <p
        className="absolute inset-x-[7cqw] bottom-[7cqw] font-marquee text-[13cqw] leading-[0.88] font-extrabold tracking-tight text-balance uppercase"
        style={{ color: movie.poster.motif === 'orbits' ? '#fffaf0' : colors.ink }}
      >
        {movie.title}
      </p>
    </div>
  );
}

type Colors = Movie['poster']['colors'];
type Motif = (c: Colors, rng: () => number, uid: string) => ReactNode;

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

const motifs: Record<Movie['poster']['motif'], Motif> = {
  // Lanterns rising out of a dark valley, smaller as they climb.
  lanterns: (c, rng, uid) => (
    <>
      <defs>
        <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c.ground} />
          <stop offset="1" stopColor={c.depth} />
        </linearGradient>
        <radialGradient id={`${uid}-glow`}>
          <stop offset="0" stopColor={c.accent} stopOpacity="0.55" />
          <stop offset="1" stopColor={c.accent} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="200" height="300" fill={`url(#${uid}-sky)`} />
      {range(22).map((i) => {
        const y = 30 + rng() * 190;
        const size = 2 + (y / 220) * 7;
        const x = 10 + rng() * 180;
        return (
          <g key={i}>
            <circle cx={x} cy={y} r={size * 3} fill={`url(#${uid}-glow)`} />
            <rect x={x - size / 2} y={y - size * 0.7} width={size} height={size * 1.3} rx={size * 0.3} fill={c.accent} />
          </g>
        );
      })}
      <path d="M0 236 C40 214 70 226 100 220 C130 214 160 196 200 212 L200 300 L0 300 Z" fill="#06161c" />
      <path d="M0 252 C50 240 90 256 130 246 C160 238 180 244 200 240 L200 300 L0 300 Z" fill="#030c10" />
    </>
  ),

  // Swells under a low moon, with one red buoy.
  waves: (c, rng, uid) => (
    <>
      <defs>
        <linearGradient id={`${uid}-fog`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c.depth} />
          <stop offset="0.5" stopColor={c.ground} />
        </linearGradient>
      </defs>
      <rect width="200" height="300" fill={`url(#${uid}-fog)`} />
      <circle cx={60 + rng() * 80} cy="78" r="30" fill={c.ink} opacity="0.85" />
      {range(9).map((i) => {
        const y = 120 + i * 20;
        const amp = 4 + i * 1.2;
        const phase = rng() * 40;
        let d = `M-20 ${y}`;
        for (let x = -20; x <= 220; x += 20) d += ` Q${x + 10 - phase / 4} ${y - amp} ${x + 20} ${y}`;
        return <path key={i} d={`${d} L220 300 L-20 300 Z`} fill={c.depth} opacity={0.25 + i * 0.08} />;
      })}
      <g transform={`translate(${120 + rng() * 40} 168)`}>
        <path d="M-6 0 L0 -16 L6 0 Z" fill={c.accent} />
        <rect x="-8" y="0" width="16" height="4" rx="2" fill={c.accent} />
      </g>
    </>
  ),

  // A signal flowering out of the dark: rays and rings around one point.
  bloom: (c, rng, uid) => (
    <>
      <defs>
        <radialGradient id={`${uid}-core`} cx="0.5" cy="0.4" r="0.6">
          <stop offset="0" stopColor={c.depth} />
          <stop offset="1" stopColor={c.ground} />
        </radialGradient>
      </defs>
      <rect width="200" height="300" fill={`url(#${uid}-core)`} />
      {range(72).map((i) => {
        const a = (i / 72) * Math.PI * 2;
        const inner = 14 + rng() * 10;
        const outer = 40 + rng() * 75;
        return (
          <line
            key={i}
            x1={100 + Math.cos(a) * inner}
            y1={120 + Math.sin(a) * inner}
            x2={100 + Math.cos(a) * outer}
            y2={120 + Math.sin(a) * outer}
            stroke={i % 3 === 0 ? c.ink : c.accent}
            strokeWidth={0.8 + rng() * 1.2}
            strokeLinecap="round"
            opacity={0.35 + rng() * 0.6}
          />
        );
      })}
      {[18, 34, 62].map((r) => (
        <circle key={r} cx="100" cy="120" r={r} fill="none" stroke={c.ink} strokeWidth="0.6" opacity="0.4" />
      ))}
      <circle cx="100" cy="120" r="7" fill={c.ink} />
    </>
  ),

  // A paper planet with folded satellites on tilted orbits.
  orbits: (c, rng) => (
    <>
      <rect width="200" height="300" fill={c.ground} />
      <circle cx="100" cy="128" r="46" fill={c.ink} />
      <path d="M58 116 A46 46 0 0 1 142 116 L100 128 Z" fill="#ffffff" opacity="0.08" />
      {[0, 1, 2].map((i) => {
        const rx = 70 + i * 14;
        const ry = 16 + i * 9;
        const tilt = -18 + i * 16;
        const t = rng() * Math.PI * 2;
        const x = Math.cos(t) * rx;
        const y = Math.sin(t) * ry;
        return (
          <g key={i} transform={`translate(100 128) rotate(${tilt})`}>
            <ellipse rx={rx} ry={ry} fill="none" stroke={c.ink} strokeWidth="1" strokeDasharray="3 4" opacity="0.6" />
            <path d={`M${x - 7} ${y + 3} L${x + 7} ${y - 4} L${x} ${y + 6} Z`} fill={c.accent} />
            <path d={`M${x} ${y + 6} L${x + 7} ${y - 4} L${x + 2} ${y} Z`} fill="#b8442d" />
          </g>
        );
      })}
      <rect y="210" width="200" height="90" fill={c.depth} />
      {range(10).map((i) => (
        <rect key={i} x={i * 21 + rng() * 6} y={204 + rng() * 6} width="12" height="10" fill={c.ink} opacity="0.12" />
      ))}
    </>
  ),

  // A straight desert road at night, one pair of headlights far ahead.
  road: (c, rng) => (
    <>
      <rect width="200" height="300" fill={c.ground} />
      {range(40).map((i) => (
        <circle key={i} cx={rng() * 200} cy={rng() * 120} r={rng() * 0.9 + 0.2} fill="#ffffff" opacity={0.3 + rng() * 0.6} />
      ))}
      <rect y="130" width="200" height="170" fill={c.depth} />
      <path d="M94 130 L106 130 L200 300 L0 300 Z" fill="#05070f" />
      {range(8).map((i) => {
        const t0 = i / 8;
        const t1 = t0 + 0.05;
        const y0 = 130 + 170 * t0 ** 1.8;
        const y1 = 130 + 170 * t1 ** 1.8;
        const w0 = 0.5 + 4 * t0;
        const w1 = 0.5 + 4 * t1;
        return <path key={i} d={`M${100 - w0 / 2} ${y0} L${100 + w0 / 2} ${y0} L${100 + w1 / 2} ${y1} L${100 - w1 / 2} ${y1} Z`} fill={c.accent} />;
      })}
      <circle cx="97" cy="133" r="6" fill={c.accent} opacity="0.25" />
      <circle cx="103" cy="133" r="6" fill={c.accent} opacity="0.25" />
      <circle cx="97" cy="133" r="1.4" fill="#fffbe6" />
      <circle cx="103" cy="133" r="1.4" fill="#fffbe6" />
      <rect x="30" y="262" width="8" height="4" rx="1" fill="#ff3b30" />
      <rect x="162" y="262" width="8" height="4" rx="1" fill="#ff3b30" />
    </>
  ),

  // Rows of round apple trees under a low peach sun.
  orchard: (c, rng, uid) => (
    <>
      <defs>
        <linearGradient id={`${uid}-dusk`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c.ground} />
          <stop offset="0.62" stopColor={c.depth} />
        </linearGradient>
      </defs>
      <rect width="200" height="300" fill={`url(#${uid}-dusk)`} />
      <circle cx="132" cy="170" r="26" fill="#fde3c8" />
      {[0, 1, 2].map((rowIndex) => {
        const y = 186 + rowIndex * 30;
        const r = 12 + rowIndex * 5;
        const shade = ['#2c4a2b', '#213a21', '#152915'][rowIndex]!;
        return (
          <g key={rowIndex}>
            <rect y={y} width="200" height={300 - y} fill={shade} />
            {range(6 - rowIndex).map((i) => {
              const x = (i + 0.5) * (200 / (6 - rowIndex)) + (rng() - 0.5) * 10;
              return (
                <g key={i}>
                  <rect x={x - 1.5} y={y - 4} width="3" height="10" fill="#0e1b0e" />
                  <circle cx={x} cy={y - r * 0.8} r={r} fill={shade} />
                  {range(3).map((k) => (
                    <circle key={k} cx={x + (rng() - 0.5) * r} cy={y - r * 0.8 + (rng() - 0.5) * r} r={1.4 + rowIndex * 0.4} fill={c.accent} />
                  ))}
                </g>
              );
            })}
          </g>
        );
      })}
    </>
  ),
};
