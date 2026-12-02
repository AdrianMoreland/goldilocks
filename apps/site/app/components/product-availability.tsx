import { Badge } from "@goldilocks/ui/badge";

import { en } from "../i18n/en";
import type { Availability } from "../lib/store-types";

export const availabilityLabel = (availability: Availability): string => en.product.availability[availability];

export function ProductAvailability({ availability }: { availability: Availability }) {
  return (
    <Badge variant={availability === "in-stock" ? "secondary" : "outline"} className="w-fit">
      {availabilityLabel(availability)}
    </Badge>
  );
}
