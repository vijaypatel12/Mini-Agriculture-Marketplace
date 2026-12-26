import { Bug, Droplets, FlaskConical, Leaf, Sprout, Tractor, Wheat, Wrench } from "lucide-react";

// Categories come from the API, so their look is picked from keywords in the name.
const STYLES = [
  { match: /seed|sapling|plant/i, icon: Sprout, tile: "from-brand-100 to-brand-200 text-brand-700" },
  { match: /fertili[sz]er|manure|compost|nutrient/i, icon: FlaskConical, tile: "from-harvest-100 to-harvest-300 text-harvest-700" },
  { match: /pesticide|insecticide|herbicide|crop protection/i, icon: Bug, tile: "from-rose-100 to-orange-200 text-rose-700" },
  { match: /irrigation|water|pump|pipe/i, icon: Droplets, tile: "from-sky-100 to-cyan-200 text-sky-700" },
  { match: /machine|tractor|equipment/i, icon: Tractor, tile: "from-stone-200 to-stone-300 text-stone-700" },
  { match: /tool|implement|hardware/i, icon: Wrench, tile: "from-stone-200 to-stone-300 text-stone-700" },
  { match: /grain|crop|produce|feed/i, icon: Wheat, tile: "from-harvest-50 to-harvest-100 text-harvest-600" },
];

const DEFAULT_STYLE = { icon: Leaf, tile: "from-brand-50 to-brand-100 text-brand-600" };

export function categoryStyle(name = "") {
  return STYLES.find((style) => style.match.test(name)) ?? DEFAULT_STYLE;
}
