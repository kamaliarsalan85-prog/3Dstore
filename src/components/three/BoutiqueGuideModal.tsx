import React, { useEffect, useState } from 'react';
import {
  Camera,
  Check,
  Eye,
  Hand,
  Keyboard,
  MapPin,
  Monitor,
  Mouse,
  Shirt,
  Smartphone,
  Sparkles,
  Tablet,
  X,
} from 'lucide-react';
import { getBrowserDeviceInfo, type DeviceInfo } from '../../utils/deviceDetection';

interface BoutiqueGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export const BoutiqueGuideModal: React.FC<BoutiqueGuideModalProps> = ({ open, onClose }) => {
  const [deviceInfo, setDeviceInfo] = useState<DeviceInfo>(() => getBrowserDeviceInfo());
  const [activeTab, setActiveTab] = useState<'desktop' | 'touch'>(() =>
    getBrowserDeviceInfo().isTouchPrimary ? 'touch' : 'desktop',
  );

  useEffect(() => {
    if (!open) return;
    const current = getBrowserDeviceInfo();
    setDeviceInfo(current);
    setActiveTab(current.isTouchPrimary ? 'touch' : 'desktop');
  }, [open]);

  if (!open) return null;

  const DeviceIcon =
    deviceInfo.category === 'mobile'
      ? Smartphone
      : deviceInfo.category === 'tablet'
        ? Tablet
        : Monitor;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141416]/75 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="راهنمای حرکت و مشاهده لباس‌ها در بوتیک سه‌بعدی"
      data-testid="boutique-guide-modal"
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col border border-[#9A7B4F]/40 bg-[#FAF8F5] text-[#141416] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="shrink-0 flex items-start justify-between gap-4 border-b border-[#141416]/10 bg-[#141416] px-5 py-4 text-[#FAF8F5]">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 bg-[#9A7B4F]/20 border border-[#9A7B4F]/50 px-2.5 py-0.5 text-[11px] font-medium text-[#E5C89B]">
              <DeviceIcon className="w-3.5 h-3.5" />
              <span>دستگاه شما: {deviceInfo.labelFa}</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold">
              خوش آمدید! راهنمای گشت‌وگذار و دیدن لباس‌ها
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#A1A1AA] hover:text-white"
            aria-label="بستن راهنما"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 sm:space-y-5">
          {/* Device Mode Tabs */}
          <div className="grid grid-cols-2 gap-2 bg-[#EFEAE2] p-1 border border-[#141416]/10" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'desktop'}
              onClick={() => setActiveTab('desktop')}
              className={`flex items-center justify-center gap-2 py-2 text-xs sm:text-sm font-semibold transition-colors ${
                activeTab === 'desktop'
                  ? 'bg-[#141416] text-[#FAF8F5] shadow-sm'
                  : 'text-[#52525B] hover:text-[#141416]'
              }`}
            >
              <Monitor className="w-4 h-4" />
              <span>کامپیوتر (ماوس و کیبورد)</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'touch'}
              onClick={() => setActiveTab('touch')}
              className={`flex items-center justify-center gap-2 py-2 text-xs sm:text-sm font-semibold transition-colors ${
                activeTab === 'touch'
                  ? 'bg-[#141416] text-[#FAF8F5] shadow-sm'
                  : 'text-[#52525B] hover:text-[#141416]'
              }`}
            >
              <Smartphone className="w-4 h-4" />
              <span>موبایل و تبلت (لمسی)</span>
            </button>
          </div>

          {/* Section 1: Movement & Camera Controls */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-[#141416] flex items-center gap-2">
              <Camera className="w-4 h-4 text-[#9A7B4F]" />
              <span>۱. نحوه حرکت و چرخش دوربین</span>
            </h3>

            {activeTab === 'desktop' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="border border-[#141416]/12 bg-white p-3.5 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#9A7B4F]">
                    <Mouse className="w-4 h-4" />
                    <span>چرخش دوربین با حرکت ماوس</span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#3F3F46]">
                    به‌سادگی با <strong>جابه جا کردن یا کشیدن ماوس</strong> روی فضای بوتیک، زاویه دوربین به اطراف می‌چرخد. همچنین با کلیدهای <kbd className="border bg-[#F4F1EC] px-1.5 py-0.5 font-latin text-[11px]">Q / E</kbd> می‌توانید به چپ و جهت عقربه‌های ساعت بچرخید.
                  </p>
                </div>

                <div className="border border-[#141416]/12 bg-white p-3.5 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#9A7B4F]">
                    <Keyboard className="w-4 h-4" />
                    <span>راه‌رفتن و دویدن با کیبورد</span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#3F3F46]">
                    با کلیدهای <kbd className="border bg-[#F4F1EC] px-1.5 py-0.5 font-latin text-[11px]">W A S D</kbd> یا جهت‌نماها قدم بزنید، <kbd className="border bg-[#F4F1EC] px-1.5 py-0.5 font-latin text-[11px]">Shift</kbd> را برای دویدن نگه دارید، با <kbd className="border bg-[#F4F1EC] px-1.5 py-0.5 font-latin text-[11px]">Q</kbd>/<kbd className="border bg-[#F4F1EC] px-1.5 py-0.5 font-latin text-[11px]">E</kbd> بچرخید، با <kbd className="border bg-[#F4F1EC] px-1.5 py-0.5 font-latin text-[11px]">C</kbd> نما را عوض کنید و با <kbd className="border bg-[#F4F1EC] px-1.5 py-0.5 font-latin text-[11px]">H</kbd> دست تکان دهید.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="border border-[#141416]/12 bg-white p-3.5 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#9A7B4F]">
                    <Hand className="w-4 h-4" />
                    <span>چرخش دوربین با کشیدن انگشت</span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#3F3F46]">
                    انگشت خود را روی صفحه بکشید تا زاویه دید شما به‌نرمی به چپ، راست، بالا و پایین بچرخد و تمام بخش‌های بوتیک را ببینید.
                  </p>
                </div>

                <div className="border border-[#141416]/12 bg-white p-3.5 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#9A7B4F]">
                    <MapPin className="w-4 h-4" />
                    <span>جواستیک حرکت لمسی و نقشه</span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#3F3F46]">
                    از جواستیک دایره‌ای پایین سمت راست برای حرکت نرم استفاده کنید، یا از دکمه <strong>«نقشه»</strong> مستقیم به اتاق پرو و طبقات بروید.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Section 2: How to view and try clothes */}
          <div className="space-y-3 border-t border-[#141416]/10 pt-4">
            <h3 className="text-sm font-bold text-[#141416] flex items-center gap-2">
              <Shirt className="w-4 h-4 text-[#9A7B4F]" />
              <span>۲. چگونه لباس‌ها را پرو کنیم و در آینه ببینیم؟</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="border border-[#141416]/12 bg-white p-3.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#141416]">
                  <Eye className="w-4 h-4 text-[#9A7B4F]" />
                  <span>نزدیک‌شدن به رگال‌ها و آینه</span>
                </div>
                <p className="text-xs leading-relaxed text-[#52525B]">
                  {activeTab === 'desktop'
                    ? 'به هر مانکن، رگال یا آینه قدی نزدیک شوید تا دکمه بازرسی ظاهر شود؛ سپس کلید F را بزنید.'
                    : 'به هر رگال، مانکن یا آینه نزدیک شوید و دکمه بازرسی در پایین صفحه را لمس کنید.'}
                </p>
              </div>

              <div className="border border-[#141416]/12 bg-white p-3.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#141416]">
                  <Hand className="w-4 h-4 text-[#9A7B4F]" />
                  <span>{activeTab === 'desktop' ? 'کلیک مستقیم روی لباس یا آینه' : 'لمس مستقیم روی مانکن یا آینه'}</span>
                </div>
                <p className="text-xs leading-relaxed text-[#52525B]">
                  {activeTab === 'desktop'
                    ? 'روی لباس کلیک کنید تا رنگ و سایز باز شود، یا روی آینه قدی کلیک کنید تا با آواتار و دست بالا (H) استایل را زنده چک کنید.'
                    : 'روی هر مانکن یا آینه داخل سالن ضربه بزنید تا لباس یا استودیو پرو باز شود.'}
                </p>
              </div>

              <div className="border border-[#141416]/12 bg-white p-3.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#141416]">
                  <Sparkles className="w-4 h-4 text-[#9A7B4F]" />
                  <span>پرو روی آواتار و مانکن سه‌بعدی</span>
                </div>
                <p className="text-xs leading-relaxed text-[#52525B]">
                  با <strong>«پوشیدن روی کاراکتر من»</strong> لباس را بپوشید و در آینه‌های تمام‌قد همکف و طبقه دوم ببینید.
                </p>
              </div>
            </div>
          </div>

          {/* Section 3: Two-Floor Access */}
          <div className="border border-[#9A7B4F]/30 bg-[#EFEAE2]/75 px-3.5 py-2.5 text-xs text-[#3F3F46] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5">
            <span className="font-bold text-[#141416]">اتاق پرو و دسترسی طبقه دوم:</span>
            <span>اتاق پرو آینه‌ای در گوشه جنوب‌غربی همکف، پله‌ها در چپ و پله‌برقی هوشمند در راست قرار دارند.</span>
          </div>
        </div>

        {/* Sticky CTA Footer */}
        <div className="shrink-0 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-[#141416]/10 bg-[#FAF8F5] px-4 py-3.5 sm:px-6 sm:py-4">
          <span className="text-[11px] text-[#71717A] text-center sm:text-right">
            هر زمان از دکمه «راهنما» در نوار بالای صحنه قابل دسترسی است.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto shrink-0 whitespace-nowrap flex items-center justify-center gap-2 bg-[#141416] px-6 py-3 text-sm font-bold text-[#FAF8F5] hover:bg-[#9A7B4F] transition-colors"
          >
            <Check className="w-4 h-4 shrink-0" />
            <span>متوجه شدم، ورود به سالن بوتیک</span>
          </button>
        </div>
      </div>
    </div>
  );
};
