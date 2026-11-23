import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

const siteUrl = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "BuilderAI: visual AI agent builder", template: "%s · BuilderAI" },
  description:
    "Design AI agents on a drag-and-drop canvas, attach tools, and chat with them in real time. Powered by Claude and LangGraph.",
  openGraph: { type: "website", siteName: "BuilderAI", title: "BuilderAI", description: "Design AI agents on a canvas and watch each step." },
  twitter: { card: "summary_large_image", title: "BuilderAI", description: "Design AI agents on a canvas and watch each step." },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-screen flex-col bg-white font-sans text-neutral-900">
        {children}
      </body>
    </html>
  );
}
