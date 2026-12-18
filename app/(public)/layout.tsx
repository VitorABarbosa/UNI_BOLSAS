import type { ReactNode } from 'react';
import { PromoStrip } from '@/components/public/shell/PromoStrip';
import { Header } from '@/components/public/shell/Header';
import { Footer } from '@/components/public/shell/Footer';
import { FloatingWA } from '@/components/public/shell/FloatingWA';
import { SiteAnalytics } from '@/components/public/shell/SiteAnalytics';
import { CookieConsent } from '@/components/public/shell/CookieConsent';
import { GoogleAnalytics } from '@/components/public/shell/GoogleAnalytics';
import { PedidoDrawer } from '@/components/public/pedido/PedidoDrawer';
import { SincronizarSacola } from '@/components/public/pedido/SincronizarSacola';
import { SincronizarFavoritos } from '@/components/public/favoritos/SincronizarFavoritos';
import { TemaNatal } from '@/components/public/natal/TemaNatal';
import { NeveNatal } from '@/components/public/natal/NeveNatal';
import { BoasFestas } from '@/components/public/natal/BoasFestas';

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PromoStrip />
      <Header />
      <main id="top">{children}</main>
      <BoasFestas />
      <Footer />
      <NeveNatal />
      <FloatingWA />
      <PedidoDrawer />
      <SincronizarSacola />
      <SincronizarFavoritos />
      <TemaNatal />
      <SiteAnalytics />
      <CookieConsent />
      <GoogleAnalytics />
    </>
  );
}
