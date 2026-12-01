import React from 'react';
import { useStore } from '../../store/StoreContext';

export const Footer: React.FC = () => {
  const { navigate } = useStore();

  return (
    <footer className="border-t border-[#141416]/10 bg-[#141416] text-[#FAF8F5]">
      <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center bg-[#9A7B4F] text-[#141416] font-editorial font-bold">
                A
              </span>
              <span className="text-base font-bold">آرمان استودیو</span>
            </div>
            <p className="text-xs leading-relaxed text-[#A1A1AA]">
              بوتیک تعاملی سه‌بعدی و فروشگاه تخصصی پوشاک مردانه معاصر؛ تلفیق خیاطی دقیق، خرید گروهی زنده و پرو مجازی روی مانکن.
            </p>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold tracking-wider text-[#C7A97E]">تجربه خرید</h3>
            <ul className="space-y-2 text-xs text-[#D4D4D8]">
              <li>
                <button type="button" onClick={() => navigate('store3d')} className="hover:text-white transition-colors">
                  ورود به بوتیک سه‌بعدی
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('shop')} className="hover:text-white transition-colors">
                  فروشگاه کلاسیک و کاتالوگ
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('mannequin')} className="hover:text-white transition-colors">
                  پرو مجازی روی مانکن سه‌بعدی
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('group')} className="hover:text-white transition-colors">
                  خرید گروهی با دوستان
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold tracking-wider text-[#C7A97E]">خدمات مشتریان</h3>
            <ul className="space-y-2 text-xs text-[#D4D4D8]">
              <li>
                <button type="button" onClick={() => navigate('track')} className="hover:text-white transition-colors">
                  پیگیری وضعیت سفارش
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('account')} className="hover:text-white transition-colors">
                  حساب کاربری و آدرس‌ها
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('about')} className="hover:text-white transition-colors">
                  درباره آرمان استودیو
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('contact')} className="hover:text-white transition-colors">
                  تماس و شعب بوتیک
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold tracking-wider text-[#C7A97E]">قوانین و شفافیت</h3>
            <ul className="space-y-2 text-xs text-[#D4D4D8]">
              <li>
                <button type="button" onClick={() => navigate('terms')} className="hover:text-white transition-colors">
                  قوانین و شرایط استفاده
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('privacy')} className="hover:text-white transition-colors">
                  حریم خصوصی و امنیت داده‌ها
                </button>
              </li>
            </ul>
            <p className="pt-2 text-[11px] text-[#71717A]">
              درگاه پرداخت و پیامک تایید در حالت شبیه‌سازی توسعه (Sandbox) فعال هستند.
            </p>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-6 text-[11px] text-[#A1A1AA] sm:flex-row">
          <span>© ۱۴۰۵ آرمان استودیو (ARMAN ATELIER) — تمامی حقوق محفوظ است.</span>
          <span className="font-latin">Menswear Atelier · 3D Interactive Flagship</span>
        </div>
      </div>
    </footer>
  );
};
