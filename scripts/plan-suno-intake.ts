import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
type Row = Record<string, unknown>;
export interface PublicSong {
  id: string;
  title: string;
  visibility: "public" | "private" | "unknown";
  lyrics?: string;
  style?: string;
  duration?: number;
  poet?: string;
}
export interface IntakeInput {
  snapshot: unknown;
  known: unknown;
  portfolio: unknown;
  seen?: unknown;
  queue?: unknown;
}

function object(value: unknown, label: string): Row {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${label}: expected object`);
  return value as Row;
}
function text(value: unknown, label: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${label}: expected nonempty text`);
  return value;
}
function id(value: unknown, label: string): string {
  const result = text(value, label).toLowerCase();
  if (!uuid.test(result)) throw new Error(`${label}: expected full Suno UUID`);
  return result;
}
function list(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`${label}: expected array`);
  return value;
}
function version(value: unknown, expected: string, label: string): Row {
  const row = object(value, label);
  if (row.schema !== expected) throw new Error(`${label}: expected schema ${expected}`);
  return row;
}
function date(value: unknown): string {
  const result = text(value, "snapshot.observedAt");
  if (!/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(result) || !Number.isFinite(Date.parse(result))) {
    throw new Error("snapshot.observedAt: expected ISO timestamp with timezone");
  }
  return result;
}
function titleKey(value: string): string {
  return value.normalize("NFKC").toLowerCase().replace(/[\p{P}\p{Z}\s]+/gu, " ").trim();
}
function rowsById(value: unknown, schema: string, label: string): Map<string, Row> {
  if (value === undefined) return new Map();
  const rows = list(version(value, schema, label).songs, `${label}.songs`);
  const result = new Map<string, Row>();
  for (const item of rows) {
    const row = object(item, label);
    const key = id(row.suno_id, `${label}.suno_id`);
    if (result.has(key)) throw new Error(`${label}: duplicate ID ${key}`);
    result.set(key, row);
  }
  return result;
}

/** Pure, offline proposal. Never consumes media URLs, calls an importer, or mutates intake state. */
export function planSunoIntake(input: IntakeInput) {
  const snapshot = version(input.snapshot, "zura-suno-snapshot/v1", "snapshot");
  const observedAt = date(snapshot.observedAt);
  if (snapshot.owner !== "vazinte2") throw new Error("snapshot.owner must be vazinte2");
  const songs: PublicSong[] = [];
  const ids = new Set<string>();
  for (const item of list(snapshot.songs, "snapshot.songs")) {
    const row = object(item, "song");
    const key = id(row.id, "song.id");
    if (ids.has(key)) throw new Error(`snapshot: duplicate ID ${key}`);
    ids.add(key);
    const visibility = row.visibility;
    if (visibility !== "public" && visibility !== "private" && visibility !== "unknown") {
      throw new Error("song.visibility must be public, private, or unknown");
    }
    const song: PublicSong = { id: key, title: text(row.title, "song.title"), visibility };
    for (const field of ["lyrics", "style", "poet"] as const) {
      if (row[field] !== undefined) {
        if (typeof row[field] !== "string") throw new Error(`song.${field}: expected text`);
        song[field] = row[field];
      }
    }
    if (row.duration !== undefined) {
      if (typeof row.duration !== "number" || !Number.isFinite(row.duration) || row.duration <= 0) {
        throw new Error("song.duration must be positive seconds");
      }
      song.duration = row.duration;
    }
    songs.push(song);
  }
  const knownRows = list(version(input.known, "zura-suno-known/v1", "known").songs, "known.songs");
  const exact = new Map<string, string[]>();
  const titles = new Map<string, Set<string>>();
  const slugs = new Set<string>();
  const addTitle = (title: string, ref: string) => {
    const key = titleKey(title);
    if (!key) return;
    if (!titles.has(key)) titles.set(key, new Set());
    titles.get(key)!.add(ref);
  };
  for (const item of knownRows) {
    const row = object(item, "known song");
    if (row.source !== "site" && row.source !== "distrokid" && row.source !== "spotify") {
      throw new Error("known.source must be site, distrokid, or spotify");
    }
    const ref = `${row.source}:${text(row.ref, "known.ref")}`;
    if (row.slug !== undefined) slugs.add(text(row.slug, "known.slug"));
    let key: string | undefined;
    if (row.suno_id !== undefined) key = id(row.suno_id, "known.suno_id");
    if (row.suno_url !== undefined) {
      const url = new URL(text(row.suno_url, "known.suno_url"));
      if (url.origin !== "https://suno.com" || url.search || url.hash || !/^\/song\/[^/]+\/?$/.test(url.pathname)) {
        throw new Error("known.suno_url must be a canonical Suno song URL");
      }
      const urlId = id(url.pathname.split("/")[2], "known.suno_url ID");
      if (key && key !== urlId) throw new Error("known Suno ID and URL disagree");
      key = urlId;
    }
    if (key) exact.set(key, [...(exact.get(key) ?? []), ref]);
    for (const field of ["title", "title_en"] as const) {
      if (row[field] !== undefined) addTitle(text(row[field], `known.${field}`), ref);
    }
  }
  const portfolio = object(input.portfolio, "portfolio");
  for (const slug of Object.keys(object(portfolio.order, "portfolio.order"))) slugs.add(slug);
  for (const slug of list(portfolio.hidden, "portfolio.hidden")) slugs.add(text(slug, "hidden slug"));
  for (const item of list(portfolio.videos, "portfolio.videos")) {
    const row = object(item, "video");
    const ref = `portfolio:video:${text(row.id, "video.id")}`;
    if (row.slug !== null && row.slug !== undefined) slugs.add(text(row.slug, "video.slug"));
    for (const field of ["title", "titleEn"] as const) {
      if (row[field] !== undefined && row[field] !== null) addTitle(text(row[field], `video.${field}`), ref);
    }
  }
  const seen = rowsById(input.seen, "zura-suno-seen/v1", "seen");
  const queued = rowsById(input.queue, "zura-suno-queue/v1", "queue");
  // Same-title takes must remain visible for identity review, even in one new snapshot.
  for (const song of songs.filter((s) => s.visibility === "public")) addTitle(song.title, `snapshot:${song.id}`);
  const firstRun = input.seen === undefined;
  const queueAdditions: Row[] = [];
  const seenCandidates: Row[] = [];
  const unchanged: Row[] = [];
  const excluded: Row[] = [];
  for (const song of songs) {
    const base = { suno_id: song.id, title: song.title };
    if (song.visibility !== "public") {
      excluded.push({ ...base, reason: `${song.visibility} visibility; Public not verified` });
      continue;
    }
    if (queued.has(song.id) || seen.has(song.id)) {
      unchanged.push({ ...base, reason: queued.has(song.id) ? "already queued; preserve existing row" : "already seen" });
      continue;
    }
    const matches = exact.get(song.id);
    if (matches) {
      seenCandidates.push({ ...base, reason: "exact generation already in catalog/release", matches, observedAt });
      continue;
    }
    const candidates = [...(titles.get(titleKey(song.title)) ?? [])].filter((ref) => ref !== `snapshot:${song.id}`);
    for (const slug of slugs) {
      if (slug.toLowerCase().endsWith(song.id.slice(0, 8))) candidates.push(`slug:${slug}`);
    }
    const blockers = ["WAV/cover acquisition and draft import not performed"];
    if (candidates.length) blockers.push("possible existing song/alternate take; reconcile before download or import");
    if (!song.lyrics?.trim()) blockers.push("missing supplied lyrics");
    queueAdditions.push({ ...base, url: `https://suno.com/song/${song.id}`, lyrics: song.lyrics ?? "",
      style: song.style ?? "", duration: song.duration ?? null, poet: song.poet ?? null,
      date_found: observedAt, status: firstRun || candidates.length ? "review" : "new",
      draft_slug: null, audio: null, candidates: [...new Set(candidates)].sort(), blockers });
  }
  return { schema: "zura-suno-intake-plan/v1", dryRun: true, observedAt, firstRun,
    queueAdditions, seenCandidates, unchanged, excluded,
    next: "Review proposal; retain existing queue/seen unchanged until media and draft-import receipts exist." };
}

export async function runIntakeCli(args: string[]) {
  const options = new Map<string, string>();
  for (const arg of args.filter((a) => a !== "--")) {
    if (arg === "--dry-run") continue;
    const match = /^--(snapshot|known|portfolio|seen|queue|output)=(.+)$/.exec(arg);
    if (!match || options.has(match[1])) throw new Error(`Unsupported or repeated argument: ${arg}`);
    options.set(match[1], match[2]);
  }
  for (const key of ["snapshot", "known"]) if (!options.has(key)) throw new Error(`--${key}=FILE required`);
  const read = async (key: string, fallback?: string): Promise<unknown> => {
    const filename = options.get(key) ?? fallback;
    return filename ? JSON.parse((await readFile(filename, "utf8")).replace(/^\uFEFF/, "")) : undefined;
  };
  const [snapshot, known, portfolio, seen, queue] = await Promise.all([
    read("snapshot"), read("known"), read("portfolio", "public/data/portfolio.json"), read("seen"), read("queue"),
  ]);
  const plan = planSunoIntake({ snapshot, known, portfolio, seen, queue });
  if (options.has("output")) await writeFile(options.get("output")!, JSON.stringify(plan, null, 2) + "\n", { flag: "wx" });
  return plan;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runIntakeCli(process.argv.slice(2)).then((plan) => {
    console.log(JSON.stringify({ dryRun: true, firstRun: plan.firstRun, queueAdditions: plan.queueAdditions.length,
      seenCandidates: plan.seenCandidates.length, unchanged: plan.unchanged.length, excluded: plan.excluded.length }));
  }).catch((error: unknown) => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; });
}
