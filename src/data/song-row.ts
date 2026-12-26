import type { Difficulty, LocalizedText, Song } from "../types/song";
import { safeHttpUrl } from "../utils/safe-url";
import { learningSongIdentity } from "../learning/artifact-identity";
import { displaySongLanguage } from "../utils/song-language";

// Pure row mapping, kept free of the browser Supabase client so build scripts can use it.
export const songSelect = "id,slug,status,title_ka,title_en,display_credit,composer,lyricist,translator,language,description_ka,description_en,lyrics_ka,lyrics_en,cover_url,audio_url,midi_url,musicxml_url,score_pdf_url,source_project_url,suno_url,youtube_url,youtube_video_id,duration_seconds,bpm,musical_key,time_signature,difficulty,published_at,created_at,updated_at";

export type SongRow = Record<string, unknown>;

export function stringOrNull(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function localized(ka: unknown, en: unknown): LocalizedText | null {
  const value = { ka: stringOrNull(ka), en: stringOrNull(en) };
  return value.ka || value.en ? value : null;
}

export function songFromRow(row: SongRow): Song {
  const title = { ka: stringOrNull(row.title_ka), en: stringOrNull(row.title_en) };
  const lyrics = localized(row.lyrics_ka, row.lyrics_en);
  return {
    id: String(row.id),
    slug: String(row.slug),
    title,
    displayCredit: localized(row.display_credit, row.display_credit),
    composer: localized(row.composer, row.composer),
    lyricistOrPoet: localized(row.lyricist, row.lyricist),
    translator: localized(row.translator, row.translator),
    language: displaySongLanguage(stringOrNull(row.language), title, lyrics),
    description: localized(row.description_ka, row.description_en),
    lyrics,
    coverUrl: safeHttpUrl(stringOrNull(row.cover_url)),
    audioUrl: safeHttpUrl(stringOrNull(row.audio_url)),
    midiUrl: safeHttpUrl(stringOrNull(row.midi_url)),
    musicXmlUrl: safeHttpUrl(stringOrNull(row.musicxml_url)),
    scorePdfUrl: safeHttpUrl(stringOrNull(row.score_pdf_url)),
    sourceProjectUrl: safeHttpUrl(stringOrNull(row.source_project_url)),
    sunoUrl: safeHttpUrl(stringOrNull(row.suno_url)),
    youtubeUrl: safeHttpUrl(stringOrNull(row.youtube_url)),
    youtubeVideoId: stringOrNull(row.youtube_video_id),
    durationSeconds: typeof row.duration_seconds === "number" ? row.duration_seconds : null,
    bpm: typeof row.bpm === "number" ? row.bpm : null,
    musicalKey: stringOrNull(row.musical_key),
    timeSignature: stringOrNull(row.time_signature),
    difficulty: ["beginner", "intermediate", "advanced"].includes(String(row.difficulty)) ? row.difficulty as Difficulty : null,
    publicationStatus: row.status === "published" ? "published" : "draft",
    publicationDate: stringOrNull(row.published_at),
    createdAt: stringOrNull(row.created_at),
    updatedAt: stringOrNull(row.updated_at),
    learningIdentity: learningSongIdentity(String(row.slug)) ?? undefined,
  };
}


// Learning columns, read from the same row (song snapshot) or a separate query.
export const learningSelect = "learning_enabled,learning_instruments,learning_source_type,learning_mapping,learning_fingering";

export function withLearningFromRow(song: Song, row: SongRow): Song {
  return {
    ...song,
    learningEnabled: row.learning_enabled === true,
    learningInstruments: Array.isArray(row.learning_instruments) ? row.learning_instruments.filter((entry): entry is "piano" | "guitar" | "accordion" => ["piano", "guitar", "accordion"].includes(String(entry))) : [],
    learningSource: row.learning_source_type === "midi" ? "midi" : "musicxml",
    learningMapping: row.learning_mapping && typeof row.learning_mapping === "object" ? row.learning_mapping as Record<string, unknown> : {},
    learningFingering: row.learning_fingering && typeof row.learning_fingering === "object" ? row.learning_fingering as Record<string, unknown> : {},
  };
}
