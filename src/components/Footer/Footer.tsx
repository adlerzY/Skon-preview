import Link from "next/link";
import Image from "next/image";
import { TrendingUp } from "lucide-react";
import TrustMarks from "@/components/trust/TrustMarks";

function TelegramIcon({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
      <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
    </svg>
  );
}

function WhatsAppIcon({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  );
}

const SOCIAL_LINKS = [
  {
    icon: TelegramIcon,
    label: "ساپورت تلگرام",
    href: "https://t.me/Arena2Battle_support",
  },
  {
    icon: WhatsAppIcon,
    label: "واتساپ",
    href: "https://wa.me/989367335436",
  },
];

export default function Footer({
  activeRegion = "eu",
}: {
  activeRegion?: string;
}) {
  const QUICK_LINKS = [
    { label: "درباره ما", href: `/${activeRegion}/about` },
    { label: "قوانین و مقررات", href: `/${activeRegion}/terms` },
    { label: "پشتیبانی", href: `/${activeRegion}/support` },
    { label: "حساب کاربری", href: "/my-account" },
  ];

  return (
    <footer
      className="w-full shrink-0 bg-brand-menu border-t border-brand-surface_hover mt-10"
      dir="rtl"
    >
      <div className="container mx-auto px-6 max-w-site py-10 md:py-14 flex flex-col gap-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-start">
          <div className="lg:col-span-5 flex flex-col items-start gap-4">
            <Image
              src="/images/arena2battleLogo.webp"
              alt="Arena2Battle"
              width={140}
              height={45}
              style={{ width: "auto" }}
              className="h-10 w-auto object-contain"
            />

            <p className="text-xs text-brand-m_khonsa leading-relaxed max-w-sm">
              فروشگاه تخصصی بازی، گیفت‌کارت و خدمات درون‌برنامه‌ای گیمینگ با
              تحویل آنی و امن.
            </p>

            <Link
              href="https://wowtokenprice.com"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center justify-center gap-2.5 bg-brand-surface hover:bg-brand-surface_hover border border-brand-surface_hover hover:border-brand-blue/50 text-white text-xs font-bold px-6 py-3 transition-colors"
            >
              <TrendingUp size={15} className="text-brand-sabz shrink-0" />
              مشاهده آخرین قیمت توکن
            </Link>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-8 w-full">
            <FooterColumn title="دسترسی سریع" links={QUICK_LINKS} />

            <div className="flex flex-col gap-4">
              <span className="text-sm font-bold text-white">
                راه‌های ارتباطی
              </span>

              <div className="flex items-center gap-2.5">
                {SOCIAL_LINKS.map((social) => (
                  <Link
                    key={social.label}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={social.label}
                    title={social.label}
                    className="w-10 h-10 flex items-center justify-center bg-brand-surface border border-brand-surface_hover text-brand-m_khonsa hover:text-white hover:border-brand-blue hover:bg-brand-blue/10 transition-all"
                  >
                    <social.icon size={18} />
                  </Link>
                ))}
              </div>

              <TrustMarks variant="footer" />
            </div>
          </div>
        </div>

        <div className="border-t border-brand-surface_hover pt-6 flex flex-col-reverse sm:flex-row items-center justify-between gap-4 text-center sm:text-right">
          <span className="text-[11px] text-brand-m_khonsa">
            © {new Date().getFullYear()} <bdi>Arena2Battle</bdi> — تمامی حقوق
            محفوظ است.
          </span>

          <Link
            href="https://adlerzy.github.io/campfire"
            target="_blank"
            rel="noopener noreferrer"
            className="group flex flex-wrap items-center justify-center sm:justify-end gap-2 text-[13px]"
          >
            <span className="text-brand-m_khonsa">ساخته‌شده با </span>

            <span className="font-black tracking-wide bg-gradient-to-l from-brand-blue via-brand-zard to-brand-sabz bg-clip-text text-transparent group-hover:tracking-widest transition-all duration-300">
              ⚗️✨ جادوی adlerz 🪄
            </span>
          </Link>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({
  title,
  links,
}: {
  title: string;
  links: { label: string; href: string }[];
}) {
  return (
    <div className="flex flex-col gap-3">
      <span className="text-sm font-bold text-white">{title}</span>

      <div className="flex flex-col gap-2.5">
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="text-xs text-brand-m_khonsa hover:text-white transition-colors w-fit"
          >
            {link.label}
          </Link>
        ))}
      </div>
    </div>
  );
}