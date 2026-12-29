import { Geist } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import { BRAND } from "@/config/brand.config";
import TopLoader from "@/components/layout/TopLoader";
const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });
export const metadata = {
  title: `${BRAND.name} | Every Piece Has Value`,
  description: BRAND.description,
  openGraph: {
    title: `${BRAND.name} | Every Piece Has Value`,
    description: BRAND.description,
    siteName: BRAND.name,
  },
  twitter: {
    card: "summary",
    title: `${BRAND.name} | Every Piece Has Value`,
    description: BRAND.description,
  },
};
export default function RootLayout({ children }) {
  return (
    <html lang="en" className={geist.variable}>
      <body>
        <TopLoader />
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
