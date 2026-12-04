import { useLocation } from "react-router";

import { BuyPresetContext, presetForPath, presetMeta } from "../lib/presets";
import Buy from "./buy";

// One module for every category page (/buy/gold/, /buy/silver/bars/ and so on). The route config in routes.ts gives
// each its own path and id; the preset is read from the path, so the store itself is unchanged.
export function meta({ location }: { location: { pathname: string } }) {
  const preset = presetForPath(location.pathname);
  return preset ? presetMeta(preset) : [];
}

export default function BuyPreset() {
  const { pathname } = useLocation();
  return (
    <BuyPresetContext value={presetForPath(pathname) ?? null}>
      <Buy />
    </BuyPresetContext>
  );
}
