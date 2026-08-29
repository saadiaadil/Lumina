import type { Metadata } from "next";
import { Manrope, DM_Serif_Display } from "next/font/google";
import "./globals.css";

const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"] });
const serif = DM_Serif_Display({ variable: "--font-display", subsets: ["latin"], weight: "400" });

export const metadata: Metadata = {
  title: { default: "Lumina — Learn without limits", template: "%s · Lumina" },
  description: "A beautifully focused learning platform for ambitious minds.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${manrope.variable} ${serif.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
