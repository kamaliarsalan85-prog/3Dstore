import React, { useEffect, useState } from 'react';
import { Copy, Plus, ShoppingBag, ThumbsUp, UserPlus, Users } from 'lucide-react';
import { useStore } from '../../store/StoreContext';
import type { GroupShoppingSession } from '../../types/domain';
import { calculateDiscountedUnitPrice } from '../../utils/commerce';
import { formatToman, toPersianDigits } from '../../utils/persian';
import { ProductGarmentImage } from '../common/ProductGarmentImage';

export const GroupShoppingView: React.FC = () => {
  const {
    products,
    firebaseUser,
    userProfile,
    activeGroupSession,
    setActiveGroupSession,
    addToCart,
    setCartDrawerOpen,
    navigate,
    pushToast,
  } = useStore();

  const [sessions, setSessions] = useState<GroupShoppingSession[]>([]);
  const [title, setTitle] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [selectedProdId, setSelectedProdId] = useState(products[0]?.id || '');

  const currentUid = firebaseUser?.uid || 'guest-group-user';
  const currentName = userProfile?.fullName || firebaseUser?.displayName || 'کاربر آتلیه';

  const loadSessions = async () => {
    try {
      const res = await fetch('/api/v1/group-shopping');
      if (res.ok) setSessions(await res.json());
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    void loadSessions();
  }, []);

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const res = await fetch('/api/v1/group-shopping', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: title.trim(), ownerId: currentUid, ownerName: currentName }),
    });
    if (res.ok) {
      const created: GroupShoppingSession = await res.json();
      setActiveGroupSession(created);
      setTitle('');
      await loadSessions();
      pushToast('جلسه خرید گروهی ایجاد شد', `کد دعوت: ${created.inviteCode}`, 'success');
    }
  };

  const handleJoinSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    const res = await fetch(`/api/v1/group-shopping/join/${encodeURIComponent(joinCode.trim())}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid: currentUid, name: currentName }),
    });
    const data = await res.json();
    if (res.ok) {
      setActiveGroupSession(data);
      setJoinCode('');
      await loadSessions();
      pushToast('به گروه پیوستید', data.title, 'success');
    } else {
      pushToast('خطا', data.error || 'کد دعوت معتبر نیست.', 'warning');
    }
  };

  const handleAddProductToGroup = async () => {
    if (!activeGroupSession || !selectedProdId) return;
    const prod = products.find((p) => p.id === selectedProdId);
    if (!prod) return;
    const res = await fetch(`/api/v1/group-shopping/${activeGroupSession.id}/products`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productId: prod.id,
        uid: currentUid,
        name: currentName,
        size: prod.sizes[0] || 'L',
        colorId: prod.colors[0]?.id || 'default',
      }),
    });
    if (res.ok) {
      const updated = await res.json();
      setActiveGroupSession(updated);
      pushToast('به سبد گروه اضافه شد', prod.nameFa, 'success');
    }
  };

  const handleVote = async (selectionId: string) => {
    if (!activeGroupSession) return;
    const res = await fetch(`/api/v1/group-shopping/${activeGroupSession.id}/votes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ selectionId, uid: currentUid }),
    });
    if (res.ok) {
      setActiveGroupSession(await res.json());
    }
  };

  const productsById = Object.fromEntries(products.map((p) => [p.id, p]));

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <div className="border-b border-[#141416]/10 pb-4">
        <span className="font-latin text-[11px] uppercase tracking-[0.22em] text-[#9A7B4F]">
          COLLABORATIVE GROUP SHOPPING
        </span>
        <h1 className="text-2xl font-bold mt-1">خرید گروهی و هم‌فکری زنده با دوستان</h1>
        <p className="text-xs text-[#52525B] mt-1">
          دوستان خود را با کد دعوت به سالن بوتیک دعوت کنید، لباس‌ها را رای‌گیری کنید و از ۱۰٪ تخفیف خودکار خرید گروهی بهره‌مند شوید.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Create or Join */}
        <div className="lg:col-span-5 space-y-5">
          <form onSubmit={handleCreateSession} className="border border-[#141416]/10 bg-white p-5 space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#9A7B4F]" />
              <span>ساخت جلسه خرید گروهی جدید</span>
            </h2>
            <input
              type="text"
              required
              aria-label="عنوان جلسه خرید گروهی"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: انتخاب ست کت و شلوار مراسم"
              className="w-full border border-[#141416]/20 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="w-full bg-[#141416] py-2.5 text-xs font-bold text-white hover:bg-[#9A7B4F]"
            >
              ایجاد جلسه و دریافت لینک دعوت
            </button>
          </form>

          <form onSubmit={handleJoinSession} className="border border-[#141416]/10 bg-white p-5 space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#9A7B4F]" />
              <span>پیوستن با کد دعوت</span>
            </h2>
            <div className="flex gap-2">
              <input
                type="text"
                dir="ltr"
                required
                aria-label="کد دعوت گروه"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                placeholder="GRP-XXXXX"
                className="flex-1 border border-[#141416]/20 px-3 py-2 text-xs font-mono uppercase text-left"
              />
              <button
                type="submit"
                className="border border-[#141416] px-4 py-2 text-xs font-bold hover:bg-[#141416] hover:text-white"
              >
                ورود به گروه
              </button>
            </div>
          </form>

          {sessions.length > 0 && (
            <div className="border border-[#141416]/10 bg-white p-5 space-y-2.5">
              <h3 className="text-xs font-bold text-[#52525B]">جلسات فعال اخیر</h3>
              {sessions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveGroupSession(s)}
                  className={`flex w-full items-center justify-between border p-2.5 text-xs ${
                    activeGroupSession?.id === s.id ? 'border-[#9A7B4F] bg-[#FAF8F5]' : 'border-[#141416]/10'
                  }`}
                >
                  <span className="font-bold">{s.title}</span>
                  <span className="font-mono text-[#9A7B4F]" dir="ltr">{s.inviteCode}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Active Session Workspace */}
        <div className="lg:col-span-7 border border-[#141416]/10 bg-white p-6 space-y-5">
          {!activeGroupSession ? (
            <div className="py-12 text-center space-y-2 text-[#52525B]">
              <Users className="w-10 h-10 mx-auto text-[#9A7B4F]/50" />
              <p className="text-sm font-semibold text-[#141416]">هنوز جلسه فعالی انتخاب نکرده‌اید</p>
              <p className="text-xs">یک جلسه جدید بسازید یا با کد دعوت دوستتان وارد شوید.</p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#141416]/10 pb-4">
                <div>
                  <h2 className="text-lg font-bold">{activeGroupSession.title}</h2>
                  <p className="text-xs text-[#52525B]">
                    اعضا: {Object.values(activeGroupSession.memberNames).join('، ')} · تخفیف گروهی:{' '}
                    {toPersianDigits(activeGroupSession.groupDiscountPercent)}٪
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(activeGroupSession.inviteCode);
                    pushToast('کپی شد', `کد دعوت ${activeGroupSession.inviteCode} کپی شد.`, 'info');
                  }}
                  className="flex items-center gap-1.5 border border-[#9A7B4F] bg-[#FAF8F5] px-3 py-1.5 text-xs font-mono font-bold"
                  dir="ltr"
                >
                  <Copy className="w-3.5 h-3.5 text-[#9A7B4F]" />
                  <span>{activeGroupSession.inviteCode}</span>
                </button>
              </div>

              {/* Add Item to Group Selection */}
              <div className="flex gap-2">
                <select
                  aria-label="انتخاب محصول برای پیشنهاد در گروه"
                  value={selectedProdId}
                  onChange={(e) => setSelectedProdId(e.target.value)}
                  className="flex-1 border border-[#141416]/20 bg-[#FAF8F5] px-3 py-2 text-xs"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nameFa} — {formatToman(calculateDiscountedUnitPrice(p.priceToman, p.discountPercent))}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddProductToGroup}
                  className="bg-[#141416] px-4 py-2 text-xs font-bold text-white hover:bg-[#9A7B4F]"
                >
                  افزودن به سبد گروه
                </button>
              </div>

              {/* Group Selections & Voting */}
              <div className="space-y-2.5">
                {activeGroupSession.selections.length === 0 ? (
                  <p className="text-xs text-[#71717A] py-4 text-center">
                    اولین لباس را برای رای‌گیری و بررسی گروهی اضافه کنید.
                  </p>
                ) : (
                  activeGroupSession.selections.map((sel) => {
                    const p = productsById[sel.productId];
                    if (!p) return null;
                    const voted = sel.votes.includes(currentUid);

                    return (
                      <div key={sel.id} className="flex items-center justify-between gap-3 border border-[#141416]/10 p-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <ProductGarmentImage
                            product={p}
                            colorHex={p.colors.find((c) => c.id === sel.selectedColorId)?.hex || p.garment3d.baseColorHex}
                            alt={p.nameFa}
                            className="h-14 w-14 object-contain bg-[#EFEAE2]"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate">{p.nameFa}</p>
                            <p className="text-[11px] text-[#52525B]">
                              پیشنهاد: {sel.addedByName} · سایز {sel.selectedSize}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleVote(sel.id)}
                            className={`flex items-center gap-1 border px-2.5 py-1.5 text-xs font-semibold ${
                              voted ? 'border-[#9A7B4F] bg-[#FAF8F5] text-[#9A7B4F]' : 'border-[#141416]/15'
                            }`}
                          >
                            <ThumbsUp className="w-3.5 h-3.5" />
                            <span className="tabular-nums">{toPersianDigits(sel.votes.length)}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              addToCart(p, sel.selectedSize, sel.selectedColorId, 1);
                              setCartDrawerOpen(true);
                            }}
                            className="bg-[#141416] p-2 text-white hover:bg-[#9A7B4F]"
                            aria-label={`افزودن ${p.nameFa} به سبد من`}
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="flex flex-wrap gap-3 border-t border-[#141416]/10 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    activeGroupSession.selections.forEach((sel) => {
                      const p = productsById[sel.productId];
                      if (p) addToCart(p, sel.selectedSize, sel.selectedColorId, 1);
                    });
                    navigate('checkout');
                  }}
                  disabled={activeGroupSession.selections.length === 0}
                  className="flex-1 bg-[#9A7B4F] py-3 text-xs font-bold text-white hover:bg-[#7E633D] disabled:opacity-40"
                >
                  انتقال سبد گروه به تسویه حساب یکپارچه
                </button>
                <button
                  type="button"
                  onClick={() => navigate('store3d')}
                  className="border border-[#141416]/20 px-4 py-3 text-xs font-semibold"
                >
                  بازگشت به بوتیک سه‌بعدی
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
