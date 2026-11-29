import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans, Tinos } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono-tech",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const tinos = Tinos({
  variable: "--font-tinos",
  subsets: ["latin"],
  weight: ["400", "700"],
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: "AutoMakalah — Precision Academic Paper Workbench",
  description:
    "Ruang kerja penyusun & pengatur format makalah akademik otomatis (Margin 4-4-3-3, Times New Roman 12pt, Spasi 1.5, Daftar Isi & Nomor Halaman Romawi/Arab). Ekspor ke Microsoft Word (.docx).",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${jakarta.variable} ${jetbrainsMono.variable} ${tinos.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-zinc-50 text-zinc-900 font-sans selection:bg-zinc-900 selection:text-white">
        {children}
      </body>
    </html>
  );
}
