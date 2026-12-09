import type { Metadata, Viewport } from "next";
import { deva, inter } from "@/lib/fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Reel Guru Studio",
  description: "Turn reel audio into an animated 9:16 storytelling video — free, in your browser.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#000000",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${deva.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-black text-foreground">{children}</body>
    </html>
  );
}
