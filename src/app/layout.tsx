import type { Metadata } from "next";
import { ProgressProvider } from "@/features/progress/progress-provider";
import { AccountProvider } from "@/features/account/account-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Practice | Open Certification Training", template: "%s | Open Certification Training" },
  description: "Free, community-built certification practice. Learn at your own pace, with progress saved in your browser.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="certprep-theme" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `try{const t=localStorage.getItem("certprep.theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch{}` }} />
      </head>
      <body><ProgressProvider><AccountProvider>{children}</AccountProvider></ProgressProvider></body>
    </html>
  );
}
