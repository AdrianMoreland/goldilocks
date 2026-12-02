import { useEffect, useState } from "react";

/** The current time, read after hydration so the prerendered page and the first render agree. Null until then. */
export function useNow(): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);
  return now;
}
