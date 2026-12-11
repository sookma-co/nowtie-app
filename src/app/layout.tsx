import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const grotesk = Space_Grotesk({ variable: "--font-grotesk", subsets: ["latin"], weight: ["500", "700"] });

export const metadata: Metadata = {
  title: { default: "Nowtie", template: "%s · Nowtie" },
  description: "Dikabari saat pesananmu siap. Tanpa aplikasi, tanpa daftar.",
  applicationName: "Nowtie",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#0E7C6B",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${inter.variable} ${grotesk.variable}`}>
      <body>{children}</body>
    </html>
  );
}
