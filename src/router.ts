export type Route =
  | { name: "home"; anchor: string | null }
  | { name: "song"; slug: string }
  | { name: "admin-preview"; slug: string }
  | { name: "karaoke" }
  | { name: "admin" };

export function parseRoute(hash: string): Route {
  const previewMatch = hash.match(/^#\/admin\/songs\/([^/?#]+)\/preview(?:[?#].*)?$/);
  if (previewMatch) {
    try {
      return { name: "admin-preview", slug: decodeURIComponent(previewMatch[1]) };
    } catch {
      return { name: "admin-preview", slug: "" };
    }
  }
  if (hash === "#/admin" || hash.startsWith("#/admin?")) return { name: "admin" };
  const songPrefix = "#/song/";
  if (hash.startsWith(songPrefix)) {
    const encodedSlug = hash.slice(songPrefix.length).split(/[?#]/, 1)[0];
    try {
      return { name: "song", slug: decodeURIComponent(encodedSlug) };
    } catch {
      return { name: "song", slug: "" };
    }
  }

  return { name: "home", anchor: hash.startsWith("#") ? hash.slice(1) || null : null };
}

/** Crawlable address of a song page: /song/<slug>/ (a real file, not a # route). */
export function songPath(slug: string): string {
  return `/song/${encodeURIComponent(slug)}/`;
}

/** The slug of a /song/<slug>/ path, "" when the slug cannot be decoded, null for any other path. */
export function songSlugFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/song\/([^/]+)\/?$/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return "";
  }
}

/** Where an old #/song/<slug> address on the home page now lives, or null when it is not one. */
export function legacySongPath(pathname: string, hash: string): string | null {
  if (pathname !== "/" && pathname !== "" && pathname !== "/index.html") return null;
  const route = parseRoute(hash);
  return route.name === "song" && route.slug ? songPath(route.slug) : null;
}

/** Route for the whole address: a /song/<slug>/ path wins over its hash, except admin hashes. */
export function parseLocation(pathname: string, hash: string): Route {
  const slug = songSlugFromPath(pathname);
  const hashRoute = parseRoute(hash);
  if (/^\/karaoke\/?$/.test(pathname) && hashRoute.name !== "admin" && hashRoute.name !== "admin-preview") return { name: "karaoke" };
  if (slug === null || hashRoute.name === "admin" || hashRoute.name === "admin-preview") return hashRoute;
  return { name: "song", slug };
}
