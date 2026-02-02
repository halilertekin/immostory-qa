import type { Metadata } from "next";
import { Source_Sans_3, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { AuthProvider } from "@/contexts/AuthContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { redirect } from "next/navigation";
import { Toaster } from 'sonner';

// Vlaanderen Design System - Source Sans 3 (Level 4)
// See: https://www.vlaanderen.be/vlaanderen-design-system/foundations/typografie
const sourceSans = Source_Sans_3({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
  weight: ["300", "400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Immostory - Belgian Real Estate Automation",
  description: "AI-powered real estate video generation and social media automation platform",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Redirect root to default locale
  if (typeof window === 'undefined') {
    // This will be handled by proxy instead
  }

  return (
    <html suppressHydrationWarning>
      <body suppressHydrationWarning className={`${sourceSans.variable} ${jetbrainsMono.variable} font-sans antialiased bg-background text-foreground`}>
        <AuthProvider>
          <LanguageProvider>
            <ThemeProvider>
              {children}
              <Toaster position="top-right" richColors />
            </ThemeProvider>
          </LanguageProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
