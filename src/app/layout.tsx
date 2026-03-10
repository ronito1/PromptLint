import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "PromptLint v0",
  description: "Analyze and optimize LLM prompts before you run them."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
