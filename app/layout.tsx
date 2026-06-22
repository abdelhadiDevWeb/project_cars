import type { Metadata, Viewport } from "next";
import { Inter, Poppins } from "next/font/google";
import "./globals.css";
import { UserProvider } from "../contexts/UserContext";
import { LanguageProvider } from "../contexts/LanguageContext";
import GlobalLanguageSwitcher from "../components/GlobalLanguageSwitcher";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "CarSure DZ - Achetez et vendez des véhicules certifiés en Algérie",
  description: "Plateforme de confiance pour acheter et vendre des véhicules d'occasion certifiés en Algérie. Véhicules vérifiés par des ateliers agréés.",
  icons: {
    icon: [
      { url: "/favicon-16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/favicon-192.png", sizes: "192x192", type: "image/png" },
    ],
    shortcut: "/favicon-32.png",
    apple: "/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${inter.variable} ${poppins.variable} antialiased overflow-x-hidden`}
      >
        <LanguageProvider>
          <UserProvider>
            {children}
            <GlobalLanguageSwitcher />
          </UserProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
