import React, { useMemo, useState } from 'react';
import { ArrowLeft, Check, Compass, Cpu, Sparkles, UserCheck } from 'lucide-react';
import { AVATAR_PROFILES, HERO_IMAGE_URL } from '../../data/seedCatalog';
import { useStore } from '../../store/StoreContext';
import { detectSoftwareWebGL } from '../../three/softwareGl';
import type { GraphicsQuality } from '../../types/domain';
import { getBrowserDeviceInfo } from '../../utils/deviceDetection';

export const AvatarSelectorModal: React.FC = () => {
  const { selectedAvatarId, selectAvatarAndEnter, graphicsQuality, setGraphicsQuality, navigate } =
    useStore();
  const [activeId, setActiveId] = useState<string>(selectedAvatarId || AVATAR_PROFILES[0].id);

  const capability = useMemo(() => {
    const gl = detectSoftwareWebGL();
    const dev = getBrowserDeviceInfo();
    const recommended: GraphicsQuality =
      !gl.supported || gl.isSoftwareGl ? 'low' : dev.category === 'mobile' ? 'medium' : 'high';
    return { gl, dev, recommended };
  }, []);

  const selectedAvatar = AVATAR_PROFILES.find((a) => a.id === activeId) || AVATAR_PROFILES[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#141416] p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="انتخاب آواتار و ورود به بوتیک سه‌بعدی"
    >
      <div className="w-full max-w-5xl border border-white/15 bg-[#FAF8F5] text-[#141416] shadow-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Right Editorial Column */}
        <div className="lg:col-span-5 relative bg-[#141416] text-[#FAF8F5] flex flex-col justify-between p-6 sm:p-8 min-h-[260px]">
          <img
            src={HERO_IMAGE_URL}
            alt="نمای بوتیک آرمان استودیو"
            className="absolute inset-0 h-full w-full object-cover opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#141416]/75 via-[#141416]/65 to-[#141416]/90" />
          <div className="relative z-10 space-y-2">
            <span className="font-latin text-[11px] uppercase tracking-[0.25em] text-[#C7A97E]">
              ARMAN ATELIER · NEO-TOKYO FLAGSHIP
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold leading-tight">
              ورود به بوتیک تعاملی سه‌بعدی
            </h1>
            <p className="text-xs sm:text-sm leading-relaxed text-[#E4E4E7]">
              آواتار خود را انتخاب کنید، در سالن دوطبقه قدم بزنید، لباس‌ها را تن کاراکتر کنید و تصویر زنده خود را در آینه‌های قدی اتاق پرو ببینید.
            </p>
          </div>

          <div className="relative z-10 mt-6 border-t border-white/15 pt-4 space-y-2 text-xs text-[#D4D4D8]">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#C7A97E] shrink-0" />
              <span>آینه‌های قدی زنده با بازتاب واقعی کاراکتر و لباس (اول‌شخص و سوم‌شخص)</span>
            </div>
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[#C7A97E] shrink-0" />
              <span>حرکت نرم انسانی، پلکان، پله‌برقی هوشمند و پرو سریع در اتاق پرو</span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-[#E5C89B]">
              <Cpu className="w-4 h-4 text-[#C7A97E] shrink-0" />
              <span>
                وضعیت دستگاه: {capability.dev.labelFa} ·{' '}
                {capability.gl.supported
                  ? capability.gl.isSoftwareGl
                    ? 'WebGL نرم‌افزاری (کیفیت بهینه)'
                    : 'شتاب‌دهنده سخت‌افزاری WebGL آماده'
                  : 'بدون WebGL (پیشنهاد فروشگاه کلاسیک)'}
              </span>
            </div>
          </div>
        </div>

        {/* Left Selection Column */}
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base sm:text-lg font-bold">انتخاب آواتار شخصیت (۶ پروفایل)</h2>
              <span className="text-xs text-[#52525B]">۳ آواتار آقا · ۳ آواتار خانم</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {AVATAR_PROFILES.map((avatar) => {
                const isSelected = avatar.id === activeId;
                return (
                  <button
                    key={avatar.id}
                    type="button"
                    onClick={() => setActiveId(avatar.id)}
                    aria-pressed={isSelected}
                    className={`relative flex flex-col items-start border p-3.5 text-right transition-all ${
                      isSelected
                        ? 'border-[#9A7B4F] bg-white ring-2 ring-[#9A7B4F]/40'
                        : 'border-[#141416]/12 bg-white/70 hover:border-[#141416]/40'
                    }`}
                  >
                    {isSelected && (
                      <span className="absolute left-2.5 top-2.5 flex h-5 w-5 items-center justify-center bg-[#9A7B4F] text-white">
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    )}

                    {/* Clean Stylized Silhouette Preview */}
                    <div className="mb-3 flex h-16 w-full items-center justify-center bg-[#F3EFEA] border border-[#141416]/5">
                      <svg viewBox="0 0 64 64" className="h-14 w-14" aria-hidden="true">
                        <circle cx="32" cy="17" r="7.5" fill={avatar.skinHex} />
                        <path d="M24.5 16c0-5 3.5-8.5 7.5-8.5s7.5 3.5 7.5 8.5c-2-2.5-5-3.2-7.5-3.2s-5.5.7-7.5 3.2z" fill={avatar.hairHex} />
                        {avatar.gender === 'female' && (
                          <rect x="24" y="16" width="16" height="9" rx="3" fill={avatar.hairHex} opacity="0.85" />
                        )}
                        <path
                          d={avatar.gender === 'male' ? 'M18 32c0-4 6-6 14-6s14 2 14 6l-2 16H20l-2-16z' : 'M20 32c0-4 5-6 12-6s12 2 12 6l-2 16H22l-2-16z'}
                          fill={avatar.jacketHex}
                        />
                        <polygon points="32,27 29,36 35,36" fill={avatar.accentHex} />
                        <rect x="23" y="48" width="7" height="12" fill={avatar.trouserHex} />
                        <rect x="34" y="48" width="7" height="12" fill={avatar.trouserHex} />
                      </svg>
                    </div>

                    <div className="w-full space-y-0.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-sm font-bold text-[#141416]">{avatar.nameFa}</span>
                        <span className="text-[11px] text-[#71717A]">
                          {avatar.gender === 'male' ? 'آقا' : 'خانم'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#52525B]">{avatar.roleTagFa}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Quality & Reflection Readiness Selector */}
            <div className="border border-[#141416]/12 bg-[#EFEAE2]/70 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#141416]">
                کیفیت گرافیک و وضوح آینه‌ها:
              </span>
              <div className="flex items-center gap-1.5">
                {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => {
                  const labels: Record<GraphicsQuality, string> = {
                    low: 'پایه (سریع)',
                    medium: 'متعادل',
                    high: 'بالا (آینه HD)',
                  };
                  return (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setGraphicsQuality(q)}
                      className={`px-2.5 py-1 text-[11px] font-semibold border transition-colors ${
                        graphicsQuality === q
                          ? 'border-[#141416] bg-[#141416] text-white'
                          : 'border-[#141416]/15 bg-white text-[#141416]'
                      }`}
                    >
                      {labels[q]}
                      {capability.recommended === q ? ' ★' : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="border-t border-[#141416]/10 pt-5 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => selectAvatarAndEnter(selectedAvatar.id)}
              className="flex-1 flex items-center justify-center gap-2 bg-[#141416] px-6 py-3.5 text-sm font-bold text-[#FAF8F5] hover:bg-[#9A7B4F] transition-colors"
            >
              <span>ورود به بوتیک سه‌بعدی با «{selectedAvatar.nameFa}»</span>
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate('shop')}
              className="flex items-center justify-center gap-2 border border-[#141416]/25 bg-white px-5 py-3.5 text-xs sm:text-sm font-semibold text-[#141416] hover:border-[#141416] transition-colors"
            >
              <Compass className="w-4 h-4 text-[#9A7B4F]" />
              <span>فروشگاه کلاسیک ۲بعدی</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
