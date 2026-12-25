/**
 * The banner picture at the app's banner shape (2 wide to 1 tall). A picture of exactly that shape fills it; an older, flatter
 * one (3 to 1) is shown whole on a soft blurred copy of itself, so nothing is cropped and there are no empty bars.
 * Used by the customer app and by the admin preview, so what the admin sees is what the customer gets.
 */
export default function AdPicture({ src, alt = "", eager = false, onError }) {
  return (
    <span className="relative block aspect-[2/1] w-full overflow-hidden bg-stone-100">
      {/* eslint-disable @next/next/no-img-element -- ad pictures are already sized and served from our own image storage */}
      <img src={src} alt="" aria-hidden="true" width={1600} height={800} loading="lazy" decoding="async" draggable={false} className="absolute inset-0 size-full scale-110 object-cover blur-xl brightness-95" />
      <img
        src={src}
        alt={alt}
        width={1600}
        height={800}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : "auto"}
        decoding="async"
        draggable={false}
        onError={onError}
        className="relative block size-full object-contain"
      />
      {/* eslint-enable @next/next/no-img-element */}
    </span>
  );
}
