import React from 'react';
import {
  Box,
  Compass,
  Menu,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  User,
  Users,
  X,
} from 'lucide-react';
import { useStore, type AppRoute } from '../../store/StoreContext';
import { toPersianDigits } from '../../utils/persian';

interface TopNavProps {
  onOpenChat?: () => void;
}

export const TopNav: React.FC<TopNavProps> = ({ onOpenChat }) => {
  const {
    route,
    navigate,
    cart,
    setCartDrawerOpen,
    firebaseUser,
    mobileSessionPhone,
    setAuthModalOpen,
    onlineCount,
    activeGroupSession,
    isAdminUser,
  } = useStore();

  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  const totalItems = cart.reduce((acc, item) => acc + item.quantity, 0);

  const navItems: Array<{ id: AppRoute; label: string; icon: React.ReactNode }> = [
    { id: 'store3d', label: 'بوتیک سه‌بعدی', icon: <Box className="w-4 h-4" /> },
    { id: 'shop', label: 'فروشگاه کلاسیک', icon: <Compass className="w-4 h-4" /> },
    { id: 'mannequin', label: 'مانکن سه‌بعدی', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'group', label: 'خرید گروهی', icon: <Users className="w-4 h-4" /> },
    { id: 'track', label: 'پیگیری سفارش', icon: <Search className="w-4 h-4" /> },
  ];

  const handleNav = (target: AppRoute) => {
    navigate(target);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#141416]/10 bg-[#FAF8F5] text-[#141416]">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Right Zone (RTL Start): Brand Identity */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => handleNav('store3d')}
            className="flex items-center gap-2.5 text-right focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9A7B4F]"
            aria-label="صفحه اصلی آرمان استودیو"
          >
            <span className="flex h-9 w-9 items-center justify-center bg-[#141416] text-[#FAF8F5] font-editorial text-lg font-semibold">
              A
            </span>
            <span className="flex flex-col leading-tight">
              <span className="text-base font-bold tracking-tight text-[#141416]">
                آرمان استودیو
              </span>
              <span className="font-latin text-[10px] uppercase tracking-[0.22em] text-[#9A7B4F]">
                ARMAN ATELIER
              </span>
            </span>
          </button>
        </div>

        {/* Center Zone: Primary Navigation */}
        <nav aria-label="منوی اصلی" className="hidden lg:flex items-center gap-1">
          {navItems.map((item) => {
            const active = route === item.id || (route === 'product' && item.id === 'shop');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium transition-colors border-b-2 ${
                  active
                    ? 'border-[#9A7B4F] text-[#141416]'
                    : 'border-transparent text-[#52525B] hover:text-[#141416]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Left Zone (RTL End): Actions */}
        <div className="flex items-center gap-2">
          {onOpenChat && (
            <button
              type="button"
              onClick={onOpenChat}
              className="hidden sm:flex items-center gap-1.5 border border-[#141416]/15 bg-white px-3 py-1.5 text-xs font-medium text-[#141416] hover:border-[#9A7B4F] transition-colors"
              aria-label="باز کردن گفتگوی آنلاین و خرید گروهی"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-600" />
              <span className="tabular-nums">{toPersianDigits(onlineCount)} آنلاین</span>
              {activeGroupSession && (
                <span className="text-[#9A7B4F]">· گروه فعال</span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => handleNav('admin')}
            className={`hidden md:flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border transition-colors ${
              route === 'admin'
                ? 'bg-[#141416] text-[#FAF8F5] border-[#141416]'
                : 'bg-white text-[#141416] border-[#141416]/15 hover:border-[#9A7B4F]'
            }`}
            aria-label="پنل مدیریت"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#9A7B4F]" />
            <span>{isAdminUser ? 'پنل مدیریت' : 'مدیریت'}</span>
          </button>

          <button
            type="button"
            onClick={() => (firebaseUser || mobileSessionPhone ? handleNav('account') : setAuthModalOpen(true))}
            className="flex items-center gap-1.5 border border-[#141416]/15 bg-white px-3 py-1.5 text-xs sm:text-sm font-medium text-[#141416] hover:border-[#9A7B4F] transition-colors"
            aria-label={firebaseUser || mobileSessionPhone ? 'حساب کاربری' : 'ورود یا ثبت‌نام'}
          >
            <User className="w-4 h-4" />
            <span className="hidden sm:inline">
              {firebaseUser ? firebaseUser.displayName || 'حساب من' : mobileSessionPhone ? 'حساب من' : 'ورود / عضویت'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setCartDrawerOpen(true)}
            className="relative flex items-center gap-1.5 bg-[#141416] px-3.5 py-1.5 text-xs sm:text-sm font-medium text-[#FAF8F5] hover:bg-[#27272B] transition-colors"
            aria-label={`سبد خرید (${toPersianDigits(totalItems)} کالا)`}
          >
            <ShoppingBag className="w-4 h-4 text-[#C7A97E]" />
            <span className="hidden sm:inline">سبد خرید</span>
            <span
              data-testid="cart-badge-count"
              className="tabular-nums font-semibold text-[#C7A97E]"
            >
              ({toPersianDigits(totalItems)})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="flex lg:hidden items-center justify-center border border-[#141416]/15 bg-white p-2 text-[#141416]"
            aria-label="باز کردن منوی موبایل"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-[#141416]/10 bg-[#FAF8F5] px-4 py-3 space-y-1">
          {navItems.map((item) => {
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`flex w-full items-center gap-2.5 px-3 py-2.5 text-sm font-medium ${
                  active ? 'bg-[#141416] text-[#FAF8F5]' : 'text-[#141416] hover:bg-[#141416]/5'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => handleNav('admin')}
            className="flex w-full items-center gap-2.5 px-3 py-2.5 text-sm font-medium text-[#141416] hover:bg-[#141416]/5"
          >
            <ShieldCheck className="w-4 h-4 text-[#9A7B4F]" />
            <span>پنل مدیریت و ویرایشگر سه‌بعدی</span>
          </button>
        </div>
      )}
    </header>
  );
};
