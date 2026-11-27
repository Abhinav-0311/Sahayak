import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sahayak · बोलिए, अगला कदम जानिए",
  description: "मध्य प्रदेश में सरकारी योजनाओं की तैयारी, हिंदी में बातचीत के साथ।",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="hi">
      <body>{children}</body>
    </html>
  );
}
