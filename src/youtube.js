const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"]);

export function parseYouTubeVideoUrl(value) {
  const input = String(value ?? "").trim();
  if (!input || input.length > 2048) return null;

  let url;
  try {
    url = new URL(input);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;

  let id = "";
  if (url.hostname === "youtu.be") {
    id = url.pathname.split("/").filter(Boolean)[0] ?? "";
  } else if (YOUTUBE_HOSTS.has(url.hostname)) {
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts[0] === "shorts" || parts[0] === "playlist") return null;
    if (url.pathname === "/watch") id = url.searchParams.get("v") ?? "";
    else if (["embed", "live"].includes(parts[0])) id = parts[1] ?? "";
  }

  return VIDEO_ID.test(id) ? id : null;
}

export function youtubeEmbedUrl(videoId) {
  if (!VIDEO_ID.test(String(videoId))) throw new Error("YouTube video kimliği geçersiz.");
  return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1&playsinline=1&iv_load_policy=3`;
}
