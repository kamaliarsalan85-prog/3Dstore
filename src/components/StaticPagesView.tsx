import React, { useState } from 'react';
import { Mail, MapPin, Phone } from 'lucide-react';
import { useStore } from '../store/StoreContext';

export const StaticPagesView: React.FC<{ page: 'about' | 'contact' | 'terms' | 'privacy' }> = ({
  page,
}) => {
  const { pushToast } = useStore();
  const [contactSent, setContactSent] = useState(false);

  if (page === 'about') {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 space-y-6">
        <span className="font-latin text-xs uppercase tracking-[0.25em] text-[#9A7B4F]">ABOUT ARMAN ATELIER</span>
        <h1 className="text-3xl font-bold">درباره آرمان استودیو</h1>
        <p className="text-sm leading-loose text-[#27272B]">
          آرمان استودیو با هدف تلفیق خیاطی کلاسیک مردانه و تجربه تعاملی سه‌بعدی در وب بنیان‌گذاری شده است. مشتریان در این پلتفرم می‌توانند هم‌زمان در فضای معماری‌شده بوتیک قدم بزنند، لباس‌ها را روی مانکن سه‌بعدی ترکیب کنند و با دوستان خود به صورت زنده هم‌فکری و خرید گروهی انجام دهند.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4">
          <div className="border border-[#141416]/10 bg-white p-5">
            <h2 className="font-bold text-sm mb-1.5">کیفیت الیاف و دوخت</h2>
            <p className="text-xs text-[#52525B] leading-relaxed">استفاده از پشم مرینوس، کشمیر، پنبه مصری و چرم طبیعی دباغی گیاهی.</p>
          </div>
          <div className="border border-[#141416]/10 bg-white p-5">
            <h2 className="font-bold text-sm mb-1.5">تضمین هماهنگی انبار</h2>
            <p className="text-xs text-[#52525B] leading-relaxed">موجودی بوتیک سه‌بعدی و فروشگاه کلاسیک به صورت لحظه‌ای از یک سرور واحد کنترل می‌شود.</p>
          </div>
          <div className="border border-[#141416]/10 bg-white p-5">
            <h2 className="font-bold text-sm mb-1.5">تحویل و پشتیبانی</h2>
            <p className="text-xs text-[#52525B] leading-relaxed">ارسال بیمه‌شده سراسری و بسته‌بندی اختصاصی آتلیه با امکان پیگیری لحظه‌ای.</p>
          </div>
        </div>
      </div>
    );
  }

  if (page === 'contact') {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="space-y-4">
          <h1 className="text-2xl font-bold">تماس با آرمان استودیو</h1>
          <p className="text-xs leading-relaxed text-[#52525B]">
            برای مشاوره استایل، پیگیری سفارش‌های سازمانی و هماهنگی بازدید حضوری با ما در ارتباط باشید.
          </p>
          <div className="space-y-3 text-xs pt-2">
            <div className="flex items-center gap-2"><MapPin className="w-4 h-4 text-[#9A7B4F]" /> <span>تهران، خیابان فرشته، مجتمع آتلیه (آدرس نمونه)</span></div>
            <div className="flex items-center gap-2"><Phone className="w-4 h-4 text-[#9A7B4F]" /> <span dir="ltr">021-22001100 (شماره نمونه)</span></div>
            <div className="flex items-center gap-2"><Mail className="w-4 h-4 text-[#9A7B4F]" /> <span dir="ltr">concierge@armanatelier.ir</span></div>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setContactSent(true);
            pushToast('پیام ثبت شد', 'همکاران پشتیبانی در اسرع وقت پاسخ خواهند داد.', 'success');
          }}
          className="border border-[#141416]/10 bg-white p-6 space-y-3"
        >
          <h2 className="text-sm font-bold">ارسال پیام</h2>
          <input type="text" required placeholder="نام شما" className="w-full border border-[#141416]/20 px-3 py-2 text-xs" />
          <input type="email" required dir="ltr" placeholder="email@example.com" className="w-full border border-[#141416]/20 px-3 py-2 text-xs text-left" />
          <textarea required rows={3} placeholder="متن پیام..." className="w-full border border-[#141416]/20 px-3 py-2 text-xs" />
          <button type="submit" className="w-full bg-[#141416] py-2.5 text-xs font-bold text-white hover:bg-[#9A7B4F]">
            {contactSent ? 'پیام شما ارسال شد' : 'ارسال پیام'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 space-y-5">
      <h1 className="text-2xl font-bold">
        {page === 'terms' ? 'قوانین و شرایط استفاده' : 'حریم خصوصی و امنیت داده‌ها'}
      </h1>
      <div className="border border-[#141416]/10 bg-white p-6 text-xs leading-loose text-[#27272B] space-y-3">
        {page === 'terms' ? (
          <>
            <p>۱. تمامی قیمت‌ها به تومان محاسبه شده و در هنگام ثبت نهایی سفارش توسط سرور تایید و رزرو موجودی انجام می‌گیرد.</p>
            <p>۲. نمایش لباس بر روی مانکن سه‌بعدی صرفاً برای بررسی ترکیب رنگ و مدل است و انتخاب سایز دقیق بر عهده خریدار بر اساس جدول سایز خواهد بود.</p>
            <p>۳. در حالت توسعه فعلی، درگاه پرداخت و پیامک تایید از ارائه‌دهندگان آزمایشی شبیه‌سازی‌شده استفاده می‌کنند.</p>
          </>
        ) : (
          <>
            <p>۱. اطلاعات حساب کاربری، آواتار منتخب و آدرس‌های شما با استانداردهای امنیتی Firebase ذخیره می‌شوند.</p>
            <p>۲. هیچ‌گونه اطلاعات کارت بانکی واقعی در محیط آزمایشی درگاه شبیه‌ساز جمع‌آوری یا ذخیره نمی‌شود.</p>
            <p>۳. می‌توانید از بخش حساب کاربری، وضعیت آنلاین بودن خود در فضای سه‌بعدی را برای سایر بازدیدکنندگان مخفی کنید.</p>
          </>
        )}
      </div>
    </div>
  );
};
