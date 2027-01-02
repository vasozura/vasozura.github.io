import "../styles.css";
import "./styles.css";
import catalogData from "./catalog.json";
import { filterClips, mediaUrl, validInterest, type SampleCatalog, type SampleClip } from "./catalog";
import { getInitialLanguage, storeLanguage, type Language } from "../i18n";
import { renderHeader } from "../components/header";
import { renderFooter } from "../components/footer";
import { escapeHtml as esc } from "../utils/escape-html";
import { getSupabase } from "../lib/supabase";

const catalog = catalogData as SampleCatalog;
const root = document.querySelector<HTMLDivElement>("#clips-app")!;
const base = import.meta.env.VITE_CLIP_MEDIA_BASE?.trim() ?? "";
// Deployment stays opt-in even on a configured production site.
const signupEnabled = import.meta.env.VITE_CLIP_SIGNUP_ENABLED === "true";
let language: Language = getInitialLanguage();
let query = "";
const copy = {
  ka: { title: "კლიპების ბიბლიოთეკა", intro: "მოკლე ვიზუალური ისტორიები თქვენი შემოქმედებისთვის.", draft: "სამუშაო ვერსია · გამოქვეყნებამდე მფლობელის განხილვისთვის", search: "მოძებნეთ თეგით ან სიტყვით", found: "კლიპი", empty: "კლიპი ვერ მოიძებნა. სცადეთ სხვა სიტყვა.", sample: "უფასო ნიმუში", held: "ჩამოტვირთვა ლიცენზიის დამტკიცების შემდეგ", media: "პრევიუ მზადდება", licence: "გამოყენების პირობები", pending: "გამოყენების პირობები მზადდება. ნიმუშების ჩამოტვირთვა ჯერ დახურულია.", signup: "შემატყობინეთ სრული ბიბლიოთეკის გახსნა", email: "ელფოსტა", consent: "ვეთანხმები ელფოსტის შენახვას ბიბლიოთეკის გახსნის შესახებ შეტყობინებისთვის.", send: "შემატყობინეთ", offline: "გამოწერა მალე გახდება ხელმისაწვდომი.", success: "მადლობა! თქვენი მოთხოვნა შენახულია.", error: "მოთხოვნა ვერ გაიგზავნა. სცადეთ მოგვიანებით.", invalid: "მიუთითეთ სწორი ელფოსტა და თანხმობა.", sending: "იგზავნება…", muted: "უხმო · AI-ით შექმნილი" },
  en: { title: "Clip library", intro: "Small visual stories for your next creation.", draft: "Draft · for owner review before publication", search: "Search tags or keywords", found: "clips", empty: "No clips found. Try another keyword.", sample: "Free sample", held: "Downloads open after licence approval", media: "Preview coming soon", licence: "Usage licence", pending: "Usage terms are being prepared. Sample downloads are closed for now.", signup: "Tell me when the full library opens", email: "Email", consent: "I agree to my email being stored for a notification when the library opens.", send: "Notify me", offline: "Sign-up will be available soon.", success: "Thank you! Your interest has been saved.", error: "Could not send your request. Please try again later.", invalid: "Enter a valid email and give consent.", sending: "Sending…", muted: "Silent · AI generated" },
};

function card(clip: SampleClip): string {
  const text = copy[language];
  const video = mediaUrl(base, clip.id, "preview.mp4"), poster = mediaUrl(base, clip.id, "poster.jpg");
  return `<article class="clip-card"><div class="clip-media">${video && poster ? `<video controls muted playsinline preload="none" poster="${esc(poster)}" aria-label="${esc(clip.title)}"><source src="${esc(video)}" type="video/mp4" /></video>` : `<p>${text.media}</p>`}</div><div class="clip-content"><h2>${esc(clip.title)}</h2><p class="clip-spec">${clip.durationSeconds.toFixed(1)} s · ${clip.width} × ${clip.height} · ${text.muted}</p><div class="clip-tags">${clip.tags.slice(0, 6).map(tag => `<button type="button" data-tag="${esc(tag)}">${esc(tag)}</button>`).join("")}</div>${catalog.licence && video ? `<a class="clip-download" data-clip-download href="${esc(video)}" download="${esc(clip.id)}.mp4">${text.sample} ↓</a><p role="status" data-download-status></p>` : `<p class="clip-held">${text.held}</p>`}</div></article>`;
}

function paintGrid(): void {
  const clips = filterClips(catalog.clips, query);
  root.querySelector("[data-clip-count]")!.textContent = `${clips.length} / ${catalog.clips.length} ${copy[language].found}`;
  // Removing a playing video stops it before the filtered results replace it.
  root.querySelectorAll("video").forEach(video => video.pause());
  root.querySelector("[data-clip-grid]")!.innerHTML = clips.length ? clips.map(card).join("") : `<p>${copy[language].empty}</p>`;
  root.querySelectorAll<HTMLButtonElement>("[data-tag]").forEach(button => button.addEventListener("click", () => {
    query = button.dataset.tag!;
    root.querySelector<HTMLInputElement>("#clip-search")!.value = query;
    paintGrid();
    root.querySelector<HTMLInputElement>("#clip-search")!.focus();
  }));
  root.querySelectorAll("video").forEach(video => video.addEventListener("play", () => {
    root.querySelectorAll("video").forEach(other => { if (other !== video) other.pause(); });
  }));
  root.querySelectorAll<HTMLAnchorElement>("[data-clip-download]").forEach(link => link.addEventListener("click", async event => {
    event.preventDefault();
    if (link.getAttribute("aria-busy") === "true") return;
    const status = link.parentElement!.querySelector<HTMLElement>("[data-download-status]")!;
    link.setAttribute("aria-busy", "true");
    try {
      // A blob download also works for a separate R2 domain; that domain must allow CORS GET.
      const response = await fetch(link.href, { credentials: "omit", signal: AbortSignal.timeout(30_000) });
      if (!response.ok) throw new Error("Download unavailable");
      const url = URL.createObjectURL(await response.blob());
      const download = document.createElement("a");
      download.href = url;
      download.download = link.download;
      document.body.append(download);
      download.click();
      download.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch { status.textContent = language === "ka" ? "ჩამოტვირთვა ვერ მოხერხდა. სცადეთ მოგვიანებით." : "Download unavailable. Please try again later."; }
    finally { link.removeAttribute("aria-busy"); }
  }));
}

function render(): void {
  const text = copy[language];
  document.documentElement.lang = language;
  document.title = `${text.title} — ZURA`;
  root.innerHTML = `${renderHeader(language).replaceAll('href="#', 'href="/#')}<main id="main-content" class="clip-page shell"><p class="clip-eyebrow">${text.draft}</p><h1>${text.title}</h1><p class="clip-intro">${text.intro}</p><label class="clip-search" for="clip-search">${text.search}<input type="search" id="clip-search" value="${esc(query)}" autocomplete="off" /></label><p role="status" aria-live="polite" data-clip-count></p><section class="clip-grid" data-clip-grid aria-label="${text.title}"></section><section class="clip-licence"><h2>${text.licence}</h2><p>${esc(catalog.licence?.[language] ?? text.pending)}</p></section><section class="clip-signup"><h2>${text.signup}</h2><form id="clip-interest"><label for="clip-email">${text.email}</label><input id="clip-email" name="email" type="email" autocomplete="email" maxlength="254" required /><label class="clip-consent"><input name="consent" type="checkbox" required />${text.consent}</label><button type="submit" ${signupEnabled && getSupabase() ? "" : "disabled"}>${text.send}</button><p role="status" data-signup-status>${signupEnabled && getSupabase() ? "" : text.offline}</p></form></section></main>${renderFooter(language)}`;
  paintGrid();
  root.querySelector("#language-toggle")?.addEventListener("click", () => { language = language === "ka" ? "en" : "ka"; storeLanguage(language); render(); });
  root.querySelector<HTMLInputElement>("#clip-search")!.addEventListener("input", event => { query = (event.target as HTMLInputElement).value; paintGrid(); });
  root.querySelector<HTMLFormElement>("#clip-interest")!.addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const status = form.querySelector<HTMLElement>("[data-signup-status]")!;
    const client = signupEnabled ? getSupabase() : null;
    if (!client) { status.textContent = text.offline; return; }
    const values = new FormData(form), email = String(values.get("email") ?? "").trim().toLowerCase();
    if (!validInterest(email, values.get("consent") === "on")) { status.textContent = text.invalid; return; }
    const button = form.querySelector<HTMLButtonElement>("button")!;
    button.disabled = true;
    status.textContent = text.sending;
    try {
      const { error } = await client.functions.invoke("clip-interest", { body: { email, language, consent: true } });
      if (error) throw error;
      status.textContent = text.success;
      form.reset();
    } catch { status.textContent = text.error; }
    finally { button.disabled = false; }
  });
}
render();
