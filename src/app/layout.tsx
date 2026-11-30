import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'FormSaathi – आपका फॉर्म भरने का साथी',
  description: 'Voice-first form filling assistant for rural India. बोलकर फॉर्म भरें — हिंदी में।',
  manifest: '/manifest.json',
  icons: {
    icon: '/icon-192.png',
    apple: '/icon-192.png',
  },
  openGraph: {
    title: 'FormSaathi – आपका फॉर्म भरने का साथी',
    description: 'अपनी आवाज़ से फॉर्म भरें। बैंक फॉर्म, PAN कार्ड, शिकायत पत्र — सब कुछ।',
    type: 'website',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: '#FF9933',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="hi">
      <head>
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
      </head>
      <body className="bg-[#f8f4ef] text-gray-900 antialiased">
        <div className="min-h-dvh flex flex-col items-center justify-start">
          <div className="w-full max-w-[480px] min-h-dvh flex flex-col relative shadow-2xl bg-white">
            {children}
          </div>
        </div>
      </body>
    </html>
  );
}
