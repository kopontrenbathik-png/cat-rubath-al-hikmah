import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CAT Ujian - Pondok Pesantren Rubath Al Hikmah",
  description: "Sistem Ujian Berbasis Komputer & Mobile Pondok Pesantren Rubath Al Hikmah",
  icons: {
    icon: "/logo.png",
    apple: "/logo.png",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
