import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { MotionProvider } from "@/components/motion-provider";
import { PwaProvider } from "@/components/pwa/pwa-context";
import { PwaRootNotices } from "@/components/pwa/pwa-notices";
import "./globals.css";

// Plus Jakarta Sans: an open-source typeface designed in Jakarta.
const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"], weight: ["400", "500", "600", "700", "800"] });

export const metadata: Metadata = {
  title: { default: "fam3", template: "%s · fam3" },
  description: "Pohon keluarga yang bisa disambungkan dengan keluarga lain, mudah dipakai semua umur.",
  applicationName: "fam3",
  appleWebApp: { capable: true, title: "fam3", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  icons: {
    icon: [{ url: "/icons/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1714" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={jakarta.variable}>
      <body>
        {/* Restore the reader's text size before first paint, so text never jumps. */}
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static inline script, no user data
          dangerouslySetInnerHTML={{
            __html: "try{var f=localStorage.getItem('fam3:fs');if(f)document.documentElement.style.setProperty('--fs',f+'px')}catch(e){}",
          }}
        />
        <MotionProvider>
          <PwaProvider>
            {children}
            <PwaRootNotices />
          </PwaProvider>
        </MotionProvider>
      </body>
    </html>
  );
}
