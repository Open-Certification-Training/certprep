import { useId, type CSSProperties } from "react";

/**
 * Certprep logo: a deck of three flashcards with a check cut out of the top card.
 * Colors come from tokens (`.logo-mark-*` in globals.css), so the logo follows the light and dark themes.
 *
 * The mark has two drawings on the same 32-unit grid and rounded tile:
 * - full:  three cards fanned around one point, tinted 100 / 60 / 32 %
 * - small: two upright cards on whole pixels, used below LOGO_SMALL_BELOW px.
 *          src/app/icon.svg is this drawing with fixed colors.
 *
 * Variants:
 * - "default": ink tile with paper cards (inverts in dark mode)
 * - "brand":   action-green tile with dark cards, for promotional use
 * - "mono":    cards only, no tile, in the current text color: the app header and single-color contexts.
 *              The mark is trimmed to the cards, so it lines up with neighbouring text and edges.
 */
export type LogoVariant = "default" | "brand" | "mono";
/** "auto" picks the drawing from the size. Force one only to document or compare the drawings. */
export type LogoDrawing = "auto" | "full" | "small";

/** Tiled marks smaller than this many pixels use the small drawing. Mono marks switch at the same drawing scale (about 15 px tall). */
export const LOGO_SMALL_BELOW = 24;

/** In a mono lockup the cards are drawn at this share of the lockup size, so they balance the wordmark the way the tile does. */
const MONO_LOCKUP_SCALE = 0.87;

/**
 * Construction of the full mark: one card drawn three times, back to front, each copy turned
 * 10.5 degrees further around a single point off the tile's lower-right corner.
 * `gap` is the clear margin each card keeps from the ones behind it.
 */
export const logoDeck = {
  card: { x: 7, y: 12.75, width: 15, height: 10.5, rx: 2.3 },
  pivot: { x: 34.5, y: 29 },
  layers: [{ turn: 16, tint: 0.32 }, { turn: 5.5, tint: 0.6 }, { turn: -5, tint: 1 }],
  gap: 1.2,
} as const;

// The drawings are luminance masks: SHOW paints the mark color, CUT knocks it out, opacity tints.
// A mask keeps the gaps and the check transparent on any background, including the tile-less mono variant.
const SHOW = "#fff";
const CUT = "#000";
const check = { fill: "none", stroke: CUT, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** The tile's box, and the bounds of each drawing's cards for the trimmed mono variant. */
const TILE = { x: 0, y: 0, width: 32, height: 32 };
const FULL_BOUNDS = { x: 5.75, y: 6.25, width: 20.75, height: 19.25 };
const SMALL_BOUNDS = { x: 6, y: 8, width: 20, height: 16 };

const fullDrawing = logoDeck.layers.map(({ turn, tint }, index) => <g key={turn} transform={`rotate(${turn} ${logoDeck.pivot.x} ${logoDeck.pivot.y})`}>
  {index > 0 && <rect {...logoDeck.card} fill={CUT} stroke={CUT} strokeWidth={logoDeck.gap * 2} />}
  <rect {...logoDeck.card} fill={SHOW} opacity={tint} />
  {index === logoDeck.layers.length - 1 && <path d="M11.4 18.2l2.1 2.1 4.1-4.5" strokeWidth="2.4" {...check} />}
</g>);

const smallDrawing = <>
  <rect x="10" y="8" width="16" height="12" rx="3" fill={SHOW} opacity=".45" />
  <rect x="6" y="12" width="16" height="12" rx="3" fill={CUT} stroke={CUT} strokeWidth="4" />
  <rect x="6" y="12" width="16" height="12" rx="3" fill={SHOW} />
  <path d="M10.6 18.1l2.4 2.4 4.6-5" strokeWidth="2.6" {...check} />
</>;

/** `size` is the rendered height in pixels: the tile's side, or for "mono" the height of the cards. */
export function LogoMark({ size = 32, variant = "default", title, drawing = "auto" }: {
  size?: number;
  variant?: LogoVariant;
  title?: string;
  drawing?: LogoDrawing;
}) {
  const maskId = useId();
  const mono = variant === "mono";
  const pixelsPerUnit = size / (mono ? FULL_BOUNDS.height : TILE.height);
  const small = drawing === "small" || (drawing === "auto" && pixelsPerUnit < LOGO_SMALL_BELOW / TILE.height);
  const box = !mono ? TILE : small ? SMALL_BOUNDS : FULL_BOUNDS;
  return <svg className="logo-mark" data-variant={variant} viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}
    width={Math.round(size * box.width / box.height * 100) / 100} height={size}
    role={title ? "img" : undefined} aria-hidden={title ? undefined : true} focusable="false">
    {title && <title>{title}</title>}
    <mask id={maskId} maskUnits="userSpaceOnUse" {...TILE}>{small ? smallDrawing : fullDrawing}</mask>
    {!mono && <rect className="logo-mark-tile" {...TILE} rx="9" />}
    <rect className="logo-mark-cards" {...TILE} mask={`url(#${maskId})`} />
  </svg>;
}

/** Mark plus wordmark. `descriptor` adds the full name beneath, for first-time or formal contexts. */
export function Logo({ size = 30, variant = "default", descriptor = false, label = "Certprep" }: {
  size?: number;
  variant?: LogoVariant;
  descriptor?: boolean;
  /** Accessible name for the whole lockup. */
  label?: string;
}) {
  return <span className="logo" role="img" aria-label={label} style={{ "--logo-size": `${size}px` } as CSSProperties}>
    <LogoMark size={variant === "mono" ? Math.round(size * MONO_LOCKUP_SCALE) : size} variant={variant} />
    <span className="logo-text" aria-hidden="true">
      <span className="logo-name">Certprep</span>
      {descriptor && <span className="logo-descriptor">Open Certification Training</span>}
    </span>
  </span>;
}
