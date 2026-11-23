import { useId, type CSSProperties, type ReactNode } from "react";
import { LogoMark, type LogoVariant } from "@/components/brand/logo";
import styles from "./page.module.css";

/**
 * Logo directions explored on November 23, 2026, before G was adopted as the logo
 * (src/components/brand/logo.tsx). Kept on the design-system page as a record; the app uses none of this.
 *
 * Each drawing sits on the logo's 32-unit grid and is a luminance mask like the logo's own:
 * white strokes and fills show the mark color, CUT knocks it out.
 */
type Alternative = {
  id: string; name: string; idea: string; status?: "adopted" | "previous logo";
  art?: ReactNode;
  /** Drawn by the real logo component instead of `art`. */
  logo?: "auto" | "small";
};

const CUT = "#000";
const line = (d: string, width: number) => <path key={d} d={d} strokeWidth={width} />;

const alternatives: Alternative[] = [
  {
    id: "A", name: "Signal", status: "previous logo",
    idea: "Three rising bars: signal strength and a score going up. Still used as the difficulty rating.",
    art: line("M10 22v-5m6 5V12m6 10V8", 3.4),
  },
  {
    id: "B", name: "Linked check",
    idea: "A checkmark built from three network nodes and two links: a correct answer on a topology diagram.",
    art: [line("M9 17l5 5.5L23 10", 2), line("M9 17h0m5 5.5h0M23 10h0", 5.6)],
  },
  {
    id: "C", name: "Open C",
    idea: "A C for Certprep drawn as a progress ring, with the check breaking out through the opening.",
    art: [line("M17.5 7.6A8.5 8.5 0 1 0 24.4 17.5", 3), line("M12.2 16l3.1 3.3L23.6 9.6", 3)],
  },
  {
    id: "D", name: "Badge",
    idea: "A hexagonal certification badge with a check inside. The most literal option: you passed.",
    art: [line("M16 7l7.8 4.5v9L16 25l-7.8-4.5v-9z", 2.6), line("M12.3 16.2l2.7 2.7 4.9-5.4", 2.6)],
  },
  {
    id: "E", name: "Steps",
    idea: "One continuous staircase: steady practice, one level at a time. Close in spirit to the bars.",
    art: line("M7.75 21.5h5.5V16h5.5v-5.5h5.5", 3.4),
  },
  {
    id: "F", name: "Card fan",
    idea: "Two flashcards fanned out, the front one checked: one answered, more in the deck.",
    art: <g transform="translate(16 16) scale(.93) translate(-16.2 -15.6)">
      <rect x="9.5" y="7.5" width="16" height="11.5" rx="2.6" strokeWidth="2.4" transform="rotate(12 17.5 13.25)" />
      <g transform="rotate(-6 14.5 18.75)">
        <rect x="6.5" y="13" width="16" height="11.5" rx="2.6" fill={CUT} stroke={CUT} strokeWidth="5.2" />
        <rect x="6.5" y="13" width="16" height="11.5" rx="2.6" strokeWidth="2.4" />
        <path d="M11.4 19l2.2 2.2 4.2-4.6" strokeWidth="2.4" />
      </g>
    </g>,
  },
  {
    id: "G", name: "Solid deck", status: "adopted", logo: "auto",
    idea: "Three solid cards stepping back in tint, a nod to the three bars, with the check cut out of the top card.",
  },
  {
    id: "H", name: "Square stack", logo: "small",
    idea: "The plain, geometric take: two upright cards on the pixel grid. Now the logo's small-size drawing.",
  },
  {
    id: "I", name: "Question and answer",
    idea: "Both sides of a flashcard: the question behind, the checked answer in front.",
    art: <>
      <g transform="rotate(-10 11.75 16)">
        <rect x="7" y="9.75" width="9.5" height="12.5" rx="2.2" strokeWidth="2.2" />
        <path d="M9.9 13.9a1.9 1.9 0 1 1 3 1.5c-.7.5-1.1.9-1.1 1.7" strokeWidth="1.9" />
        <path d="M11.8 19.6h0" strokeWidth="2.2" />
      </g>
      <g transform="rotate(8 20.25 16.5)">
        <rect x="15.5" y="10.25" width="9.5" height="12.5" rx="2.2" fill={CUT} stroke={CUT} strokeWidth="4.8" />
        <rect x="15.5" y="10.25" width="9.5" height="12.5" rx="2.2" strokeWidth="2.2" />
        <path d="M18 16.8l1.6 1.7 3-3.4" strokeWidth="2.1" />
      </g>
    </>,
  },
];

function Mark({ alternative, size, variant = "default" }: { alternative: Alternative; size: number; variant?: LogoVariant }) {
  const maskId = useId();
  // The real mono mark is trimmed to its cards and sized by their height; scale it to match the untrimmed drawings beside it.
  if (alternative.logo) return <LogoMark size={variant === "mono" ? Math.round(size * 0.6) : size} variant={variant} drawing={alternative.logo} />;
  return <svg className="logo-mark" data-variant={variant} viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" focusable="false">
    <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="32" height="32">
      <g fill="none" stroke="#fff" strokeLinecap="round" strokeLinejoin="round">{alternative.art}</g>
    </mask>
    {variant !== "mono" && <rect className="logo-mark-tile" width="32" height="32" rx="9" />}
    <rect className="logo-mark-cards" width="32" height="32" mask={`url(#${maskId})`} />
  </svg>;
}

export function LogoAlternatives() {
  return <div className={styles.logoGrid}>
    {alternatives.map(alternative => <figure key={alternative.id} className={styles.logoTile} aria-label={`Option ${alternative.id}: ${alternative.name}`}>
      <span className="logo" style={{ "--logo-size": "40px" } as CSSProperties}>
        <Mark alternative={alternative} size={40} />
        <span className="logo-text"><span className="logo-name">Certprep</span></span>
      </span>
      <span className={styles.cluster} style={{ color: "var(--ink)" }}>
        <Mark alternative={alternative} size={64} />
        <Mark alternative={alternative} size={32} variant="brand" />
        <Mark alternative={alternative} size={32} variant="mono" />
        <Mark alternative={alternative} size={16} />
      </span>
      <figcaption><strong className={styles.optionName}>{alternative.id} · {alternative.name}{alternative.status && ` (${alternative.status})`}</strong>{alternative.idea}</figcaption>
    </figure>)}
  </div>;
}
