import {PushControl} from '@/components/order/PushControl';
import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import { ThemeProvider } from '@/lib/store/theme-context';
import { AuthProvider } from '@/lib/store/auth-context';
import { CartProvider } from '@/lib/store/cart-store';
import { OrderProvider } from '@/lib/store/order-store';
import { MenuProvider } from '@/lib/store/menu-store';
import Navbar from '@/components/layout/Navbar';
import AppUpdateBanner from '@/components/app/AppUpdateBanner';
import Footer from '@/components/layout/Footer';
import ActiveOrderMiniTracker from '@/components/order/ActiveOrderMiniTracker';

const plusJakartaSans = localFont({
  src: '../../node_modules/@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2',
  weight: '400 800',
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = localFont({
  src: '../../node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2',
  weight: '400 800',
  variable: '--font-mono',
  display: 'swap',
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  title: 'MILLET CAFE – Organic & Wholesome Food Delivery',
  description:
    'Order fresh millet bowls, stone-ground ragi wraps, cold-pressed brews, and healthy snacks delivered across campus.',
  keywords: ['millet cafe', 'campus food delivery', 'healthy food', 'ragi wraps', 'millet bowls'],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen min-h-[100dvh] flex flex-col bg-[#FAF8F3] text-[#1A1714] font-sans antialiased transition-colors duration-200 selection:bg-[#F5C443] selection:text-[#1A1714]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2.5 focus:rounded-full focus:bg-[#1A1714] focus:text-white focus:text-xs focus:font-semibold focus:shadow-lg"
        >
          Skip to main content
        </a>
        <ThemeProvider>
          <AuthProvider>
            <MenuProvider>
              <CartProvider>
                <OrderProvider>
                  <Navbar />
                  <AppUpdateBanner />
                  <main id="main-content" className="flex-1 w-full overflow-x-clip">
                    {children}
                  </main>
                  <ActiveOrderMiniTracker />
                  <PushControl />
                  <Footer />
                </OrderProvider>
              </CartProvider>
            </MenuProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
