import { en } from "../i18n/en";

/** A product picture, or the muted placeholder when there is no image for it yet. */
export function ProductImage({ src, alt, className = "" }: { src?: string; alt: string; className?: string }) {
  return (
    <div className={`bg-muted text-muted-foreground flex items-center justify-center overflow-hidden text-sm ${className}`}>
      {src ? <img src={src} alt={alt} className="h-full w-full object-contain p-4" loading="lazy" /> : <span aria-hidden="true">{en.product.image}</span>}
    </div>
  );
}
