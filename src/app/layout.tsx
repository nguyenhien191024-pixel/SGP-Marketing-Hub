import type { Metadata } from "next";
import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";
import { getTheme } from "@/lib/data/lookups";
import "./globals.css";

export const metadata: Metadata = {
  title: "SGP Marketing Hub",
  description: "Quản trị Social Media & Marketing — SGP Logistics",
  robots: { index: false, follow: false },
};

const HEX = /^#[0-9a-fA-F]{6}$/;

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const theme = await getTheme();
  const vars =
    theme && HEX.test(theme.primary) && HEX.test(theme.sky) && HEX.test(theme.accent)
      ? `:root{--brand-primary:${theme.primary};--brand-sky:${theme.sky};--brand-accent:${theme.accent};}`
      : "";
  return (
    <html lang="vi" suppressHydrationWarning className="h-full">
      <head>{vars ? <style>{vars}</style> : null}</head>
      <body className="min-h-full">
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem disableTransitionOnChange>
          {children}
          <Toaster richColors position="bottom-right" closeButton />
        </ThemeProvider>
      </body>
    </html>
  );
}
