import type { ReactNode } from "react";
import "./globals.css";

export const metadata = {
  title: "貴賓座席編排 (研討會)",
  description: "貴賓座席編排 (研討會)",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-Hant">
      <body>{children}</body>
    </html>
  );
}
