import { Badge } from "@goldilocks/ui/badge";

import { en } from "../i18n/en";
import type { Availability } from "../lib/store-types";

export const availabilityLabel = (availability: Availability): string => en.product.availability[availability];

export function ProductAvailability({ availability }: { availability: Availability }) {
  return (
    <Badge variant="secondary" className={`w-fit rounded-sm border-border px-1.5 text-[0.6875rem] ${availability === "unavailable" ? "text-muted-foreground" : ""}`}>
      {availabilityLabel(availability)}
    </Badge>
  );
}
