/**
 * A product picture straight on its surface (the photos are cut out), or a plain coin outline when there is none yet.
 * The width and height reserve a square box so the layout does not shift while the picture loads.
 */
export function ProductImage({ src, alt, className = "" }: { src?: string; alt: string; className?: string }) {
  return (
    <div className={`text-muted-foreground flex items-center justify-center overflow-hidden text-sm ${className}`}>
      {src ? (
        <img src={src} alt={alt} width={400} height={400} className="aspect-square h-full w-auto max-w-full object-contain" loading="lazy" decoding="async" />
      ) : (
        // No photo yet: a plain coin outline in the theme's gold, never placeholder text.
        <svg aria-hidden="true" viewBox="0 0 40 40" className="text-gold aspect-square h-full max-h-28 w-auto max-w-full opacity-70">
          <circle cx="20" cy="20" r="17" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="20" cy="20" r="13" fill="none" stroke="currentColor" strokeWidth="0.75" strokeDasharray="1 1.5" />
        </svg>
      )}
    </div>
  );
}
