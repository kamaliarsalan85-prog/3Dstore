import React, { useState } from 'react';
import { Phone, Shield, X } from 'lucide-react';
import { useStore } from '../../store/StoreContext';
import { toPersianDigits } from '../../utils/persian';

export const AuthModal: React.FC = () => {
  const {
    authModalOpen,
    setAuthModalOpen,
    loginWithGoogle,
    setMobileVerifiedPhone,
    pushToast,
  } = useStore();

  const [phone, setPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [devPreviewCode, setDevPreviewCode] = useState<string | null>(null);
  const [step, setStep] = useState<'phone' | 'verify'>('phone');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!authModalOpen) return null;

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      const res = await fetch('/api/v1/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'ارسال کد ناموفق بود.');
        return;
      }
      setDevPreviewCode(data.devPreviewCode || null);
      setStep('verify');
      pushToast('کد تایید ارسال شد', 'کد یک‌بارمصرف در حالت توسعه آماده تایید است.', 'info');
    } catch {
      setErrorMsg('خطا در برقراری ارتباط با سرور');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      const res = await fetch('/api/v1/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, code: otpCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'کد وارد شده صحیح نیست.');
        return;
      }
      setMobileVerifiedPhone(data.phone);
      setAuthModalOpen(false);
      setStep('phone');
      setOtpCode('');
      pushToast('ورود موفق', `شماره ${toPersianDigits(data.phone)} تایید شد.`, 'success');
    } catch {
      setErrorMsg('خطا در تایید کد');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" role="dialog" aria-modal="true" aria-label="ورود و ثبت‌نام">
      <div className="w-full max-w-md bg-[#FAF8F5] text-[#141416] border border-[#141416]/15 p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between border-b border-[#141416]/10 pb-3">
          <div>
            <h2 className="text-lg font-bold">ورود به حساب آرمان استودیو</h2>
            <p className="text-xs text-[#52525B]">ذخیره آواتار، سبد خرید و پیگیری سفارش‌ها</p>
          </div>
          <button
            type="button"
            onClick={() => setAuthModalOpen(false)}
            className="p-1 text-[#52525B] hover:text-[#141416]"
            aria-label="بستن پنجره ورود"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Google Sign-In */}
        <button
          type="button"
          onClick={loginWithGoogle}
          className="flex w-full items-center justify-center gap-2.5 bg-[#141416] py-3 text-sm font-semibold text-[#FAF8F5] hover:bg-[#27272B] transition-colors"
        >
          <Shield className="w-4 h-4 text-[#C7A97E]" />
          <span>ورود سریع با حساب گوگل (Firebase Auth)</span>
        </button>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-[#141416]/10" />
          <span className="mx-3 text-xs text-[#71717A]">یا ورود با شماره موبایل ایران</span>
          <div className="flex-grow border-t border-[#141416]/10" />
        </div>

        {errorMsg && (
          <div className="border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
            {errorMsg}
          </div>
        )}

        {step === 'phone' ? (
          <form onSubmit={handleSendOtp} className="space-y-3">
            <div>
              <label htmlFor="otp-phone-input" className="block text-xs font-medium mb-1">
                شماره موبایل (مثال: ۰۹۱۲۳۴۵۶۷۸۹)
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-[#71717A] absolute right-3 top-3" />
                <input
                  id="otp-phone-input"
                  type="tel"
                  dir="ltr"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="09123456789"
                  className="w-full border border-[#141416]/20 bg-white py-2.5 pr-9 pl-3 text-sm text-left focus:border-[#9A7B4F] focus:outline-none"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full border border-[#141416] bg-white py-2.5 text-sm font-semibold text-[#141416] hover:bg-[#141416] hover:text-white transition-colors disabled:opacity-50"
            >
              {loading ? 'در حال ارسال...' : 'دریافت کد تایید پیامکی'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-3">
            {devPreviewCode && (
              <div className="border border-[#9A7B4F]/40 bg-[#F3EFEA] px-3 py-2 text-xs text-[#141416]">
                کد آزمایشی توسعه (Development OTP):{' '}
                <strong dir="ltr" className="font-mono">{devPreviewCode}</strong>
              </div>
            )}
            <div>
              <label htmlFor="otp-code-input" className="block text-xs font-medium mb-1">
                کد تایید ۶ رقمی
              </label>
              <input
                id="otp-code-input"
                type="text"
                dir="ltr"
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="123456"
                className="w-full border border-[#141416]/20 bg-white px-3 py-2.5 text-center text-base tracking-[0.35em] font-mono focus:border-[#9A7B4F] focus:outline-none"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setStep('phone')}
                className="flex-1 border border-[#141416]/20 py-2.5 text-xs font-medium"
              >
                تغییر شماره
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-[2] bg-[#9A7B4F] py-2.5 text-sm font-semibold text-white hover:bg-[#7E633D] disabled:opacity-50"
              >
                {loading ? 'در حال بررسی...' : 'تایید و ورود'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
