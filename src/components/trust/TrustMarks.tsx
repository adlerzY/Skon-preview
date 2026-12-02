import Image from "next/image";
import type { ImgHTMLAttributes } from "react";

interface TrustMarksProps {
  variant?: "footer" | "support";
  className?: string;
}

const ENAMAD_CODE = "uDFad4CdGO1BxiP8jHv9WRnIQl2h7lwX";

const ENAMAD_LINK =
  `https://trustseal.enamad.ir/?id=590925&Code=${ENAMAD_CODE}`;

const ENAMAD_IMAGE =
  `https://trustseal.enamad.ir/logo.aspx?id=590925&Code=${ENAMAD_CODE}`;

const ENAMAD_IMAGE_ATTRIBUTES: ImgHTMLAttributes<HTMLImageElement> & {
  code: string;
} = {
  code: ENAMAD_CODE,
};

const PAYMENT_LOGOS = [
  { src: "/images/trust/zarinpal.webp", alt: "زرین‌پال" },
  { src: "/images/trust/aqayepardakht.webp", alt: "آقای پرداخت" },
];

export default function TrustMarks({
  variant = "footer",
  className = "",
}: TrustMarksProps) {
  const isFooter = variant === "footer";

  const markSize = isFooter
    ? "w-[64px] h-[64px]"
    : "w-[82px] h-[82px]";

  const sizes = isFooter ? "64px" : "82px";
  const paymentLogoBackground = isFooter ? "bg-brand-menu" : "bg-brand-surface";

  return (
    <div
      dir="ltr"
      className={`flex flex-wrap items-center gap-3 ${className}`}
    >
      <a
        href={ENAMAD_LINK}
        target="_blank"
        rel="noopener"
        referrerPolicy="origin"
        aria-label="نماد اعتماد الکترونیکی"
        className={`${markSize} shrink-0 flex items-center justify-center overflow-hidden`}
      >
        <img
          {...ENAMAD_IMAGE_ATTRIBUTES}
          referrerPolicy="origin"
          src={ENAMAD_IMAGE}
          alt=""
          loading="lazy"
          className="max-w-full max-h-full object-contain"
        />
      </a>

      {PAYMENT_LOGOS.map((logo) => (
        <div
          key={logo.src}
          className={`${markSize} relative shrink-0 overflow-hidden border border-brand-surface_hover ${paymentLogoBackground}`}
        >
          <Image
            src={logo.src}
            alt={logo.alt}
            fill
            sizes={sizes}
            className="object-contain p-2"
          />
        </div>
      ))}
    </div>
  );
}
