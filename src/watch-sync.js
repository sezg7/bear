function isVideoUrl(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && /\.(mp4|webm|ogv|ogg)$/i.test(url.pathname);
  } catch {
    return false;
  }
}

export function bindWatchSync(video, api, onStatus = () => {}) {
  let applyingRemote = false;
  let lastTimeUpdate = 0;
  let lastAppliedUpdate = 0;
  let suppressEventsUntil = 0;

  function publish() {
    if (applyingRemote || Date.now() < suppressEventsUntil || !video.src) return;
    const url = video.currentSrc || video.src;
    if (!isVideoUrl(url)) return;
    api.setWatchState({
      url,
      title: url.split("/").pop()?.split("?")[0] || "Ortak video",
      playing: !video.paused,
      currentTime: Number.isFinite(video.currentTime) ? video.currentTime : 0
    });
  }

  async function applyRemote(state) {
    if (!state || state.updatedAt <= lastAppliedUpdate) return;
    lastAppliedUpdate = state.updatedAt;
    applyingRemote = true;
    try {
      if (state.url && isVideoUrl(state.url) && video.src !== state.url) {
        video.src = state.url;
        video.load();
      } else if (!state.url && video.src) {
        video.removeAttribute("src");
        video.load();
      }

      const seek = () => {
        if (Number.isFinite(state.currentTime) && Math.abs(video.currentTime - state.currentTime) > 2) {
          try { video.currentTime = state.currentTime; } catch { /* Metadata may not be ready yet. */ }
        }
      };
      if (video.readyState >= 1) seek();
      else if (state.url) video.addEventListener("loadedmetadata", seek, { once: true });

      if (state.playing && state.url) {
        await video.play();
        onStatus("Oda ile eşitlendi.");
      } else {
        video.pause();
        onStatus(state.url ? "Oda duraklatıldı." : "Henüz ortak video seçilmedi.");
      }
    } catch {
      onStatus("Eşitleme alındı; tarayıcı oynatmayı başlatmak için dokunmanı isteyebilir.");
    } finally {
      applyingRemote = false;
      suppressEventsUntil = Date.now() + 300;
    }
  }

  const unsubscribe = api.subscribe((snapshot, event) => {
    if (event?.type === "watch" && event.sourceId === api.clientId) return;
    if (!event?.external && event?.type !== "watch") return;
    if (snapshot.watchState?.sourceId !== api.clientId) void applyRemote(snapshot.watchState);
  });

  const onPlay = publish;
  const onPause = publish;
  const onSeeked = publish;
  const onTimeUpdate = () => {
    const now = Date.now();
    if (now - lastTimeUpdate > 2200 && !video.paused) {
      lastTimeUpdate = now;
      publish();
    }
  };
  video.addEventListener("play", onPlay);
  video.addEventListener("pause", onPause);
  video.addEventListener("seeked", onSeeked);
  video.addEventListener("timeupdate", onTimeUpdate);

  const initial = api.getSnapshot().watchState;
  if (initial?.url && isVideoUrl(initial.url)) {
    video.src = initial.url;
    video.addEventListener("loadedmetadata", () => {
      if (Number.isFinite(initial.currentTime)) video.currentTime = initial.currentTime;
    }, { once: true });
    onStatus("Bu tarayıcıdaki oda konumu yüklendi.");
  }

  return () => {
    unsubscribe();
    video.removeEventListener("play", onPlay);
    video.removeEventListener("pause", onPause);
    video.removeEventListener("seeked", onSeeked);
    video.removeEventListener("timeupdate", onTimeUpdate);
  };
}
