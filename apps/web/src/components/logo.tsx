import * as React from "react"
import { BRAND_MARK } from "@goldilocks/shared-types"

interface LogoProps extends React.SVGProps<SVGSVGElement> {
  size?: number
}

// The Merrion Gold company mark, inlined rather than imported as an asset so
// it renders crisply at any size and needs no extra request. Stroke colour is
// the brand's own gold (#BB9765), deliberately not currentColor — the mark
// should look the same wherever it appears.
export function Logo({ size = 24, className, ...props }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Merrion Gold"
      {...props}
    >
      <g fill="none" stroke={BRAND_MARK.color} strokeLinejoin="miter" strokeLinecap="round">
        <path strokeWidth={BRAND_MARK.strokeWidth} d={BRAND_MARK.path} />
        <circle cx={BRAND_MARK.ring.cx} cy={BRAND_MARK.ring.cy} r={BRAND_MARK.ring.r} strokeWidth={BRAND_MARK.ring.strokeWidth} />
      </g>
    </svg>
  )
}
