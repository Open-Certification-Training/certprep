export function shortDate(date: string) {
  return new Date(date).toLocaleDateString(undefined, { month: "short", day: "numeric", year: new Date(date).getFullYear() !== new Date().getFullYear() ? "numeric" : undefined });
}
export function shortTime(date: string) {
  return new Date(date).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}
