import { AppShell } from "@/components/app-shell";
import { EmptyState } from "@/components/ui/page-states";

export default function NotFound() {
  return <AppShell>
    <EmptyState title="Page not found." description="Open session setup to start practicing." href="/" label="Session setup" />
  </AppShell>;
}
