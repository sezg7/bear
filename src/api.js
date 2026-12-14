const STORAGE_KEY = "bear.social.demo.v1";
const ROOM_DEFAULTS = [
  { id: "general", name: "genel", description: "Günün içinden, sakince." },
  { id: "music", name: "müzik", description: "Dinlediklerini ve keşiflerini paylaş." },
  { id: "games", name: "oyunlar", description: "Küçük molalar ve yeni rekorlar." }
];

function makeId() {
  return globalThis.crypto?.randomUUID?.() ?? `bear-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function normalizeNickname(value) {
  const nickname = String(value ?? "").normalize("NFKC").trim();
  if (!/^[\p{L}\p{N}_-]{2,24}$/u.test(nickname)) {
    throw new Error("Takma ad 2–24 karakter olmalı; harf, sayı, _ veya - kullan.");
  }
  return { nickname, normalized: nickname.toLocaleLowerCase("tr-TR") };
}

function initialState() {
  return {
    version: 1,
    _event: { type: "seed", sourceId: "" },
    currentUserId: null,
    users: [],
    demoPeople: [
      { id: "demo-lina", nickname: "Lina", normalizedNickname: "lina", bio: "Bir fincan çay ve sakin listeler.", avatar: "", demo: true },
      { id: "demo-mert", nickname: "Mert", normalizedNickname: "mert", bio: "Oyun aralarında kısa yürüyüşler.", avatar: "", demo: true }
    ],
    rooms: ROOM_DEFAULTS,
    chats: {
      general: [{ id: "hello-lina", authorId: "demo-lina", author: "Lina", text: "Hoş geldin. Bugün nasıl gidiyor?", createdAt: "2026-01-18T10:00:00.000Z" }],
      music: [],
      games: []
    },
    posts: [
      {
        id: "welcome-lina",
        authorId: "demo-lina",
        author: "Lina",
        text: "Bugün kendime acele etmeden bir kahve yapmayı hatırlattım. Senin küçük molan ne?",
        tag: "Günlük",
        createdAt: "2026-01-18T09:30:00.000Z",
        image: "",
        videoId: "",
        likedBy: [],
        comments: []
      },
      {
        id: "welcome-mert",
        authorId: "demo-mert",
        author: "Mert",
        text: "Yeni bir şey öğrenmek için her gün biraz alan bırakıyorum. Küçük adımlar da adım.",
        tag: "Düşünce",
        createdAt: "2026-01-17T15:10:00.000Z",
        image: "",
        videoId: "",
        likedBy: [],
        comments: []
      }
    ],
    savedPostIds: [],
    savedVideoIds: [],
    theme: "light",
    watchState: { url: "", title: "", playing: false, currentTime: 0, updatedAt: 0, sourceId: "" },
    scores: { best2048: 0, bestMemory: null }
  };
}

function copy(value) {
  return JSON.parse(JSON.stringify(value));
}

export function createLocalApi(storage = globalThis.localStorage) {
  if (!storage) throw new Error("Yerel depolama bu tarayıcıda kullanılamıyor.");

  const clientId = makeId();
  const listeners = new Set();
  const channel = typeof window !== "undefined" && typeof BroadcastChannel === "function"
    ? new BroadcastChannel("bear-social-demo")
    : null;

  function read() {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) {
      const state = initialState();
      storage.setItem(STORAGE_KEY, JSON.stringify(state));
      return state;
    }
    const state = JSON.parse(raw);
    if (!state || state.version !== 1 || !Array.isArray(state.users) || !Array.isArray(state.posts)) {
      throw new Error("Bear yerel verisi okunamadı. Tarayıcı verilerini temizleyip yeniden deneyebilirsin.");
    }
    return state;
  }

  function emit(state, event) {
    for (const listener of listeners) listener(copy(state), event);
  }

  function commit(type, update) {
    const state = read();
    const result = update(state);
    state._event = { type, sourceId: clientId, updatedAt: Date.now() };
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    const event = { type, sourceId: clientId };
    channel?.postMessage(event);
    emit(state, event);
    return result;
  }

  function currentUser(state) {
    return state.users.find(user => user.id === state.currentUserId) ?? null;
  }

  function requireUser(state) {
    const user = currentUser(state);
    if (!user) throw new Error("Bu işlem için önce takma adınla katıl.");
    return user;
  }

  function findPerson(state, id) {
    return state.users.find(user => user.id === id) ?? state.demoPeople.find(user => user.id === id) ?? null;
  }

  function getSnapshot() {
    const state = read();
    return { ...state, currentUser: currentUser(state), people: [...state.demoPeople, ...state.users].map(copy) };
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  channel?.addEventListener("message", event => {
    if (event.data?.sourceId !== clientId) emit(read(), { ...event.data, external: true });
  });

  if (typeof window !== "undefined") {
    window.addEventListener("storage", event => {
      if (event.key === STORAGE_KEY && event.newValue) {
        const state = read();
        emit(state, { ...(state._event ?? {}), external: true });
      }
    });
  }

  return {
    clientId,
    getSnapshot,
    subscribe,
    register(rawNickname) {
      const { nickname, normalized } = normalizeNickname(rawNickname);
      return commit("account", state => {
        if (state.users.some(user => user.normalizedNickname === normalized)) {
          throw new Error("Bu takma ad bu tarayıcıda zaten kayıtlı.");
        }
        const user = {
          id: makeId(),
          nickname,
          normalizedNickname: normalized,
          bio: "",
          avatar: "",
          createdAt: new Date().toISOString()
        };
        state.users.push(user);
        state.currentUserId = user.id;
        return copy(user);
      });
    },
    login(rawNickname) {
      const { normalized } = normalizeNickname(rawNickname);
      return commit("account", state => {
        const user = state.users.find(item => item.normalizedNickname === normalized);
        if (!user) throw new Error("Bu takma adla yerel bir hesap bulunamadı. Yeni hesap oluşturabilirsin.");
        state.currentUserId = user.id;
        return copy(user);
      });
    },
    logout() {
      commit("account", state => { state.currentUserId = null; });
    },
    updateProfile({ nickname: rawNickname, bio, avatar }) {
      const { nickname, normalized } = normalizeNickname(rawNickname);
      return commit("profile", state => {
        const user = requireUser(state);
        if (state.users.some(item => item.id !== user.id && item.normalizedNickname === normalized)) {
          throw new Error("Bu takma ad başka bir yerel hesapta kullanılıyor.");
        }
        if (avatar && !/^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(avatar)) {
          throw new Error("Profil görseli geçerli bir görsel dosyası olmalı.");
        }
        user.nickname = nickname;
        user.normalizedNickname = normalized;
        user.bio = String(bio ?? "").trim().slice(0, 180);
        if (avatar !== undefined) user.avatar = avatar;
      });
    },
    createPost({ text, image = "", videoId = "", tag = "Günlük" }) {
      return commit("feed", state => {
        const user = requireUser(state);
        const body = String(text ?? "").trim().slice(0, 600);
        if (!body && !image && !videoId) throw new Error("Gönderiye bir not, görsel veya video ekle.");
        if (image && !/^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(image)) {
          throw new Error("Yalnızca PNG, JPEG, WebP veya GIF görselleri eklenebilir.");
        }
        if (videoId && !/^[A-Za-z0-9_-]{11}$/.test(videoId)) throw new Error("YouTube video kimliği geçersiz.");
        const post = {
          id: makeId(),
          authorId: user.id,
          author: user.nickname,
          text: body,
          tag: String(tag).slice(0, 24),
          createdAt: new Date().toISOString(),
          image,
          videoId,
          likedBy: [],
          comments: []
        };
        state.posts.unshift(post);
        return copy(post);
      });
    },
    toggleLike(postId) {
      return commit("feed", state => {
        const user = requireUser(state);
        const post = state.posts.find(item => item.id === postId);
        if (!post) throw new Error("Bu gönderi artık bulunamadı.");
        post.likedBy ??= [];
        post.likedBy = post.likedBy.includes(user.id)
          ? post.likedBy.filter(id => id !== user.id)
          : [...post.likedBy, user.id];
      });
    },
    toggleSave(postId) {
      return commit("feed", state => {
        requireUser(state);
        state.savedPostIds ??= [];
        state.savedPostIds = state.savedPostIds.includes(postId)
          ? state.savedPostIds.filter(id => id !== postId)
          : [...state.savedPostIds, postId];
      });
    },
    addComment(postId, text) {
      const body = String(text ?? "").trim().slice(0, 240);
      if (!body) throw new Error("Yorum boş olamaz.");
      return commit("feed", state => {
        const user = requireUser(state);
        const post = state.posts.find(item => item.id === postId);
        if (!post) throw new Error("Bu gönderi artık bulunamadı.");
        post.comments ??= [];
        post.comments.push({ id: makeId(), authorId: user.id, author: user.nickname, text: body, createdAt: new Date().toISOString() });
      });
    },
    sendMessage(roomId, text) {
      const body = String(text ?? "").trim().slice(0, 500);
      if (!body) throw new Error("Mesaj boş olamaz.");
      return commit("chat", state => {
        const user = requireUser(state);
        const room = state.rooms.find(item => item.id === roomId) ?? state.conversations?.[roomId];
        if (!room) throw new Error("Bu sohbet odası bulunamadı.");
        state.chats[roomId] ??= [];
        state.chats[roomId].push({ id: makeId(), authorId: user.id, author: user.nickname, text: body, createdAt: new Date().toISOString() });
      });
    },
    createRoom(name) {
      const title = String(name ?? "").trim().replace(/^#/, "").slice(0, 24);
      if (!/^[\p{L}\p{N} _-]{2,24}$/u.test(title)) throw new Error("Oda adı 2–24 karakter olmalı.");
      const idPart = title.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("en").replace(/[^a-z0-9_-]+/g, "-");
      return commit("chat", state => {
        requireUser(state);
        if (state.rooms.some(room => room.name.toLocaleLowerCase("tr-TR") === title.toLocaleLowerCase("tr-TR"))) {
          throw new Error("Bu isimde bir oda zaten var.");
        }
        const room = { id: `room-${idPart}-${makeId().slice(-5)}`, name: title, description: "Yeni bir ortak sohbet alanı." };
        state.rooms.push(room);
        state.chats[room.id] = [];
        return copy(room);
      });
    },
    startDirectMessage(rawNickname) {
      const { nickname, normalized } = normalizeNickname(rawNickname);
      return commit("chat", state => {
        const user = requireUser(state);
        let other = [...state.users, ...state.demoPeople].find(person => person.normalizedNickname === normalized);
        if (!other) {
          other = { id: `local-${makeId()}`, nickname, normalizedNickname: normalized, bio: "", avatar: "", demo: true };
          state.demoPeople.push(other);
        }
        if (other.id === user.id) throw new Error("Kendine doğrudan mesaj gönderemezsin.");
        state.conversations ??= {};
        const id = `dm-${[user.id, other.id].sort().join("-")}`;
        state.conversations[id] ??= { id, name: other.nickname, peerId: other.id, description: "Özel sohbet · yalnızca bu tarayıcıda" };
        state.chats[id] ??= [];
        return id;
      });
    },
    setWatchState(patch) {
      return commit("watch", state => {
        const next = { ...state.watchState, ...patch };
        if (next.url && !/^https?:\/\//i.test(next.url)) throw new Error("İzleme odası yalnızca http(s) video bağlantısı kabul eder.");
        state.watchState = { ...next, sourceId: clientId, updatedAt: Math.max(Date.now(), state.watchState.updatedAt + 1) };
      });
    },
    saveVideo(videoId) {
      if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) throw new Error("YouTube video kimliği geçersiz.");
      commit("videos", state => {
        state.savedVideoIds ??= [];
        if (!state.savedVideoIds.includes(videoId)) state.savedVideoIds.unshift(videoId);
      });
    },
    removeVideo(videoId) {
      commit("videos", state => { state.savedVideoIds = (state.savedVideoIds ?? []).filter(id => id !== videoId); });
    },
    setTheme(theme) {
      if (!["light", "dark"].includes(theme)) throw new Error("Tema seçimi geçersiz.");
      commit("theme", state => { state.theme = theme; });
    },
    saveScore(game, score) {
      commit("score", state => {
        state.scores ??= {};
        state.scores[game] = Math.max(Number(state.scores[game] ?? 0), Number(score) || 0);
      });
    }
  };
}
