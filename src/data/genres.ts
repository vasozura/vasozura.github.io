// Song genres, as the owner sorts them in his local catalog
// (D:\ComposerArchive\06_CATALOG). The slug -> code map lives in
// public/data/portfolio.json under "genres".

export interface Genre { code: string; ka: string; en: string; }

export const genres: Genre[] = [
  { code: "S01", ka: "საბავშვო", en: "Children's songs" },
  { code: "S02", ka: "მამაკაცთა ვოკალური კვარტეტი", en: "Male vocal quartet" },
  { code: "S03", ka: "მთიულური", en: "Highland (Mtiuluri)" },
  { code: "S04", ka: "Indie / Pop / Alternative", en: "Indie / Pop / Alternative" },
  { code: "S05", ka: "Dark Gypsy Acoustic", en: "Dark Gypsy Acoustic" },
  { code: "S06", ka: "აშუღური და ძველი თბილისური", en: "Ashugh and old Tbilisi" },
  { code: "S07", ka: "ქართული ხალხური", en: "Georgian folk" },
  { code: "S08", ka: "Blues / Soul / Jazz", en: "Blues / Soul / Jazz" },
];

/** Filter value for songs that have no genre yet (shown as „სხვა“ / Other). */
export const otherGenre = "other";

export const genreCodes = new Set(genres.map((genre) => genre.code));

export function genreByCode(code: string | null | undefined): Genre | null {
  return genres.find((genre) => genre.code === code) ?? null;
}

/** Position of a genre in the owner's order; songs without one go last. */
export function genreRank(code: string | null | undefined): number {
  const index = genres.findIndex((genre) => genre.code === code);
  return index === -1 ? genres.length : index;
}
