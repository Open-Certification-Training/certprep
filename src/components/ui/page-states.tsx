import Link from "next/link";
import { ContentError } from "@/lib/content/client";
import { buttonClass } from "@/components/ui/button";

export function LoadingState({ message = "Loading…" }: { message?: string }) {
  return <p className="loading-state" role="status">{message}</p>;
}

export function ContentFailure({ error, retry, title = "Content is unavailable." }: { error: Error; retry: () => void; title?: string }) {
  const detail = error instanceof ContentError && error.kind === "version"
    ? "This content needs an updated version of the application."
    : error instanceof ContentError && error.kind === "empty"
      ? "No certifications have been published yet."
      : error instanceof ContentError && error.kind === "not-found"
        ? "This certification could not be found."
        : "We couldn’t load the training content. Please try again.";
  return <section className="panel state-panel" role="alert"><h1>{title}</h1><p className="subtitle">{detail}</p><div className="actions"><button className={buttonClass("primary")} onClick={retry}>Try again</button></div></section>;
}

export function EmptyState({ title, description, href, label }: { title: string; description: string; href: string; label: string }) {
  return <section className="panel state-panel"><h1>{title}</h1><p className="subtitle">{description}</p><div className="actions"><Link className={buttonClass("primary")} href={href}>{label}</Link></div></section>;
}
