import type { Metadata, Viewport } from "next";
import { Anton, Bebas_Neue, EB_Garamond } from "next/font/google";
import "./globals.css";
import { Analytics } from "@vercel/analytics/next";

// Valon Marqs type system (DESIGN_LANGUAGE.md section 2): Bebas headings, Anton numbers, Garamond body.
const bebas = Bebas_Neue({ variable: "--font-bebas", weight: "400", subsets: ["latin"] });
const anton = Anton({ variable: "--font-anton", weight: "400", subsets: ["latin"] });
const garamond = EB_Garamond({
  variable: "--font-garamond",
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "VimProof · VALON MARQS",
  description: "Earn your seat.",
  robots: { index: false, follow: false },
  icons: { icon: "/brand/favicon-64.png", apple: "/brand/spear-white.png" },
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "VimProof" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1, // no maximumScale: people must be able to pinch-zoom (WCAG 1.4.4)
  viewportFit: "cover",
  themeColor: "#011C3A",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${bebas.variable} ${anton.variable} ${garamond.variable} antialiased`}>
      <body className="min-h-dvh">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
