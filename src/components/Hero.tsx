"use client";

import { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import Button from "@/components/ui/Button";
import { ChevronRight, ChevronLeft, Play, Pause } from "lucide-react";

interface Banner {
  secondimage: string;
  subtitle: string;
  link: string;
  imageUrl: string;
}

interface Props {
  banners: Banner[];
  heading?: string;
}

const AUTOPLAY_MS = 5000;

export default function CategoryHero({ banners, heading }: Props) {
  const total = banners?.length ?? 0;

  const [index, setActiveIndex] = useState(0);
  const activeIndex = index < total ? index : 0;
  const [isPlaying, setIsPlaying] = useState(true);
  const [loaded, setLoaded] = useState<Set<string>>(() => new Set());
  const [warmIndex, setWarmIndex] = useState<number | null>(null);
  const currentSrc = banners?.[activeIndex]?.imageUrl || "/images/bi-aksi.webp";
  const ready = loaded.has(currentSrc);
  const markLoaded = (src: string) => {
    setLoaded(previous => previous.has(src) ? previous : new Set(previous).add(src));
  };

  const handleNext = useCallback(() => {
    setActiveIndex((prev) => (prev + 1) % total);
  }, [total]);

  const handlePrev = useCallback(() => {
    setActiveIndex((prev) => (prev - 1 + total) % total);
  }, [total]);

  // Don't compete with the visible slide during initial loading.
  useEffect(() => {
    if (total < 2 || !isPlaying || !ready) return;
    const timer = window.setTimeout(() => {
      if (document.visibilityState === "visible") setWarmIndex((activeIndex + 1) % total);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [activeIndex, currentSrc, isPlaying, ready, total]);

  useEffect(() => {
    if (total <= 1 || !isPlaying || !ready) return;
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") handleNext();
    }, AUTOPLAY_MS);
    return () => clearInterval(interval);
  }, [isPlaying, total, handleNext, ready, currentSrc]);

  if (!banners || total === 0) {
    return heading ? <div className="sr-only"><h1>{heading}</h1></div> : null;
  }

  const currentBanner = banners[activeIndex];

  return (
    <div dir="rtl" className="w-full max-w-[1600px] mx-auto font-sans group md:px-0">
      <section className="relative w-full h-[350px] md:h-[350px] mt-1 bg-brand-bg overflow-hidden">
        <div className="absolute inset-0 bg-[#111215]">
          {banners.map((banner, index) => index === activeIndex || index === warmIndex || loaded.has(banner.imageUrl || "/images/bi-aksi.webp") ? (
            <div
              key={index}
              className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${
                index === activeIndex ? "opacity-100 z-10" : "opacity-0 z-0"
              }`}
            >
              <Image
                src={banner.imageUrl || "/images/bi-aksi.webp"}
                alt={banner.subtitle}
                fill
                preload={index === 0 && activeIndex === 0}
                onLoad={() => markLoaded(banner.imageUrl || "/images/bi-aksi.webp")}
                onError={() => markLoaded(banner.imageUrl || "/images/bi-aksi.webp")}
                loading={index === 0 ? undefined : "lazy"}
                quality={80}
                sizes="(max-width: 1600px) calc(100vw - 48px), 1552px"
                className="object-cover object-left md:object-center"
              />
            </div>
<<<<<<< HEAD
          ) : null)}
          <div aria-hidden="true" className="absolute inset-0 z-20 bg-black/20 md:hidden" />
=======
          ))}
          <div aria-hidden="true" className="absolute inset-0 z-20 bg-black/25 md:hidden" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0.65)_0%,rgba(0,0,0,0.4)_40%,transparent_78%)] md:hidden" />
>>>>>>> 1c605c408a045d4581906b5edd73eb9280d424fa
          <div className="absolute inset-0 bg-gradient-to-t from-[#111215] via-transparent to-transparent opacity-90 block lg:hidden z-20"></div>
          <div className="absolute inset-0 bg-gradient-to-l from-[#111215] via-[#111215]/80 to-transparent w-full z-20 hidden md:block lg:hidden"></div>
        </div>

        <div key={activeIndex} className="relative h-full flex flex-col items-center justify-center gap-3 py-6 px-12 text-center md:items-start md:justify-center md:gap-0 md:py-0 md:px-[5.5rem] md:text-right w-full md:max-w-2xl z-30">
          {heading && (
            <h1 className="text-2xl md:text-4xl font-black text-white leading-tight md:mb-3">{heading}</h1>
          )}
          {currentBanner.secondimage && (
            <div className="relative w-72 h-36 shrink-0 md:w-64 md:h-24 md:mb-2 max-w-full">
              <Image
                src={currentBanner.secondimage}
                alt="Banner Logo"
                fill
                sizes="(max-width: 767px) 288px, 256px"
                quality={85}
                loading="lazy"
                className="object-contain object-center drop-shadow-[0_3px_12px_rgba(0,0,0,0.85)] md:object-right md:drop-shadow-none"
              />
            </div>
          )}
          <p className="text-sm text-brand-white md:mb-4 max-w-lg leading-relaxed line-clamp-2 [text-shadow:0_2px_6px_#000,0_0_14px_#000] md:[text-shadow:none]">{currentBanner.subtitle}</p>
          <div className="flex justify-center md:justify-start">
            <Button href={currentBanner.link || "#"} variant="primary">
              مشاهده و خرید
            </Button>
          </div>
        </div>

        {total > 1 && (
          <>
            <Button
              variant="icon"
              className="absolute right-4 top-1/2 -translate-y-1/2 h-[80px] z-40"
              onClick={() => { handlePrev(); setIsPlaying(false); }}
              aria-label="قبلی"
            >
              <ChevronRight size={24} strokeWidth={3} />
            </Button>

            <Button
              variant="icon"
              className="absolute left-4 top-1/2 -translate-y-1/2 h-[80px] z-40"
              onClick={() => { handleNext(); setIsPlaying(false); }}
              aria-label="بعدی"
            >
              <ChevronLeft size={24} strokeWidth={3} />
            </Button>
          </>
        )}
      </section>

      {total > 1 && (
        <div className="flex items-center justify-center gap-4 mt-3">
          <Button variant="ghost" onClick={() => setIsPlaying(!isPlaying)} aria-label={isPlaying ? "توقف اسلایدر" : "پخش اسلایدر"}>
            {isPlaying ? <Pause size={18} fill="currentColor" stroke="none" /> : <Play size={18} fill="currentColor" stroke="none" />}
          </Button>

          <div className="flex gap-2 items-center min-w-[115px]" role="tablist" aria-label="اسلایدهای بنر">
            {banners.map((_, index) => (
              <div
                key={index}
                role="tab"
                tabIndex={0}
                aria-selected={index === activeIndex}
                aria-label={`اسلاید ${index + 1}`}
                onClick={() => { setActiveIndex(index); setIsPlaying(false); }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setActiveIndex(index);
                    setIsPlaying(false);
                  }
                }}
                className={`h-[5px] flex-1 rounded-full cursor-pointer transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue ${
                  index === activeIndex ? "bg-brand-blue " : "bg-brand-surface_m"
                }`}
              ></div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}