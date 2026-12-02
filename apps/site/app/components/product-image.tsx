import { en } from "../i18n/en";

/**
 * A product picture straight on its surface (the photos are cut out), or a muted placeholder when there is none yet.
 * The width and height reserve a square box so the layout does not shift while the picture loads.
 */
export function ProductImage({ src, alt, className = "" }: { src?: string; alt: string; className?: string }) {
  return (
    <div className={`text-muted-foreground flex items-center justify-center overflow-hidden text-sm ${className}`}>
      {src ? (
        <img src={src} alt={alt} width={400} height={400} className="aspect-square h-full w-auto max-w-full object-contain" loading="lazy" decoding="async" />
      ) : (
        <span aria-hidden="true" className="bg-muted flex aspect-square h-full max-w-full items-center justify-center rounded-full p-2 text-center text-xs">
          {en.product.image}
        </span>
      )}
    </div>
  );
}
