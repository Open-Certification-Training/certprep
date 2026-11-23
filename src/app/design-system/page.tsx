import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { AppShell } from "@/components/app-shell";
import { LOGO_SMALL_BELOW, Logo, LogoMark, logoDeck } from "@/components/brand/logo";
import { buttonClass, type ButtonVariant } from "@/components/ui/button";
import { LoadingState } from "@/components/ui/page-states";
import { AnswerIcon, AnswerResult, AnswerVerdict, answerState, answerStateClass } from "@/features/practice/components/answer-state";
import type { Question } from "@/lib/content/types";
import { DialogDemo } from "./dialog-demo";
import { LogoAlternatives } from "./logo-alternatives";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Design system",
  robots: { index: false, follow: false },
};

const colors = {
  Surfaces: ["paper", "surface", "line", "control-border", "hover", "disabled"],
  Text: ["ink", "muted"],
  Action: ["action", "action-ink", "action-edge", "action-hover", "action-glow"],
  Roles: ["link", "selected", "selected-soft", "correct", "correct-soft", "incorrect", "incorrect-soft", "danger", "danger-soft", "notice", "notice-soft", "focus"],
};
const roleSource: Record<string, string> = {
  link: "choice", selected: "choice", "selected-soft": "choice-soft", correct: "success", "correct-soft": "success-soft",
  incorrect: "review", "incorrect-soft": "review-soft", danger: "review", "danger-soft": "review-soft", notice: "review", "notice-soft": "review-soft",
};
const textSizes = ["2xs", "xs", "sm", "md", "base", "lg", "xl", "2xl", "display", "numeral"];
const weights = ["regular", "medium", "semibold", "bold", "heavy"];
const spaces = ["0-5", "1", "1-5", "2", "2-5", "3", "4", "4-5", "5", "6", "7", "8"];
const radii = ["sm", "control", "md", "panel", "round"];
const variants: ButtonVariant[] = ["primary", "secondary", "danger", "text"];

const single = { kind: "single-choice", correctOptionIds: ["dns"], options: [{ id: "dns", text: "DNS" }, { id: "dhcp", text: "DHCP" }, { id: "ntp", text: "NTP" }, { id: "snmp", text: "SNMP" }] } as Question;
const multiple = { kind: "multiple-choice", correctOptionIds: ["dns", "llmnr"], options: [{ id: "dns", text: "DNS" }, { id: "llmnr", text: "LLMNR" }, { id: "ntp", text: "NTP" }, { id: "snmp", text: "SNMP" }] } as Question;
const samples = [
  { title: "Single choice, wrong", question: single, picked: ["dhcp"] },
  { title: "Single choice, right", question: single, picked: ["dns"] },
  { title: "Multi-select, partly right", question: multiple, picked: ["dns", "ntp"] },
];

const cssVar = (name: string) => `var(--${name})`;

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return <section className={styles.section} aria-labelledby={id}><h2 id={id}>{title}</h2>{children}</section>;
}

/** How the full logo mark is built: the tile, the three card positions, and the point they turn around. */
function LogoConstruction() {
  const { card, pivot, layers } = logoDeck;
  const center = { x: card.x + card.width / 2, y: card.y + card.height / 2 };
  return <svg className={styles.construction} viewBox="-1 -1 38 34" role="img" aria-label="Three copies of one card, turned 10.5 degrees apart around a point off the lower-right corner of the tile">
    <rect width="32" height="32" rx="9" fill="none" stroke="var(--control-border)" strokeWidth=".3" strokeDasharray="1 1" />
    {layers.map(({ turn }) => <g key={turn} transform={`rotate(${turn} ${pivot.x} ${pivot.y})`}>
      <path d={`M${pivot.x} ${pivot.y}L${center.x} ${center.y}`} stroke="var(--selected)" strokeWidth=".25" />
      <rect {...card} fill="none" stroke="currentColor" strokeWidth=".5" />
      <circle cx={center.x} cy={center.y} r=".6" fill="var(--selected)" />
    </g>)}
    <circle cx={pivot.x} cy={pivot.y} r="1" fill="var(--selected)" />
  </svg>;
}

export default function DesignSystemPage() {
  return <AppShell wide>
    <header className={styles.intro}>
      <h1>Design system</h1>
      <p>Tokens and shared components from <code>src/app/globals.css</code>. Use the theme picker to check light and dark. This page is not linked from the app and is excluded from search indexing.</p>
    </header>

    <Section id="ds-logo" title="Logo">
      <p className={styles.note}><code>&lt;Logo /&gt;</code> and <code>&lt;LogoMark /&gt;</code> from <code>@/components/brand/logo</code>. The mark is a deck of three flashcards with a check cut out of the top card. Colors come from tokens, so the logo follows the light and dark themes.</p>

      <h3>Lockups</h3>
      <div className={styles.logoGrid}>
        <figure className={styles.logoTile}><Logo size={40} /><figcaption>Primary</figcaption></figure>
        <figure className={styles.logoTile}><Logo size={40} descriptor label="Certprep, Open Certification Training" /><figcaption>With descriptor, for formal or first-time contexts</figcaption></figure>
        <figure className={styles.logoTile}><span className="wordmark"><LogoMark size={26} variant="mono" />Certprep</span><figcaption>App header: no tile, cards 26 px tall</figcaption></figure>
      </div>

      <h3>On light and dark</h3>
      <div className={styles.logoGrid}>
        <figure className={`certprep-theme ${styles.logoTile}`} data-theme="light"><Logo size={36} /><figcaption>Light</figcaption></figure>
        <figure className={`certprep-theme ${styles.logoTile}`} data-theme="dark"><Logo size={36} /><figcaption>Dark</figcaption></figure>
        <figure className={`${styles.logoTile} ${styles.logoOnBrand}`}><Logo size={36} variant="mono" /><figcaption>Single color, on the action green</figcaption></figure>
      </div>

      <h3>Mark</h3>
      <div className={styles.logoGrid}>
        <figure className={styles.logoTile}><span className={styles.cluster}><LogoMark size={64} /><LogoMark size={32} /></span><figcaption>Default</figcaption></figure>
        <figure className={styles.logoTile}><span className={styles.cluster}><LogoMark size={64} variant="brand" /><LogoMark size={32} variant="brand" /></span><figcaption>Brand · promotional use</figcaption></figure>
        <figure className={styles.logoTile}><span className={styles.cluster} style={{ color: "var(--ink)" }}><LogoMark size={40} variant="mono" /><LogoMark size={20} variant="mono" /></span><figcaption>Mono · cards only, trimmed to the cards. Size sets their height.</figcaption></figure>
      </div>

      <h3>Sizes</h3>
      <p className={styles.note}>The mark has two drawings. <code>&lt;LogoMark /&gt;</code> picks one from its <code>size</code>, so there is nothing to choose in normal use. The app icon (<code>src/app/icon.svg</code>) is the small drawing. Mono marks switch at the same drawing scale, about 15 px tall.</p>
      <div className={styles.logoGrid}>
        <figure className={`${styles.logoTile} ${styles.logoTileWide}`}>
          <span className={styles.sizeRow}>{[96, 64, 48, 32, 24].map(size => <span key={size}><LogoMark size={size} />{size}</span>)}</span>
          <figcaption>Full mark, three cards: {LOGO_SMALL_BELOW} px and up</figcaption>
        </figure>
        <figure className={`${styles.logoTile} ${styles.logoTileWide}`}>
          <span className={styles.sizeRow}>
            <span><LogoMark size={96} drawing="small" />enlarged</span>
            {[20, 16].map(size => <span key={size}><LogoMark size={size} />{size}</span>)}
            <span><LogoMark size={16} drawing="full" />16, full mark</span>
          </span>
          <figcaption>Small mark, two upright cards on whole pixels: below {LOGO_SMALL_BELOW} px. The full mark at 16 px is shown last for comparison.</figcaption>
        </figure>
      </div>

      <h3>Construction and usage</h3>
      <div className={styles.logoGrid}>
        <figure className={styles.logoTile}><LogoConstruction /><figcaption>One card drawn three times, each copy turned 10.5° further around a single point. Tints step back 100, 60, 32%.</figcaption></figure>
        <figure className={styles.logoTile}><span className={styles.clearSpace}><Logo size={40} /></span><figcaption>Clear space: keep at least half the mark&apos;s height free on every side.</figcaption></figure>
        <div className={styles.rules}>
          <p><strong>Minimum size:</strong> 16 px for the mark, 24 px mark height for the lockup.</p>
          <p><strong>Tile or no tile:</strong> the app header uses the mark without its tile (<code>variant=&quot;mono&quot;</code>). Keep the tile for the app icon, a mark shown on its own, and promotional use.</p>
          <p><strong>Do:</strong> use the components so colors follow the theme and small sizes get the small drawing; link the lockup to the home page with an accessible name.</p>
          <p><strong>Don&apos;t:</strong> stretch or rotate it, recolor or re-tint individual cards, add shadows or outlines, or set &ldquo;Certprep&rdquo; in another typeface.</p>
          <p><a href="/icon.svg" download="certprep-icon.svg">Download the app icon (SVG)</a></p>
        </div>
      </div>

      <details className={styles.alternatives}>
        <summary>Alternatives explored <span className="chevron" aria-hidden="true" /></summary>
        <p className={styles.note}>Directions drawn before G was adopted on November 23, 2026. A is the previous logo; its three bars stay on as the difficulty rating (<code>.signal-bars</code>). The app uses none of these drawings except G and H.</p>
        <LogoAlternatives />
      </details>
    </Section>

    <Section id="ds-color" title="Color">
      <p className={styles.note}>Components use the semantic roles. Each role currently points to a raw hue (shown in parentheses), so a role can be recolored on its own.</p>
      {Object.entries(colors).map(([group, names]) => <div key={group} className={styles.rows}>
        <h3>{group}</h3>
        <div className={styles.swatches}>{names.map(name => <div key={name} className={styles.swatch}>
          <span style={{ background: cssVar(name) }} />
          <code>--{name}</code>
          {roleSource[name] && <small>(--{roleSource[name]})</small>}
        </div>)}</div>
      </div>)}
    </Section>

    <Section id="ds-type" title="Typography">
      <div className={styles.rows}>{textSizes.map(size => <div key={size} className={styles.row}>
        <code>--text-{size}</code>
        <span className={styles.typeSample} style={{ fontSize: cssVar(`text-${size}`) }}>Subnet the network</span>
      </div>)}</div>
      <h3>Weights</h3>
      <div className={styles.rows}>{weights.map(weight => <div key={weight} className={styles.row}>
        <code>--weight-{weight}</code>
        <span style={{ fontWeight: cssVar(`weight-${weight}`) }}>The quick brown fox configures VLAN 20</span>
      </div>)}</div>
      <p className={styles.note}>Families: <code>--type-ui</code> for text, <code>--type-heading</code> for headings and buttons, <code>--type-mono</code> for codes and commands. Tracking: <code>--tracking-heading</code> for headings, <code>--tracking-display</code> for display sizes.</p>
    </Section>

    <Section id="ds-space" title="Spacing">
      <div className={styles.rows}>{spaces.map(space => <div key={space} className={styles.row}>
        <code>--space-{space}</code>
        <span className={styles.spaceBar} style={{ inlineSize: cssVar(`space-${space}`) }} />
      </div>)}</div>
      <p className={styles.note}>Sizing: <code>--target-min</code> (44px touch target), <code>--control-height</code> (buttons and selects), <code>--measure</code> (max line length).</p>
    </Section>

    <Section id="ds-shape" title="Shape and elevation">
      <div className={styles.shapes}>
        {radii.map(radius => <div key={radius} className={styles.shape} style={{ borderRadius: cssVar(`radius-${radius}`) }}><code>--radius-{radius}</code></div>)}
        <div className={styles.shape} style={{ borderRadius: "var(--radius-control)", boxShadow: "var(--shadow-panel)" }}><code>--shadow-panel</code></div>
        <div className={styles.shape} style={{ borderRadius: "var(--radius-control)", background: "var(--action)", borderColor: "var(--action-edge)", boxShadow: "var(--shadow-action)", color: "var(--action-ink)" }}><code>--shadow-action</code></div>
      </div>
      <p className={styles.note}>Motion: <code>--duration-fast</code> (press), <code>--duration-base</code> (content change), <code>--duration-slow</code> (progress), <code>--ease-out</code>. All motion is disabled under reduced-motion preferences.</p>
    </Section>

    <Section id="ds-buttons" title="Buttons">
      <p className={styles.note}><code>buttonClass(variant)</code> from <code>@/components/ui/button</code>. Works on buttons and links.</p>
      <div className={styles.cluster}>{variants.map(variant => <button key={variant} type="button" className={buttonClass(variant)}>{variant[0].toUpperCase() + variant.slice(1)}</button>)}</div>
      <div className={styles.cluster}>{variants.map(variant => <button key={variant} type="button" className={buttonClass(variant)} disabled>Disabled</button>)}</div>
    </Section>

    <Section id="ds-choice" title="Choice">
      <p className={styles.note}><code>.choice</code> on a label wrapping an input, or on a button with <code>aria-current</code> or <code>aria-pressed</code>.</p>
      <fieldset className={styles.choices} style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="sr-only">Example choices</legend>
        <label className="choice"><input type="radio" name="ds-choice" defaultChecked /> Selected</label>
        <label className="choice"><input type="radio" name="ds-choice" /> Unselected</label>
        <label className="choice"><input type="radio" name="ds-choice-disabled" disabled /> Disabled</label>
      </fieldset>
      <div className={styles.cluster}>
        <button type="button" className={`choice ${styles.numberChoice}`} aria-current="step">1</button>
        <button type="button" className={`choice ${styles.numberChoice}`}>2</button>
        <button type="button" className={`choice ${styles.numberChoice}`} disabled>3</button>
      </div>
      <h3>Answer states</h3>
      <p className={styles.note}>After grading, a status icon replaces the input and the verdict appears in the feedback area below. Options never move or resize: the label column is always reserved and states only change color. The correct answer is always the strongest row. Components are in <code>features/practice/components/answer-state.tsx</code>.</p>
      {samples.map(({ title, question, picked }) => <div key={title} className={styles.rows}>
        <span className={styles.note}>{title}</span>
        <ul className="answer-options" style={{ margin: 0 }} aria-label={`${title} example`}>
          {question.options.map(option => {
            const state = answerState(question, picked, option.id);
            return <li key={option.id} className={`answer-option ${answerStateClass[state]}`}>
              <AnswerIcon state={state} multiple={question.kind === "multiple-choice"} />
              <span className="answer-label">{option.text}</span>
              <AnswerResult state={state} />
            </li>;
          })}
        </ul>
        <div className={`callout answer-feedback ${picked.length === question.correctOptionIds.length && picked.every(id => question.correctOptionIds.includes(id)) ? "" : "callout-incorrect"}`}><AnswerVerdict question={question} selectedIds={picked} /></div>
      </div>)}
    </Section>

    <Section id="ds-controls" title="Segmented control and select">
      <div className="segmented" role="group" aria-label="Example segmented control">
        <button type="button" className="segmented-item" aria-pressed="true">Quiz</button>
        <button type="button" className="segmented-item" aria-pressed="false">Practice</button>
      </div>
      <label className={styles.rows}>
        <span className={styles.note}>Select</span>
        <span className={`select ${styles.select}`}><select defaultValue="1"><option value="1">1.0 Networking concepts</option><option value="2">2.0 Network implementation</option></select></span>
      </label>
      <details>
        <summary className={styles.cluster} style={{ listStyle: "none" }}>Disclosure with <code>.chevron</code> <span className="chevron" aria-hidden="true" /></summary>
        <p className={styles.note}>The chevron rotates when its details element is open.</p>
      </details>
    </Section>

    <Section id="ds-feedback" title="Callouts and status">
      <div className="callout"><p>Correct: <code>.callout</code></p></div>
      <div className="callout callout-incorrect"><p>Incorrect: <code>.callout callout-incorrect</code></p></div>
      <div className="callout callout-selected"><p>Informational: <code>.callout callout-selected</code></p></div>
      <div className="callout callout-notice"><p>Notice: <code>.callout callout-notice</code></p></div>
      <p className="error-message" style={{ margin: 0 }}>Error message: <code>.error-message</code></p>
      <LoadingState message="Loading state" />
      <div className={styles.cluster} style={{ color: "var(--selected)" } as CSSProperties}>
        <span className="signal-bars" aria-hidden="true"><span /><span /><span /></span>
        <span className={styles.note}><code>.signal-bars</code>: difficulty mark</span>
      </div>
    </Section>

    <Section id="ds-overlay" title="Dialog and overlay">
      <p className={styles.note}>Use a native <code>&lt;dialog className=&quot;dialog&quot;&gt;</code> opened with <code>showModal()</code>. The backdrop blurs the page (<code>--overlay-blur</code>) and adds a black vignette from <code>--overlay-center</code> behind the dialog to <code>--overlay-edge</code> at the screen edges. With reduced transparency it becomes a flat <code>--overlay-solid</code>; with reduced motion it appears without the fade and lift. Put a <code>.dialog-header</code> with the title and a Close button first.</p>
      <div className={styles.cluster}><DialogDemo /></div>
    </Section>

    <Section id="ds-keyboard" title="Keyboard">
      <p className={styles.note}>Shortcuts are opt-in: off until turned on in the question screen&apos;s shortcuts dialog. When on, <code>.key-hint</code> keycaps appear before answers and <code>.button-key</code> keycaps appear inside buttons (fine-pointer devices only), and controls get <code>aria-keyshortcuts</code>.</p>
      <div className={styles.cluster}>
        <kbd>1</kbd><kbd>W</kbd><kbd>P</kbd><kbd>Enter</kbd><kbd>?</kbd>
        <button type="button" className={buttonClass("primary")}>Check answer<kbd className="button-key" aria-hidden="true">W</kbd></button>
        <button type="button" className={buttonClass("text")}>Previous<kbd className="button-key" aria-hidden="true">P</kbd></button>
      </div>
    </Section>

    <Section id="ds-panel" title="Panel">
      <div className="panel"><h3>Panel</h3><p className="subtitle"><code>.panel</code> groups related content. Add <code>.state-panel</code> for centered empty, error, and not-found states.</p></div>
    </Section>

    <Section id="ds-breakpoints" title="Breakpoints">
      <div className={styles.tableWrap}><table className={styles.table}>
        <thead><tr><th scope="col">Name</th><th scope="col">Query</th><th scope="col">Use</th></tr></thead>
        <tbody>
          <tr><th scope="row">xs</th><td><code>(width &lt;= 24rem)</code></td><td>Small phones: tighter padding and gaps.</td></tr>
          <tr><th scope="row">sm</th><td><code>(width &lt;= 36rem)</code></td><td>Phones: stacked header, narrower page margins.</td></tr>
          <tr><th scope="row">md</th><td><code>(width &lt;= 48rem)</code></td><td>Compact layout: single column setup, auto-advancing single-choice questions.</td></tr>
        </tbody>
      </table></div>
      <p className={styles.note}>Import <code>breakpoints</code> from <code>@/lib/breakpoints</code> in TypeScript. Answer rows also use a container query on <code>.answer-options</code>.</p>
    </Section>
  </AppShell>;
}
