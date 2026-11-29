
import Link from "next/link";
import InfoPage from "@/components/seo/InfoPage";
import { makeMetadata, SEO_REGION } from "@/lib/seo/site";

interface AboutPageProps {
  params: Promise<{ region: string }>;
}

export async function generateMetadata({
  params,
}: AboutPageProps) {
  const { region } = await params;

  return makeMetadata({
    title: "درباره آرنا2بتل",
    description:
      "آشنایی با آرنا2بتل؛ فروشگاه خرید بازی، گیفت‌کارت و خدمات گیمینگ با روش‌های مختلف تحویل و امکان پیگیری سفارش.",
    path: region === SEO_REGION ? `/${SEO_REGION}/about` : undefined,
    noIndex: region !== SEO_REGION,
  });
}

export default async function Page({ params }: AboutPageProps) {
  const { region } = await params;

  return (
    <InfoPage region={region} slug="about" title="درباره آرنا2بتل">
      <p>
        همه‌مون می‌دونیم وقتی پای بازی وسط باشه، گاهی پیدا کردن یه
        گیفت‌کارت، خرید یه بازی یا انجام یه سرویس روی اکانت می‌تونه
        کلی دنبالش گشتن داشته باشه. آرنا2بتل رو برای همین ساختیم؛
        جایی که بتونی محصولات و خدمات موردنیازت رو پیدا کنی،
        جزئیاتشون رو ببینی و بدون دردسر سفارشت رو ثبت کنی.
      </p>

      <h2>اینجا چی پیدا می‌کنی؟</h2>
      <p>
        از خرید بازی و گیفت‌کارت گرفته تا خدمات مربوط به اکانت و
        محصولات مختلف گیمینگ. محصولات در ریجن‌های مختلفی مثل EU،
        US، TR و UA ارائه می‌شن. کافیه منطقه مناسب رو انتخاب کنی
        و محصولی رو که دنبالش هستی پیدا کنی.
      </p>

      <h2>سفارش چطور به دستت می‌رسه؟</h2>
      <p>
        همه محصولات روش تحویل یکسانی ندارن. بسته به چیزی که می‌خری،
        ممکنه یکی از این روش‌ها برات فعال باشه:
      </p>

      <ul>
        <li>
          <strong>کد اصلی:</strong> کد خریداری‌شده بعد از پرداخت
          در پنل کاربری در اختیارت قرار می‌گیره.
        </li>
        <li>
          <strong>فعال‌سازی مستقیم:</strong> سفارش مستقیماً روی
          اکانتت انجام می‌شه.
        </li>
        <li>
          <strong>گیفت:</strong> محصول به بتل‌تگت ارسال می‌شه.
        </li>
      </ul>

      <p>
        روش‌های قابل انتخاب برای هر محصول رو در صفحه همون محصول
        می‌بینی؛ پس قبل از خرید می‌تونی بررسی کنی دقیقاً چه چیزی
        سفارش می‌دی و چطور تحویل می‌گیری.
      </p>

      <div className="not-prose my-6 flex flex-wrap items-center justify-between gap-4 border border-brand-surface_hover bg-brand-surface p-5">
        <div>
          <h3 className="font-bold text-white">
            درباره روش تحویل سؤالی داری؟
          </h3>
          <p className="mt-1 text-sm text-brand-m_khonsa">
            قبل از خرید از ما بپرس تا با خیال راحت انتخاب کنی.
          </p>
        </div>

        <Link
          href={`/${region}/support`}
          className="bg-brand-blue px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#0062d1]"
        >
          ارتباط با پشتیبانی
        </Link>
      </div>

      <h2>بعد از خرید هم می‌تونی پیگیر سفارشت باشی</h2>
      <p>
        ثبت سفارش پایان کار نیست. از بخش سفارش‌های من در حساب
        کاربری می‌تونی وضعیت خریدت رو دنبال کنی. اگر مشکلی پیش
        اومد یا نیاز به پیگیری داشتی، درخواستت رو از طریق تیکت
        برای تیم پشتیبانی بفرست.
      </p>

      <div className="not-prose my-4">
        <Link
          href="/my-account/tickets/new"
          className="inline-flex items-center justify-center border border-brand-surface_hover bg-brand-surface px-4 py-2.5 text-sm font-bold text-white transition-colors hover:border-brand-blue hover:text-brand-blue"
        >
          ثبت تیکت پشتیبانی
        </Link>
      </div>

      <h2>چند نکته قبل از خرید</h2>
      <ul>
        <li>ریجن محصول رو با ریجن اکانتت تطبیق بده.</li>
        <li>توضیحات و روش تحویل هر محصول رو قبل از پرداخت بخون.</li>
        <li>
          اگر سفارش به بتل‌تگ یا اطلاعات اکانت نیاز داره،
          اطلاعات رو با دقت وارد کن.
        </li>
        <li>
          اگر درباره انتخاب محصول یا روش تحویل مطمئن نیستی،
          قبل از ثبت سفارش از پشتیبانی سؤال کن.
        </li>
      </ul>

      <p>
        خلاصه اینکه ما اینجاییم تا خرید بازی و خدمات گیمینگ
        برات ساده‌تر و قابل‌پیگیری‌تر باشه. حالا بریم سراغ
        چیزی که برای بازی بعدیت لازم داری!
      </p>

      <div className="not-prose mt-8 flex flex-wrap items-center justify-between gap-4 border border-brand-surface_hover bg-brand-surface p-5">
        <div>
          <h3 className="font-bold text-white">
            هنوز چیزی می‌خوای بپرسی؟
          </h3>
          <p className="mt-1 text-sm text-brand-m_khonsa">
            برای سؤال درباره خرید، محصولات یا خدماتمون با ما در ارتباط باش.
          </p>
        </div>

        <Link
          href={`/${region}/support`}
          className="bg-brand-blue px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#0062d1]"
        >
          رفتن به صفحه پشتیبانی
        </Link>
      </div>
    </InfoPage>
  );
}
