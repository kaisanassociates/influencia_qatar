export type VideoSource = "youtube" | "vimeo" | "instagram" | "facebook";
export interface ParsedVideo { source: VideoSource; id: string; embedUrl: string; thumbnail: string | null; watchUrl: string }

const YT_ID = /^[A-Za-z0-9_-]{11}$/;

/** Accepts supported public video links and returns a provider-specific embed URL. */
export function parseVideoUrl(raw: string): ParsedVideo | null {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.toLowerCase().replace(/^www\.|^m\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (u.pathname === "/watch") id = u.searchParams.get("v");
    else { const m = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/?]+)/); id = m?.[1] ?? null; }
  }
  if (id && YT_ID.test(id)) return { source: "youtube", id, embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0&autoplay=1`, thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, watchUrl: `https://www.youtube.com/watch?v=${id}` };
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const m = u.pathname.match(/(?:video\/)?(\d{5,12})(?:\/|$)/);
    if (m) return { source: "vimeo", id: m[1], embedUrl: `https://player.vimeo.com/video/${m[1]}?autoplay=1&dnt=1`, thumbnail: null, watchUrl: `https://vimeo.com/${m[1]}` };
  }
  if (host === "instagram.com") {
    const m = u.pathname.match(/^\/(p|reel|reels|tv)\/([A-Za-z0-9_-]{5,})\/?$/);
    if (m) {
      const type = m[1] === "reels" ? "reel" : m[1];
      const watchUrl = `https://www.instagram.com/${type}/${m[2]}/`;
      return { source: "instagram", id: m[2], embedUrl: `https://www.instagram.com/${type}/${m[2]}/embed/`, thumbnail: null, watchUrl };
    }
  }
  if (host === "facebook.com" || host === "fb.watch") {
    const path = u.pathname;
    let watchUrl: string | null = null;
    if (host === "fb.watch") {
      const m = path.match(/^\/([A-Za-z0-9_-]{5,})\/?$/);
      if (m) watchUrl = `https://fb.watch/${m[1]}/`;
    } else if (/^\/watch\/?$/.test(path)) {
      const videoId = u.searchParams.get("v");
      if (videoId && /^\d{5,30}$/.test(videoId)) watchUrl = `https://www.facebook.com/watch/?v=${videoId}`;
    } else if (/^\/(?:reel|reels|videos|share\/[vr])\/[A-Za-z0-9._-]{5,}\/?$/.test(path)) {
      watchUrl = `https://www.facebook.com${path.endsWith("/") ? path : `${path}/`}`;
    } else if (/^\/[^/]+\/videos\/\d{5,30}\/?$/.test(path)) {
      watchUrl = `https://www.facebook.com${path.endsWith("/") ? path : `${path}/`}`;
    } else if (path === "/video.php") {
      const videoId = u.searchParams.get("v");
      if (videoId && /^\d{5,30}$/.test(videoId)) watchUrl = `https://www.facebook.com/video.php?v=${videoId}`;
    }
    if (watchUrl) {
      const id = watchUrl.match(/(?:[?&]v=|\/)([A-Za-z0-9._-]+)\/?(?:[?&].*)?$/)?.[1] ?? watchUrl;
      return {
        source: "facebook",
        id,
        embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(watchUrl)}&show_text=0&width=500`,
        thumbnail: null,
        watchUrl,
      };
    }
  }
  return null;
}
