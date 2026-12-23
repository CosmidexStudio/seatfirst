import { SEAT_DIMENSIONS, screenZAt, type Hall, type Seat } from '@seatfirst/seat-picker/core';

const GAP = 0.08;
const n = (v: number) => v.toFixed(2);

function outline(seats: readonly Seat[], grow = 0): string {
  return seats
    .map(({ position: [x, , z], rotationY, type }) => {
      const { width, depth } = SEAT_DIMENSIONS[type];
      const w = width / 2 - GAP + grow;
      const d = depth / 2 - GAP + grow;
      const [cos, sin] = [Math.cos(rotationY), Math.sin(rotationY)];
      const corner = (dx: number, dz: number) => `${n(x + dx * cos + dz * sin)} ${n(z - dx * sin + dz * cos)}`;
      return `M${corner(-w, -d)}L${corner(w, -d)}L${corner(w, d)}L${corner(-w, d)}Z`;
    })
    .join('');
}

/** The screen's front edge, seen from above. */
function screenLine(hall: Hall): string {
  const half = hall.screen.width / 2;
  return Array.from({ length: 13 }, (_, i) => {
    const x = -half + (i / 12) * hall.screen.width;
    return `${i ? 'L' : 'M'}${n(x)} ${n(screenZAt(hall, x))}`;
  }).join('');
}

/**
 * A hall from above, the screen at the top: free seats red, taken ones dark and
 * `yours` lit. With `sales`, the other way round, for the cinema: sold seats are lit. Without `screen` only the
 * seats are drawn. Decorative: whatever it shows is also in words beside it.
 */
export function SeatPlan({ hall, yours = [], sales = false, screen = true, className = '' }: { hall: Hall; yours?: readonly string[]; sales?: boolean; screen?: boolean; className?: string }) {
  const mine = new Set(yours);
  const lit = hall.seats.filter((s) => mine.has(s.id));
  const rest = hall.seats.filter((s) => !mine.has(s.id));
  const [taken, free] = sales ? ['fill-projector stroke-projector', 'fill-[#4b3d38] stroke-[#4b3d38]'] : ['fill-[#2c2523] stroke-[#2c2523]', lit.length ? 'fill-[#6d1424] stroke-[#6d1424]' : 'fill-[#cf2340] stroke-[#cf2340]'];
  // To the cinema, only a sold seat counts as taken.
  const isTaken = (s: Seat) => (sales ? s.status === 'booked' : s.status !== 'available');
  const xs = hall.seats.map((s) => Math.abs(s.position[0]));
  const zs = hall.seats.map((s) => s.position[2]);
  const half = Math.max(screen ? hall.screen.width / 2 : 0, ...xs) + 0.9;
  // The empty floor before the first row is long: leave most of it out by moving the screen closer.
  const skip = Math.max(0, Math.min(...zs) - hall.screen.z - 3.2);
  const top = screen ? hall.screen.z - 0.5 : Math.min(...zs) - skip - 1;
  const bottom = Math.max(...zs) - skip + 1;

  return (
    <svg viewBox={`${n(-half)} ${n(top)} ${n(half * 2)} ${n(bottom - top)}`} className={className} aria-hidden="true">
      {screen && <path d={screenLine(hall)} fill="none" stroke="var(--color-screen)" strokeWidth="0.22" strokeLinecap="round" />}
      <g transform={`translate(0 ${n(-skip)})`} strokeWidth="0.12" strokeLinejoin="round">
        <path d={outline(rest.filter(isTaken))} className={taken} />
        <path d={outline(rest.filter((s) => !isTaken(s)))} className={free} />
        {lit.length > 0 && (
          <>
            <path d={outline(lit, 0.35)} className="fill-gold opacity-45 blur-[0.35px]" />
            <path d={outline(lit)} className="fill-gold stroke-gold" />
          </>
        )}
      </g>
    </svg>
  );
}
