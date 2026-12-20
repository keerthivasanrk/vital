import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VITAL Admin Operations Console",
  description: "Moderation, Camera Verification Review, AI Monitoring, and Commercial Ops",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

