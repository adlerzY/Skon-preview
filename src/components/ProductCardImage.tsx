import Image from "next/image";

const GRID_SIZES =
  "(max-width: 767px) calc(50vw - 32px), (max-width: 1023px) calc(33.34vw - 29px), (max-width: 1279px) calc(25vw - 27px), (max-width: 1599px) calc(20vw - 25px), 295px";

export default function ProductCardImage({ src, alt }: { src: string; alt: string }) {
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={GRID_SIZES}
      quality={82}
      className="rounded-none object-cover brightness-[0.99] group-hover:brightness-110 transition-[filter] duration-200"
    />
  );
}