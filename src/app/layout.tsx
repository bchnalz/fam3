import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

// Plus Jakarta Sans: an open-source typeface designed in Jakarta.
const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"], weight: ["400", "500", "600", "700", "800"] });

export const metadata: Metadata = {
  title: { default: "fam3", template: "%s · fam3" },
  description: "Pohon keluarga yang bisa disambungkan dengan keluarga lain, mudah dipakai semua umur.",
  applicationName: "fam3",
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
        {children}
      </body>
    </html>
  );
}
