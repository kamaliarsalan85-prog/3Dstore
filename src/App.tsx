import React, { useState } from 'react';
import { StoreProvider, useStore } from './store/StoreContext';
import { TopNav } from './components/layout/TopNav';
import { Footer } from './components/layout/Footer';
import { ToastContainer } from './components/ToastContainer';
import { CartDrawer } from './components/cart/CartDrawer';
import { AuthModal } from './components/auth/AuthModal';
import { ChatAndGroupDrawer } from './components/social/ChatAndGroupDrawer';
import { AvatarSelectorModal } from './components/three/AvatarSelectorModal';
import { Store3DView } from './components/three/Store3DView';
import { MannequinViewer } from './components/three/MannequinViewer';
import { ClassicStoreView } from './components/shop/ClassicStoreView';
import { ProductDetailView } from './components/shop/ProductDetailView';
import { CheckoutView } from './components/checkout/CheckoutView';
import { OrderTrackView } from './components/checkout/OrderTrackView';
import { AccountView } from './components/account/AccountView';
import { GroupShoppingView } from './components/social/GroupShoppingView';
import { AdminDashboardView } from './components/admin/AdminDashboardView';
import { StaticPagesView } from './components/StaticPagesView';

const AppShell: React.FC = () => {
  const { route, hasEntered3D } = useStore();
  const [chatDrawerOpen, setChatDrawerOpen] = useState(false);

  const isImmersive3D = route === 'store3d';

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#141416]" dir="rtl">
      <TopNav onOpenChat={() => setChatDrawerOpen(true)} />

      <main className="flex-1">
        {route === 'store3d' && (
          <>
            {!hasEntered3D && <AvatarSelectorModal />}
            <Store3DView onOpenChat={() => setChatDrawerOpen(true)} />
          </>
        )}
        {route === 'shop' && <ClassicStoreView />}
        {route === 'product' && <ProductDetailView />}
        {route === 'mannequin' && <MannequinViewer />}
        {route === 'checkout' && <CheckoutView />}
        {route === 'track' && <OrderTrackView />}
        {route === 'account' && <AccountView />}
        {route === 'group' && <GroupShoppingView />}
        {route === 'admin' && <AdminDashboardView />}
        {(route === 'about' || route === 'contact' || route === 'terms' || route === 'privacy') && (
          <StaticPagesView page={route} />
        )}
      </main>

      {!isImmersive3D && <Footer />}

      <CartDrawer />
      <AuthModal />
      <ChatAndGroupDrawer open={chatDrawerOpen} onClose={() => setChatDrawerOpen(false)} />
      <ToastContainer />
    </div>
  );
};

export default function App() {
  return (
    <StoreProvider>
      <AppShell />
    </StoreProvider>
  );
}
