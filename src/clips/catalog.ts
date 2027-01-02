export interface SampleClip {
  id: string;
  rank: number;
  title: string;
  tags: string[];
  category: string;
  people: string;
  width: number;
  height: number;
  durationSeconds: number;
}

export interface SampleCatalog {
  version: number;
  licence: { version: string; ka: string; en: string } | null;
  clips: SampleClip[];
}

export function filterClips(clips: SampleClip[], query: string): SampleClip[] {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return clips.filter(clip => {
    const text = `${clip.title} ${clip.category} ${clip.tags.join(" ")}`.toLocaleLowerCase();
    return terms.every(term => text.includes(term));
  });
}

/** Asset names are fixed locally; config can select only a media directory. */
export function mediaUrl(base: string, clipId: string, kind: "preview.mp4" | "poster.jpg"): string | null {
  if (!/^[a-zA-Z0-9_-]{1,160}$/.test(clipId) || !base) return null;
  if (!/^https:\/\//i.test(base) && !/^\/(?!\/)/.test(base)) return null;
  try {
    const url = new URL(`${base.replace(/\/$/, "")}/${clipId}/${kind}`, "https://local.invalid");
    if (url.username || url.password || url.search || url.hash) return null;
    return base.startsWith("/") ? url.pathname : url.href;
  } catch { return null; }
}

export function validInterest(email: string, consent: boolean): boolean {
  return consent && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}
