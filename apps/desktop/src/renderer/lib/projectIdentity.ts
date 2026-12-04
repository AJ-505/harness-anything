const PROJECT_ICON_COLORS = [
  { value: "gray", className: "text-gray-600 dark:text-gray-400" },
  { value: "red", className: "text-red-600 dark:text-red-400" },
  { value: "orange", className: "text-orange-600 dark:text-orange-400" },
  { value: "amber", className: "text-amber-600 dark:text-amber-400" },
  { value: "yellow", className: "text-yellow-600 dark:text-yellow-400" },
  { value: "lime", className: "text-lime-600 dark:text-lime-400" },
  { value: "green", className: "text-green-600 dark:text-green-400" },
  { value: "emerald", className: "text-emerald-600 dark:text-emerald-400" },
  { value: "teal", className: "text-teal-600 dark:text-teal-400" },
  { value: "cyan", className: "text-cyan-600 dark:text-cyan-400" },
  { value: "sky", className: "text-sky-600 dark:text-sky-400" },
  { value: "blue", className: "text-blue-600 dark:text-blue-400" },
  { value: "indigo", className: "text-indigo-600 dark:text-indigo-400" },
  { value: "violet", className: "text-violet-600 dark:text-violet-400" },
  { value: "purple", className: "text-purple-600 dark:text-purple-400" },
  { value: "fuchsia", className: "text-fuchsia-600 dark:text-fuchsia-400" },
  { value: "pink", className: "text-pink-600 dark:text-pink-400" },
  { value: "rose", className: "text-rose-600 dark:text-rose-400" },
] as const;

export type ProjectIconColor = (typeof PROJECT_ICON_COLORS)[number]["value"];

export interface ProjectIdentity {
  readonly monogram: string;
  readonly color: ProjectIconColor;
}

const monogramSegmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

function normalizeProjectName(projectName: string): string {
  return projectName.normalize("NFKC").trim();
}

function projectMonogram(projectName: string): string {
  const words = normalizeProjectName(projectName).match(/[\p{L}\p{N}]+/gu) ?? [];
  const firstWord = words[0];
  if (!firstWord) return "PR";

  const glyphs = Array.from(firstWord);
  const first = glyphs[0] ?? "P";
  const second =
    glyphs.slice(1).find((glyph) => /\p{N}/u.test(glyph)) ??
    (words.length > 1 ? Array.from(words.at(-1) ?? "")[0] : glyphs.at(-1)) ??
    first;
  return Array.from(`${first}${second}`.toUpperCase()).slice(0, 2).join("");
}

function projectColor(projectName: string): ProjectIconColor {
  const seed = normalizeProjectName(projectName).toLocaleLowerCase("en-US") || "project";
  let index = 0;
  for (const glyph of seed) {
    index = (index * 31 + (glyph.codePointAt(0) ?? 0)) % PROJECT_ICON_COLORS.length;
  }
  return PROJECT_ICON_COLORS[index]?.value ?? "blue";
}

export function deriveProjectIdentity(projectName: string): ProjectIdentity {
  return {
    monogram: projectMonogram(projectName),
    color: projectColor(projectName),
  };
}

export function projectIconColorClassName(color: ProjectIconColor): string {
  return PROJECT_ICON_COLORS.find((entry) => entry.value === color)?.className ?? "";
}

export function graphemeCount(text: string): number {
  return Array.from(monogramSegmenter.segment(text)).length;
}
