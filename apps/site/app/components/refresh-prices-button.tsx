import { useState } from "react";
import { Button } from "@goldilocks/ui/button";

import { en } from "../i18n/en";
import { requestFreshPrices } from "../lib/catalog";

/**
 * Shown while prices are delayed: asks the API for live prices. The API decides whether a vendor fetch is due, so
 * pressing it again costs nothing. `compact` is an underlined text button for the dark price strip.
 */
export function RefreshPricesButton({ compact = false }: { compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const onClick = async () => {
    setBusy(true);
    setFailed(!(await requestFreshPrices()));
    setBusy(false);
  };
  const label = busy ? en.refreshPrices.busy : en.refreshPrices.action;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {compact ? (
        <button type="button" disabled={busy} onClick={onClick} className="font-semibold underline underline-offset-2 disabled:opacity-60">
          {label}
        </button>
      ) : (
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onClick}>
          {label}
        </Button>
      )}
      {failed && !busy && <span role="status">{en.refreshPrices.stillDelayed}</span>}
    </span>
  );
}
