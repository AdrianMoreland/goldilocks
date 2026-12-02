// The branch graph's lane colours (devl.dev branch-graph, extended from six to twelve). Kept apart from the component so
// pages can colour their own legends with the same classes.

export const LANES = [
  { stroke: "stroke-red-500", fill: "fill-red-500", dot: "bg-red-500", chip: "bg-red-500/12 text-red-700 dark:text-red-300", ring: "stroke-red-500/30" },
  { stroke: "stroke-blue-500", fill: "fill-blue-500", dot: "bg-blue-500", chip: "bg-blue-500/12 text-blue-700 dark:text-blue-300", ring: "stroke-blue-500/30" },
  { stroke: "stroke-emerald-500", fill: "fill-emerald-500", dot: "bg-emerald-500", chip: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300", ring: "stroke-emerald-500/30" },
  { stroke: "stroke-amber-500", fill: "fill-amber-500", dot: "bg-amber-500", chip: "bg-amber-500/14 text-amber-800 dark:text-amber-300", ring: "stroke-amber-500/30" },
  { stroke: "stroke-violet-500", fill: "fill-violet-500", dot: "bg-violet-500", chip: "bg-violet-500/12 text-violet-700 dark:text-violet-300", ring: "stroke-violet-500/30" },
  { stroke: "stroke-cyan-500", fill: "fill-cyan-500", dot: "bg-cyan-500", chip: "bg-cyan-500/12 text-cyan-700 dark:text-cyan-300", ring: "stroke-cyan-500/30" },
  { stroke: "stroke-fuchsia-500", fill: "fill-fuchsia-500", dot: "bg-fuchsia-500", chip: "bg-fuchsia-500/12 text-fuchsia-700 dark:text-fuchsia-300", ring: "stroke-fuchsia-500/30" },
  { stroke: "stroke-orange-500", fill: "fill-orange-500", dot: "bg-orange-500", chip: "bg-orange-500/12 text-orange-700 dark:text-orange-300", ring: "stroke-orange-500/30" },
  { stroke: "stroke-lime-500", fill: "fill-lime-500", dot: "bg-lime-500", chip: "bg-lime-500/14 text-lime-800 dark:text-lime-300", ring: "stroke-lime-500/30" },
  { stroke: "stroke-teal-500", fill: "fill-teal-500", dot: "bg-teal-500", chip: "bg-teal-500/12 text-teal-700 dark:text-teal-300", ring: "stroke-teal-500/30" },
  { stroke: "stroke-indigo-500", fill: "fill-indigo-500", dot: "bg-indigo-500", chip: "bg-indigo-500/12 text-indigo-700 dark:text-indigo-300", ring: "stroke-indigo-500/30" },
  { stroke: "stroke-slate-500", fill: "fill-slate-500", dot: "bg-slate-500", chip: "bg-slate-500/12 text-slate-700 dark:text-slate-300", ring: "stroke-slate-500/30" },
];
export const laneTone = (i: number) => LANES[i % LANES.length];
