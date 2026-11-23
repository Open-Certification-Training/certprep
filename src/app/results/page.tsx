import { Suspense } from "react";
import { ResultsView } from "@/features/progress/results-view";
import { LoadingState } from "@/components/ui/page-states";

export const metadata = { title: "Results" };
export default function Page() {
  return <Suspense fallback={<div className="container"><LoadingState /></div>}><ResultsView /></Suspense>;
}
