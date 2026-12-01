import React, { useState } from 'react';
import { EyeOff, Heart, LogOut, MapPin, Package, User } from 'lucide-react';
import { AVATAR_PROFILES } from '../../data/seedCatalog';
import { useStore } from '../../store/StoreContext';
import { formatToman, toJalaliDate, toPersianDigits } from '../../utils/persian';
import { ProductGarmentImage } from '../common/ProductGarmentImage';

export const AccountView: React.FC = () => {
  const {
    firebaseUser,
    userProfile,
    mobileSessionPhone,
    setAuthModalOpen,
    logout,
    selectedAvatarId,
    selectAvatarAndEnter,
    cameraMode,
    setCameraMode,
    updatePreferences,
    orders,
    favorites,
    products,
    navigate,
    pushToast,
  } = useStore();

  const [fullName, setFullName] = useState(userProfile?.fullName || '');
  const [hideOnline, setHideOnline] = useState(userProfile?.hideOnlineStatus ?? false);
  const [city, setCity] = useState(userProfile?.addresses[0]?.city || 'تهران');
  const [addressLine, setAddressLine] = useState(userProfile?.addresses[0]?.addressLine || '');
  const [postalCode, setPostalCode] = useState(userProfile?.addresses[0]?.postalCode || '');

  const favProducts = products.filter((p) => favorites.includes(p.id));

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updatePreferences({
      fullName: fullName.trim() || 'مشتری آرمان',
      hideOnlineStatus: hideOnline,
      addresses: addressLine
        ? [
            {
              id: 'addr-1',
              label: 'نشانی اصلی',
              recipientName: fullName.trim() || 'مشتری آرمان',
              phone: mobileSessionPhone || userProfile?.phone || '',
              city,
              addressLine,
              postalCode,
              isDefault: true,
            },
          ]
        : userProfile?.addresses || [],
    });
    pushToast('ذخیره شد', 'تنظیمات حساب کاربری و آواتار شما به‌روزرسانی شد.', 'success');
  };

  if (!firebaseUser && !mobileSessionPhone) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-4">
        <User className="w-12 h-12 mx-auto text-[#9A7B4F]" />
        <h1 className="text-xl font-bold">ورود به حساب کاربری</h1>
        <p className="text-xs text-[#52525B]">
          برای مدیریت آواتار منتخب، آدرس‌های ارسال، لیست علاقه‌مندی‌ها و تاریخچه سفارش‌ها وارد حساب خود شوید.
        </p>
        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          className="bg-[#141416] px-6 py-3 text-sm font-bold text-white hover:bg-[#9A7B4F]"
        >
          ورود با گوگل یا شماره موبایل
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#141416]/10 pb-4">
        <div>
          <h1 className="text-2xl font-bold">حساب کاربری و تنظیمات بوتیک</h1>
          <p className="text-xs text-[#52525B] mt-1">
            {firebaseUser?.email || toPersianDigits(mobileSessionPhone || '')}
          </p>
        </div>
        <button
          type="button"
          onClick={logout}
          className="flex items-center gap-1.5 border border-[#141416]/20 px-4 py-2 text-xs font-semibold hover:bg-red-50 hover:text-red-700"
        >
          <LogOut className="w-4 h-4" />
          <span>خروج از حساب</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Profile & 3D Preferences */}
        <form onSubmit={handleSaveProfile} className="lg:col-span-6 border border-[#141416]/10 bg-white p-6 space-y-5">
          <h2 className="text-base font-bold">پروفایل و حریم خصوصی در بوتیک سه‌بعدی</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="acc-name" className="block text-xs font-medium mb-1">نام نمایشی در بوتیک</label>
              <input
                id="acc-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full border border-[#141416]/20 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="acc-cam" className="block text-xs font-medium mb-1">دوربین پیش‌فرض</label>
              <select
                id="acc-cam"
                value={cameraMode}
                onChange={(e) => setCameraMode(e.target.value as 'first_person' | 'third_person')}
                className="w-full border border-[#141416]/20 px-3 py-2 text-sm"
              >
                <option value="first_person">اول‌شخص (First Person)</option>
                <option value="third_person">سوم‌شخص (Third Person)</option>
              </select>
            </div>
          </div>

          {/* Avatar Switcher */}
          <div className="space-y-2">
            <span className="text-xs font-bold block">آواتار ذخیره شده شما</span>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {AVATAR_PROFILES.map((av) => (
                <button
                  key={av.id}
                  type="button"
                  onClick={() => selectAvatarAndEnter(av.id)}
                  className={`border p-2 text-center text-xs ${
                    selectedAvatarId === av.id ? 'border-[#9A7B4F] bg-[#FAF8F5] font-bold' : 'border-[#141416]/12'
                  }`}
                >
                  <div className="mx-auto mb-1 h-4 w-4 rounded-full" style={{ backgroundColor: av.jacketHex }} />
                  {av.nameFa}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={hideOnline}
              onChange={(e) => setHideOnline(e.target.checked)}
            />
            <EyeOff className="w-4 h-4 text-[#71717A]" />
            <span>عدم نمایش وضعیت آنلاین بودن من برای سایر کاربران در بوتیک</span>
          </label>

          {/* Default Shipping Address */}
          <div className="border-t border-[#141416]/10 pt-4 space-y-3">
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#9A7B4F]" />
              <span>نشانی پیش‌فرض ارسال</span>
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="شهر"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="border border-[#141416]/20 px-3 py-2 text-xs"
              />
              <input
                type="text"
                dir="ltr"
                placeholder="کد پستی"
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
                className="border border-[#141416]/20 px-3 py-2 text-xs text-left"
              />
            </div>
            <input
              type="text"
              placeholder="آدرس کامل پستی..."
              value={addressLine}
              onChange={(e) => setAddressLine(e.target.value)}
              className="w-full border border-[#141416]/20 px-3 py-2 text-xs"
            />
          </div>

          <button
            type="submit"
            className="w-full bg-[#141416] py-3 text-sm font-bold text-white hover:bg-[#9A7B4F]"
          >
            ذخیره تنظیمات حساب
          </button>
        </form>

        {/* Orders & Favorites */}
        <div className="lg:col-span-6 space-y-6">
          <div className="border border-[#141416]/10 bg-white p-6 space-y-3">
            <h2 className="text-base font-bold flex items-center gap-2">
              <Package className="w-4 h-4 text-[#9A7B4F]" />
              <span>تاریخچه سفارش‌ها ({toPersianDigits(orders.length)})</span>
            </h2>
            {orders.length === 0 ? (
              <p className="text-xs text-[#52525B]">هنوز سفارشی ثبت نکرده‌اید.</p>
            ) : (
              <div className="space-y-2">
                {orders.map((ord) => (
                  <div key={ord.id} className="flex items-center justify-between border border-[#141416]/10 p-3 text-xs">
                    <div>
                      <strong className="font-mono" dir="ltr">{ord.trackingCode}</strong>
                      <p className="text-[#71717A]">{toJalaliDate(ord.createdAt)}</p>
                    </div>
                    <span className="tabular-nums font-bold">{formatToman(ord.totalToman)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border border-[#141416]/10 bg-white p-6 space-y-3">
            <h2 className="text-base font-bold flex items-center gap-2">
              <Heart className="w-4 h-4 text-[#9A7B4F]" />
              <span>علاقه‌مندی‌های من ({toPersianDigits(favProducts.length)})</span>
            </h2>
            {favProducts.length === 0 ? (
              <p className="text-xs text-[#52525B]">محصولی به لیست علاقه‌مندی‌ها اضافه نشده است.</p>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {favProducts.map((fp) => (
                  <button
                    key={fp.id}
                    type="button"
                    onClick={() => navigate('product', { productSlug: fp.slug })}
                    className="flex items-center gap-2.5 border border-[#141416]/10 p-2 text-right hover:border-[#9A7B4F]"
                  >
                    <ProductGarmentImage
                      product={fp}
                      colorHex={fp.garment3d.baseColorHex}
                      alt={fp.nameFa}
                      className="h-12 w-12 object-contain bg-[#EFEAE2]"
                    />
                    <span className="text-xs font-semibold truncate">{fp.nameFa}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
