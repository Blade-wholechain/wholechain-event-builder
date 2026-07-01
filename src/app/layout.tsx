import type { Metadata } from "next";
import { SETTINGS_STORAGE_KEY } from "@/lib/types";
import "./globals.css";

export const metadata: Metadata = {
  title: "Wholechain Event Builder",
  description:
    "Upload business documents and build Wholechain events with Claude",
};

const themeInitScript = `
(function () {
  try {
    var stored = localStorage.getItem(${JSON.stringify(SETTINGS_STORAGE_KEY)});
    if (!stored) return;
    var config = JSON.parse(stored);
    if (config.darkMode) document.documentElement.classList.add('dark');
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="antialiased min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 transition-colors">
        {children}
      </body>
    </html>
  );
}
