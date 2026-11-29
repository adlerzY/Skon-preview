
import Link from "next/link";
import { getHeaderPublicNavigationData } from "@/lib/graphql";

export default async function HomeSeoContent({ region }: { region: string }) {
  const { shopItems } = await getHeaderPublicNavigationData().catch(() => ({
    shopItems: [] as Array<{ title: string; link: string }>,
  }));

  return (
    <section className="cv-auto w-full mt-12 border-t border-brand-surface_hover pt-8" dir="rtl">
      <h2 className="mb-4 text-xl font-black text-white">
        خرید بازی و گیفت‌کارت از آرنا2بتل
      </h2>

      <div className="prose max-w-none">
        <p>
          دنبال خرید بازی، گیفت‌کارت یا خدمات گیمینگ هستی؟ اینجا می‌تونی
          محصولات مختلف رو برای ریجن‌های EU، US، TR و UA پیدا کنی.
          محصول موردنظرت رو انتخاب کن، قیمت و روش تحویلش رو ببین و
          با خیال راحت سفارشت رو ثبت کن.
        </p>

        <h3>سفارشت چطور تحویل داده می‌شه؟</h3>
        <p>
          بسته به محصولی که انتخاب می‌کنی، سفارش به یکی از این روش‌ها
          تحویل داده می‌شه: دریافت کد اصلی بعد از پرداخت، فعال‌سازی
          مستقیم روی اکانت یا ارسال گیفت به بتل‌تگ. روش‌های قابل انتخاب
          برای هر محصول رو می‌تونی توی صفحه همون محصول ببینی.
        </p>

        <h3>قبل از خرید این‌ها رو بدون</h3>
        <ul>
          <li>
            قیمت و موجودی محصول قبل از پرداخت دوباره بررسی می‌شه.
          </li>
          <li>
            اگه برای انجام سفارش به اطلاعات اکانتت نیاز باشه،
            اطلاعات ورود به‌صورت رمزنگاری‌شده نگهداری و بعد از پایان
            سفارش حذف می‌شه.
          </li>
          <li>
            از پنل کاربری می‌تونی وضعیت سفارش‌هات رو ببینی و
            برای پیگیری مشکلات، تیکت ثبت کنی.
          </li>
        </ul>
      </div>

      {shopItems.length > 0 && (
        <nav
          aria-label="بازی‌ها و دسته‌بندی‌های محبوب"
          className="mt-6 flex flex-wrap gap-2"
        >
          {shopItems.slice(0, 12).map((item) => (
            <Link
              key={item.link}
              href={`/${region}${item.link}`}
              prefetch={false}
              className="border border-brand-surface_hover bg-brand-surface px-3.5 py-2 text-xs font-bold text-brand-m_khonsa transition-colors hover:border-brand-blue hover:text-white"
            >
              خرید {item.title}
            </Link>
          ))}
        </nav>
      )}
    </section>
  );
}
