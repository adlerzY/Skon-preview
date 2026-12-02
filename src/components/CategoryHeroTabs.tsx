"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import type { HeroTabItem } from "@/lib/graphql";

interface Props {
  tabs: HeroTabItem[];
}

export default function CategoryHeroTabs({ tabs }: Props) {
  const validTabs = (tabs ?? []).filter(
    (tab) =>
      tab &&
      (tab.tabLabel?.trim() ||
        tab.heading?.trim() ||
        tab.description?.trim() ||
        tab.imageUrl?.trim()),
  );

  const [activeIndex, setActiveIndex] = useState(0);

  if (validTabs.length === 0) return null;

  const currentIndex = Math.min(activeIndex, validTabs.length - 1);
  const activeTab = validTabs[currentIndex];

  return (
    <section
      dir="ltr"
      aria-label="بنر دوم دسته‌بندی"
      className="mx-auto mt-5 w-full max-w-[1600px] overflow-hidden rounded-md"
    >
      <div dir="rtl" className="relative z-20 border-b border-white/5">
        <div
          role="tablist"
          aria-label="بخش‌های بنر"
          className="scrollbar-hide flex w-full min-w-0 items-stretch justify-start overflow-x-auto md:justify-center"
        >
          {validTabs.map((tab, index) => {
            const isActive = index === currentIndex;
            const label =
              tab.tabLabel?.trim() ||
              tab.heading?.trim() ||
              `بخش ${index + 1}`;

            return (
              <button
                key={`${label}-${index}`}
                id={`category-hero-tab-${index}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls="category-hero-tab-panel"
                tabIndex={isActive ? 0 : -1}
                onClick={() => setActiveIndex(index)}
                className={`relative flex min-h-12 shrink-0 items-center justify-center px-4 py-3 text-xs font-extrabold transition-colors duration-200 after:absolute after:inset-x-4 after:bottom-0 after:h-[3px] after:rounded-full after:transition-colors md:px-6 md:text-sm ${
                  isActive
                    ? "text-white after:bg-[#0074e0]"
                    : "text-[#85878f] hover:text-white after:bg-transparent"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="relative grid grid-cols-1 md:h-[470px] md:grid-cols-2">
        <div className="relative z-0 order-1 h-[220px] overflow-hidden bg-[#20232c] sm:h-[260px] md:col-start-1 md:h-full">
          <Image
            key={activeTab.imageUrl || currentIndex}
            src={activeTab.imageUrl || "/images/bi-aksi.webp"}
            alt={activeTab.heading || activeTab.tabLabel || ""}
            fill
            draggable={false}
            onDragStart={(event) => event.preventDefault()}
            sizes="(max-width: 767px) 100vw, 50vw"
            quality={85}
            className="select-none object-cover object-center"
          />

          {/* Mobile: soften the angled lower edge, fading into the footer color. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-[-1px] z-10 h-[20%] md:hidden"
            style={{
              clipPath: "polygon(0 100%, 100% 12%, 100% 100%)",
              background:
                "linear-gradient(to bottom, rgba(26, 28, 35, 0) 0%, rgba(26, 28, 35, 0.3) 34%, rgba(26, 28, 35, 0.72) 72%, #1a1c23 100%)",
            }}
          />

          {/* Desktop: fade only the image's inner 20% beside the content panel. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 z-10 hidden w-[20%] md:block"
            style={{
              background:
                "linear-gradient(to right, rgba(26, 28, 35, 0) 0%, rgba(26, 28, 35, 0.28) 35%, rgba(26, 28, 35, 0.72) 72%, #1a1c23 100%)",
            }}
          />
        </div>

        <div
          id="category-hero-tab-panel"
          role="tabpanel"
          aria-labelledby={`category-hero-tab-${currentIndex}`}
          dir="rtl"
          key={currentIndex}
          className="relative z-10 order-2 flex min-h-[245px] flex-col justify-center bg-brand-menu px-6 pb-8 pt-1 text-right sm:px-8 md:col-start-2 md:h-full md:min-h-0 md:px-10 lg:px-14 md:py-12"
        >
          {activeTab.heading?.trim() && (
            <h2 className="mb-3 text-xl font-black leading-snug text-white sm:text-2xl md:text-3xl">
              {activeTab.heading}
            </h2>
          )}

          {activeTab.description?.trim() && (
            <p className="mb-5 max-w-xl text-sm leading-7 text-[#c2c2c4] sm:text-base sm:leading-8">
              {activeTab.description}
            </p>
          )}

          {activeTab.ctaLink?.trim() && (
            <div className="flex">
              <Link
                href={activeTab.ctaLink}
                className="inline-flex min-h-10 items-center justify-center rounded-md bg-brand-surface px-7 py-2 text-sm font-extrabold text-white transition-colors hover:bg-brand-surface_hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#58a6ff] focus-visible:ring-offset-2 focus-visible:ring-offset-brand-menu"
              >
                {activeTab.ctaText?.trim() || "مشاهده و خرید"}
              </Link>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
