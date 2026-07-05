import type { Metadata } from "next";
import { Archivo, JetBrains_Mono } from "next/font/google";
import { Providers } from "./providers";
import "./globals.css";

const archivo = Archivo({
  subsets: ["latin"],
  weight: ["400", "500", "700", "900"],
  variable: "--font-sans",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "NETT — The clearing house that sees nothing",
  description:
    "Confidential multilateral netting on Ethereum. Obligations stay encrypted end to end; only net positions settle. Built on Zama FHE.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body
        className={`${archivo.variable} ${jetbrains.variable}`}
        style={{ fontFamily: "var(--font-sans), sans-serif" }}
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
