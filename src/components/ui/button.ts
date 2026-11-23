/** Class names for the shared button styles in globals.css. Works on <button> and <Link>. */
export type ButtonVariant = "primary" | "secondary" | "danger" | "text";

export function buttonClass(variant: ButtonVariant = "secondary", extra?: string) {
  const base = variant === "secondary" ? "button" : `button button-${variant}`;
  return extra ? `${base} ${extra}` : base;
}
