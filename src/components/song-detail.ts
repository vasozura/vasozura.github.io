import { localize, type Language } from "../i18n";
import type { LocalizedText, Song } from "../types/song";
import { appleMusicUrlFor, genreFor, releaseCoverFor, spotifyUrlFor, videoIdFor, youtubeFor } from "../data/portfolio";
import { genreByCode } from "../data/genres";
import { escapeHtml } from "../utils/escape-html";
import { youtubePrivacyEmbedUrl } from "../utils/youtube";

interface DetailRow { label: string; value: string | number | null; }

interface ResourceStatus { label: string; available: boolean; }

function localizedRow(label: string, value: LocalizedText | null, language: Language): DetailRow {
  return { label, value: localize(value, language) };
}

function formatDuration(seconds: number | null): string | null {
  if (!seconds) return null;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export interface SongDetailOptions { privateDraftPreview?: boolean; }

function karaokeManifestUrl(song: Song): string {
  const value = song.learningMapping?.karaokeManifestUrl;
  return typeof value === "string" ? value : "";
}

export function renderSongDetail(song: Song, language: Language, options: SongDetailOptions = {}): string {
  const title = escapeHtml(localize(song.title, language) ?? song.id);
  const credit = localize(song.displayCredit, language);
  const lyrics = localize(song.lyrics, language);
  const videoId = song.youtubeVideoId ?? videoIdFor(song.slug, song.title.ka);
  const karaokeVideos = [...youtubeFor(song.title.ka, "lyrics").slice(0, 1).map((video) => ({ video, label: language === "ka" ? "ტექსტით, ვოკალით" : "With lyrics and vocals" })), ...youtubeFor(song.title.ka, "karaoke").slice(0, 1).map((video) => ({ video, label: language === "ka" ? "კარაოკე, მინუსი" : "Karaoke (instrumental)" }))];
  const karaokeYouTube = karaokeVideos.length ? `<section class="song-resource"><h2>${language === "ka" ? "კარაოკე YouTube-ზე" : "Karaoke on YouTube"}</h2><div class="resource-links">${karaokeVideos.map(({ video, label }) => `<a class="resource-link" href="https://www.youtube.com/watch?v=${escapeHtml(video.id)}" target="_blank" rel="noopener noreferrer">${label}<span aria-hidden="true">↗</span></a>`).join("")}</div></section>` : "";
  // Karaoke is the live lyrics experience, so it takes the place the static text block used to
  // occupy, and it owns the transport: Original / Instrumental / Instrumental + Guide all play
  // through its own player, so a second standalone one would be a duplicate. The full text stays on
  // the page, one disclosure below, and is never rendered twice.
  const karaoke = Boolean(song.audioUrl && lyrics);
  const labels = language === "ka"
    ? { back: "კატალოგში დაბრუნება", genre: "ჟანრი", composer: "კომპოზიტორი", poet: "ტექსტი / პოეტი", translator: "მთარგმნელი", language: "ენა", duration: "ხანგრძლივობა", bpm: "BPM", key: "ტონალობა", signature: "ზომა", difficulty: "სირთულე", fullLyrics: "სრული ტექსტი", youtube: "YouTube", suno: "Suno", play: "MP3 დაკვრა", lyrics: "ტექსტი", audio: "აუდიო", resources: "რესურსები", midi: "MIDI", score: "ინტერაქტიული ნოტები", openLearning: "გახსენით ინტერაქტიული სწავლა", ready: "ნოტები და სასწავლო რესურსები მზადაა — ჩამოიტვირთება მხოლოდ გახსნისას.", pdf: "PDF ნოტები", source: "MuseScore წყარო", pdfPreview: "PDF-ის ნახვა", availability: "რესურსების ხელმისაწვდომობა" }
    : { back: "Back to catalog", genre: "Genre", composer: "Composer", poet: "Lyrics / poet", translator: "Translator", language: "Language", duration: "Duration", bpm: "BPM", key: "Key", signature: "Time signature", difficulty: "Difficulty", fullLyrics: "Full lyrics", youtube: "YouTube", suno: "Suno", play: "Play MP3", lyrics: "Lyrics", audio: "Audio", resources: "Resources", midi: "MIDI", score: "Interactive score", openLearning: "Open interactive learning", ready: "Score and learning resources are ready and load only when opened.", pdf: "PDF score", source: "MuseScore source", pdfPreview: "View PDF", availability: "Resource availability" };

  const rows: DetailRow[] = [
    { label: labels.genre, value: genreByCode(genreFor(song.slug))?.[language] ?? null },
    localizedRow(labels.composer, song.composer, language),
    localizedRow(labels.poet, song.lyricistOrPoet, language),
    localizedRow(labels.translator, song.translator, language),
    { label: labels.language, value: song.language },
    { label: labels.duration, value: formatDuration(song.durationSeconds) },
    { label: labels.bpm, value: song.bpm },
    { label: labels.key, value: song.musicalKey },
    { label: labels.signature, value: song.timeSignature },
    { label: labels.difficulty, value: song.difficulty },
  ].filter((row) => row.value !== null && row.value !== "");

  const metadata = rows.length ? `<dl class="song-metadata">${rows.map((row) => `<div><dt>${escapeHtml(row.label)}</dt><dd>${escapeHtml(String(row.value))}</dd></div>`).join("")}</dl>` : "";
  const description = localize(song.description, language);
  const coverUrl = song.coverUrl ?? releaseCoverFor(song.slug, "large");
  const cover = coverUrl ? `<img src="${escapeHtml(coverUrl)}" alt="${title}" width="460" height="460" decoding="async" />` : `<span aria-hidden="true">ZV</span>`;
  const primaryLinks = [
    song.youtubeUrl ? `<a class="resource-link" href="${escapeHtml(song.youtubeUrl)}" target="_blank" rel="noopener noreferrer"><span aria-hidden="true">▶</span>${labels.youtube}</a>` : "",
    spotifyUrlFor(song.slug) ? `<a class="resource-link resource-spotify" href="${escapeHtml(spotifyUrlFor(song.slug) ?? "")}" target="_blank" rel="noopener noreferrer"><span aria-hidden="true">♫</span>${language === "ka" ? "Spotify-ზე მოსმენა" : "Listen on Spotify"}</a>` : "",
    appleMusicUrlFor(song.slug) ? `<a class="resource-link" href="${escapeHtml(appleMusicUrlFor(song.slug) ?? "")}" target="_blank" rel="noopener noreferrer"><span aria-hidden="true">♫</span>Apple Music</a>` : "",
    song.sunoUrl ? `<a class="resource-link" href="${escapeHtml(song.sunoUrl)}" target="_blank" rel="noopener noreferrer">${labels.suno}<span aria-hidden="true">↗</span></a>` : "",
  ].filter(Boolean).join("");
  const resourceLinks = [
    song.midiUrl ? `<a class="resource-link" href="${escapeHtml(song.midiUrl)}" download>${labels.midi}</a>` : "",
    song.scorePdfUrl ? `<a class="resource-link" href="${escapeHtml(song.scorePdfUrl)}" target="_blank" rel="noopener noreferrer">${labels.pdf}</a>` : "",
    song.sourceProjectUrl ? `<a class="resource-link" href="${escapeHtml(song.sourceProjectUrl)}" download>${labels.source}</a>` : "",
  ].filter(Boolean).join("");
  const resourceStatuses: ResourceStatus[] = [
    { label: labels.audio, available: Boolean(song.audioUrl) },
    { label: labels.lyrics, available: Boolean(lyrics) },
    { label: language === "ka" ? "ნოტები" : "Score", available: Boolean(song.musicXmlUrl || song.scorePdfUrl) },
    { label: labels.midi, available: Boolean(song.midiUrl) },
    { label: labels.youtube, available: Boolean(song.youtubeUrl) },
  ];
  const availability = `<ul class="resource-status" aria-label="${labels.availability}">${resourceStatuses.map((resource) => `<li class="${resource.available ? "is-available" : "is-unavailable"}"><span aria-hidden="true">${resource.available ? "●" : "○"}</span>${escapeHtml(resource.label)}</li>`).join("")}</ul>`;

  return `
    <main class="song-detail song-detail-wide shell" id="main-content" tabindex="-1">
      ${options.privateDraftPreview ? `<aside class="draft-preview-banner" role="status"><strong>${language === "ka" ? "პირადი მონახაზის წინასწარი ნახვა" : "Private draft preview"}</strong><span>${language === "ka" ? "ეს ჩანაწერი საჯაროდ არ ჩანს." : "This song is not publicly visible."}</span></aside>` : ""}
      <a class="detail-back" href="${options.privateDraftPreview ? "#/admin" : "#music"}"><span aria-hidden="true">←</span> ${options.privateDraftPreview ? (language === "ka" ? "ადმინისტრირებაში დაბრუნება" : "Back to administration") : labels.back}</a>
      <article class="song-detail-grid song-detail-hero">
        <div class="detail-cover">${cover}</div>
        <div class="detail-copy">
          <p class="num">SONG ARCHIVE · ${escapeHtml(song.slug.toUpperCase())}</p>
          <h1>${title}</h1>
          ${credit ? `<p class="detail-credit">${escapeHtml(credit)}</p>` : ""}
          <div class="resource-links detail-actions">${song.audioUrl ? `<button class="resource-link detail-primary-action" type="button" data-play-song="${escapeHtml(song.id)}">♫ ${labels.play}</button>` : ""}${primaryLinks}</div>
          ${availability}
          ${description ? `<p class="detail-description">${escapeHtml(description)}</p>` : ""}
          ${metadata}
        </div>
      </article>
      ${videoId ? `<section class="song-resource video-panel" aria-label="${labels.youtube}"><iframe src="${youtubePrivacyEmbedUrl(videoId)}" title="${labels.youtube}: ${title}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></section>` : ""}
      ${karaokeYouTube}
      ${song.audioUrl && !karaoke ? `<section class="song-resource" aria-labelledby="audio-title"><h2 id="audio-title">${labels.audio}</h2><audio controls preload="metadata" src="${escapeHtml(song.audioUrl)}">${labels.audio}</audio></section>` : ""}
      ${karaoke ? `<section class="song-resource karaoke-panel" id="vocal-karaoke" data-language="${language}" data-slug="${escapeHtml(song.slug)}" data-song-id="${escapeHtml(song.id)}" data-audio-url="${escapeHtml(song.audioUrl ?? "")}" data-lyrics="${escapeHtml(lyrics ?? "")}" data-manifest-url="${escapeHtml(karaokeManifestUrl(song))}" data-duration-seconds="${song.durationSeconds ?? ""}" data-bpm="${song.bpm ?? 120}" data-musical-key="${escapeHtml(song.musicalKey ?? "")}" aria-labelledby="karaoke-title"><h2 id="karaoke-title">VOCAL / KARAOKE</h2><button class="learning-open" type="button" data-open-karaoke>${language === "ka" ? "ვოკალისა და კარაოკეს გახსნა" : "Open Vocal / Karaoke"}</button><p data-karaoke-status aria-live="polite">${language === "ka" ? "თუ სასწავლო არტეფაქტები ჯერ არ მომზადებულა, ჩვეულებრივი MP3 და ტექსტი კვლავ მუშაობს." : "The normal MP3 and lyrics remain available when learning artifacts are not prepared."}</p></section>` : ""}
      ${lyrics ? (karaoke
        ? `<details class="song-resource lyrics-panel lyrics-disclosure"><summary>${labels.fullLyrics}</summary><p>${escapeHtml(lyrics ?? "")}</p></details>`
        : `<section class="song-resource lyrics-panel" aria-labelledby="lyrics-title"><h2 id="lyrics-title">${labels.lyrics}</h2><p>${escapeHtml(lyrics ?? "")}</p></section>`) : ""}
        ${song.musicXmlUrl || song.midiUrl || song.learningIdentity ? `<section class="song-resource score-panel score-panel-wide" id="interactive-score" data-song-id="${escapeHtml(song.id)}" data-learning-artifacts-url="${song.learningIdentity ? escapeHtml(`/karaoke/${song.learningIdentity.slug}/learning-artifacts.json`) : ""}" data-learning-song-slug="${escapeHtml(song.learningIdentity?.slug ?? "")}" data-learning-generation-id="${escapeHtml(song.learningIdentity?.generationId ?? "")}" data-learning-audio-sha256="${escapeHtml(song.learningIdentity?.canonicalAudioSha256 ?? "")}" data-learning-enabled="${song.learningEnabled === true || Boolean(song.learningIdentity)}" data-learning-instruments="${escapeHtml((song.learningInstruments?.length ? song.learningInstruments : ["piano", "guitar", "accordion"]).join(","))}" data-learning-mapping="${escapeHtml(JSON.stringify(song.learningMapping ?? {}))}" data-private-preview="${options.privateDraftPreview === true}" data-musicxml-url="${escapeHtml(song.musicXmlUrl ?? "")}" data-midi-url="${escapeHtml(song.midiUrl ?? "")}" data-bpm="${song.bpm ?? 120}" data-musical-key="${escapeHtml(song.musicalKey ?? "")}" aria-labelledby="score-title"><h2 id="score-title">${labels.score}</h2><button class="learning-open" type="button" data-open-learning>${labels.openLearning}</button><p class="score-status" aria-live="polite">${labels.ready}</p><div class="score-controls"></div><div class="score-canvas"><div class="score-render-surface"></div></div><div class="midi-controls"></div><div class="piano-keyboard" aria-label="Piano visualization"></div></section>` : ""}
      ${song.scorePdfUrl ? `<section class="song-resource pdf-panel" aria-labelledby="pdf-title"><h2 id="pdf-title">${labels.pdf}</h2><details><summary>${labels.pdfPreview}</summary><iframe src="${escapeHtml(song.scorePdfUrl)}#view=FitH" title="${labels.pdf}: ${title}" loading="lazy"></iframe></details></section>` : ""}
      ${resourceLinks ? `<section class="song-resource"><h2>${labels.resources}</h2><div class="resource-links">${resourceLinks}</div></section>` : ""}
    </main>
  `;
}

export function renderSongNotFound(language: Language): string {
  return `<main class="song-detail shell" id="main-content" tabindex="-1"><a class="detail-back" href="#music"><span aria-hidden="true">←</span> ${language === "ka" ? "კატალოგში დაბრუნება" : "Back to catalog"}</a><div class="route-message"><p class="num">404 · SONG ARCHIVE</p><h1>${language === "ka" ? "ჩანაწერი ვერ მოიძებნა." : "Song not found."}</h1></div></main>`;
}
