import type { Ref } from "react";

/**
 * A row of server racks drawn on a 360 × 96 grid, resting on the bottom edge of its container.
 * Colors come from tokens (`.server-illustration` in the home view's styles), so it follows the theme.
 */
const racks = [
  { x: 8, units: 3 },
  { x: 64, units: 5 },
  { x: 120, units: 4 },
  { x: 176, units: 6 },
  { x: 232, units: 4 },
  { x: 288, units: 5 },
] as const;
const UNIT = 13;
const WIDTH = 48;
const BASE = 92;

export function ServerIllustration({ ref, className, ...rest }: { ref?: Ref<SVGSVGElement>; className?: string; "data-overlapped"?: boolean }) {
  return <svg ref={ref} className={className} {...rest} viewBox="0 0 360 96" preserveAspectRatio="xMidYMax meet" aria-hidden="true" focusable="false">
    {racks.map((rack, rackIndex) => {
      const height = rack.units * UNIT + 6;
      const top = BASE - height;
      return <g key={rack.x}>
        <rect className="rack" x={rack.x} y={top} width={WIDTH} height={height} rx="4" />
        {Array.from({ length: rack.units }, (_, unit) => {
          const y = top + 4 + unit * UNIT;
          const lit = (rackIndex + unit) % 3;
          return <g key={unit}>
            <rect className="unit" x={rack.x + 4} y={y} width={WIDTH - 8} height={UNIT - 3} rx="2" />
            <circle className={lit === 0 ? "led led-on" : lit === 1 ? "led led-link" : "led"} cx={rack.x + 10} cy={y + (UNIT - 3) / 2} r="1.6" />
            <path className="vent" d={`M${rack.x + 18} ${y + (UNIT - 3) / 2}h${WIDTH - 28}`} />
          </g>;
        })}
      </g>;
    })}
    <path className="floor" d={`M0 ${BASE + 1}H360`} />
  </svg>;
}
