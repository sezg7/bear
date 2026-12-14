import { createLocalApi } from "./api.js";
import { parseYouTubeVideoUrl, youtubeEmbedUrl } from "./youtube.js";
import { bindWatchSync } from "./watch-sync.js";
import { createAmbientPlayer } from "./music.js";

const root = document.querySelector("#view-root");
const toastElement = document.querySelector("#toast");
const api = createLocalApi();
const ICONS = { feed: "◉", chat: "☏", watch: "▣", games: "▦", youtube: "▷" };
let snapshot = api.getSnapshot();
let activeTab = "feed";
let activeChat = "general";
let feedFilter = "Tümü";
let feedSearch = "";
let pendingImage = "";
let selectedVideo = "";
let toastTimer;
let watchCleanup;
let screenStream;
let game2048 = newGame2048();
let memory = newMemory();
let memoryTimer;
const expandedComments = new Set();
const ambient = createAmbientPlayer(updateMusicUi);

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function avatarMarkup(person, size = "") {
  const name = person?.nickname ?? person?.author ?? "Bear";
  const image = person?.avatar;
  if (image && /^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(image)) {
    return `<img class="avatar ${size}" src="${escapeHtml(image)}" alt="" />`;
  }
  const initial = [...name.trim()][0]?.toLocaleUpperCase("tr-TR") ?? "B";
  return `<span class="avatar ${size}" aria-hidden="true">${escapeHtml(initial)}</span>`;
}

function notify(message, type = "info") {
  toastElement.textContent = message;
  toastElement.dataset.type = type;
  toastElement.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastElement.classList.remove("is-visible"), 3200);
}

function formatTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const age = Date.now() - date.getTime();
  if (age >= 0 && age < 60_000) return "az önce";
  if (age >= 60_000 && age < 3_600_000) return `${Math.floor(age / 60_000)} dk önce`;
  return new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(date);
}

function requireMember() {
  if (snapshot.currentUser) return true;
  activeTab = "profile";
  render();
  notify("Devam etmek için takma adınla katıl.", "info");
  return false;
}

function renderAuthCard() {
  if (snapshot.currentUser) return "";
  return `
    <section class="auth-card" aria-labelledby="join-title">
      <div class="auth-copy">
        <span class="eyebrow">Önce kendine bir yer aç</span>
        <h2 id="join-title">Burada acele yok.</h2>
        <p>Bu prototipte takma adınla katılabilir veya bu tarayıcıda oluşturduğun profiline dönebilirsin.</p>
        <p class="quiet-note">Yerel demo: şifre veya e-posta alınmaz. Profilin ve paylaşımların yalnızca bu tarayıcıda saklanır.</p>
      </div>
      <form id="auth-form" class="auth-form">
        <label for="auth-nickname">Takma ad</label>
        <input id="auth-nickname" name="nickname" minlength="2" maxlength="24" autocomplete="nickname" required placeholder="Örn. Deniz" />
        <div class="button-row">
          <button class="button button-primary" type="submit" value="register">Katıl</button>
          <button class="button button-soft" type="submit" value="login">Giriş yap</button>
        </div>
      </form>
    </section>`;
}

function renderPost(post) {
  const user = snapshot.currentUser;
  const liked = Boolean(user && post.likedBy?.includes(user.id));
  const saved = Boolean(user && snapshot.savedPostIds?.includes(post.id));
  const commentsOpen = expandedComments.has(post.id);
  const comments = (post.comments ?? []).map(comment => `
    <div class="comment-line">
      <strong>${escapeHtml(comment.author)}</strong>
      <span>${escapeHtml(comment.text)}</span>
    </div>`).join("");
  const video = post.videoId ? `
    <button class="video-share-card" type="button" data-action="open-video" data-video-id="${escapeHtml(post.videoId)}">
      <span class="video-play" aria-hidden="true">▶</span>
      <span><strong>Bir video paylaşıldı</strong><small>Reklamsız önizleme alanında aç</small></span>
    </button>` : "";

  return `
    <article class="post-card">
      <div class="post-heading">
        ${avatarMarkup({ nickname: post.author, avatar: post.authorAvatar })}
        <div class="post-author"><strong>${escapeHtml(post.author)}</strong><span>${escapeHtml(formatTime(post.createdAt))}</span></div>
        <span class="tag">${escapeHtml(post.tag || "Günlük")}</span>
      </div>
      ${post.text ? `<p class="post-text">${escapeHtml(post.text)}</p>` : ""}
      ${post.image ? `<img class="post-image" src="${escapeHtml(post.image)}" alt=" ${escapeHtml(post.author)} tarafından paylaşılan görsel" loading="lazy" />` : ""}
      ${video}
      <div class="post-actions">
        <button class="text-action ${liked ? "is-liked" : ""}" type="button" data-action="like" data-post-id="${escapeHtml(post.id)}" aria-pressed="${liked}">
          <span aria-hidden="true">${liked ? "♥" : "♡"}</span> Beğen <span class="action-count">${post.likedBy?.length ?? 0}</span>
        </button>
        <button class="text-action" type="button" data-action="comments" data-post-id="${escapeHtml(post.id)}" aria-expanded="${commentsOpen}">
          <span aria-hidden="true">◌</span> Yorum <span class="action-count">${post.comments?.length ?? 0}</span>
        </button>
        <button class="text-action ${saved ? "is-saved" : ""}" type="button" data-action="save" data-post-id="${escapeHtml(post.id)}" aria-pressed="${saved}">
          <span aria-hidden="true">${saved ? "◆" : "◇"}</span> ${saved ? "Kaydedildi" : "Kaydet"}
        </button>
      </div>
      ${commentsOpen ? `
        <div class="comments-area">
          ${comments || `<p class="empty-note">Henüz yorum yok. İlk notu sen bırak.</p>`}
          ${user ? `<form class="comment-form" data-comment-form="${escapeHtml(post.id)}"><label class="sr-only" for="comment-${escapeHtml(post.id)}">Yorum yaz</label><input id="comment-${escapeHtml(post.id)}" name="text" maxlength="240" required placeholder="Nazikçe sohbete katıl..." /><button class="button button-small" type="submit">Yorum yap</button></form>` : `<p class="empty-note">Yorum yapmak için <button class="inline-link" data-action="profile" type="button">takma adınla katıl</button>.</p>`}
        </div>` : ""}
    </article>`;
}

function renderFeed() {
  const filters = ["Tümü", "Günlük", "Düşünce", "Müzik", "Kaydedilenler"];
  const posts = snapshot.posts.filter(post => {
    const matchesFilter = feedFilter === "Tümü"
      || (feedFilter === "Kaydedilenler" ? snapshot.savedPostIds?.includes(post.id) : post.tag === feedFilter);
    const query = feedSearch.trim().toLocaleLowerCase("tr-TR");
    const matchesSearch = !query || `${post.author} ${post.text} ${post.tag}`.toLocaleLowerCase("tr-TR").includes(query);
    return matchesFilter && matchesSearch;
  });
  return `
    ${renderAuthCard()}
    <section class="page-intro">
      <div><span class="eyebrow">Biraz yavaşla</span><h2>Akışın, senin ritminde.</h2><p>Az gürültü, iyi sohbet, küçük molalar.</p></div>
      <span class="mood-mark" aria-hidden="true">☁</span>
    </section>
    <div class="content-grid">
      <div class="feed-column">
        ${snapshot.currentUser ? `
          <form id="post-form" class="composer card">
            <div class="composer-top">${avatarMarkup(snapshot.currentUser)}<label class="sr-only" for="post-text">Gönderi metni</label><textarea id="post-text" name="text" maxlength="600" placeholder="Aklından geçen küçük bir şey..." rows="3"></textarea></div>
            <div id="image-preview" class="image-preview ${pendingImage ? "" : "is-hidden"}">${pendingImage ? `<img src="${escapeHtml(pendingImage)}" alt="Gönderi görseli önizlemesi" />` : ""}<button type="button" class="inline-link" data-action="clear-image">Görseli kaldır</button></div>
            <div class="composer-bottom">
              <div class="composer-tools">
                <label class="file-button">＋ Görsel<input id="post-image" type="file" accept="image/png,image/jpeg,image/webp,image/gif" /></label>
                <select name="tag" aria-label="Gönderi konusu"><option>Günlük</option><option>Düşünce</option><option>Müzik</option></select>
                <span class="quiet-note">Görsel en fazla 1 MB</span>
              </div>
              <button class="button button-primary" type="submit">Paylaş <span aria-hidden="true">↗</span></button>
            </div>
          </form>` : ""}
        <div class="feed-controls">
          <div class="filter-row" aria-label="Akış filtreleri">${filters.map(filter => `<button class="filter-chip ${feedFilter === filter ? "is-selected" : ""}" type="button" data-action="filter" data-filter="${escapeHtml(filter)}" aria-pressed="${feedFilter === filter}">${escapeHtml(filter)}</button>`).join("")}</div>
          <label class="search-wrap"><span aria-hidden="true">⌕</span><span class="sr-only">Gönderilerde ara</span><input id="feed-search" type="search" value="${escapeHtml(feedSearch)}" placeholder="Ara..." /></label>
        </div>
        <div id="feed-list" class="post-list">${posts.length ? posts.map(renderPost).join("") : `<div class="empty-state card"><span aria-hidden="true">🌱</span><strong>Henüz burada bir şey yok.</strong><p>Filtreyi değiştir veya ilk paylaşımı sen yap.</p></div>`}</div>
      </div>
      <aside class="side-column">
        <section class="side-card card"><span class="eyebrow">Bear sözü</span><p class="side-quote">“Her şeyin hemen olması gerekmiyor.”</p><span class="quiet-note">Burası reklamsız, sakin bir demo alanı.</span></section>
        <section class="side-card card"><span class="eyebrow">Küçük keşifler</span>
          <button class="discovery-link" type="button" data-tab="watch"><span>▣</span><span><strong>Birlikte izle</strong><small>Oda konumunu eşitle</small></span><b>→</b></button>
          <button class="discovery-link" type="button" data-tab="games"><span>▦</span><span><strong>Bir mola ver</strong><small>Mini oyunlara göz at</small></span><b>→</b></button>
          <button class="discovery-link" type="button" data-tab="youtube"><span>▷</span><span><strong>Video aç</strong><small>Bağlantıyı güvenle doğrula</small></span><b>→</b></button>
        </section>
        ${snapshot.currentUser ? `<section class="side-card card"><span class="eyebrow">Senin alanın</span><div class="mini-profile">${avatarMarkup(snapshot.currentUser)}<div><strong>${escapeHtml(snapshot.currentUser.nickname)}</strong><small>Bu tarayıcıda kayıtlı profil</small></div></div><button class="button button-soft button-full" data-action="profile" type="button">Profili düzenle</button></section>` : ""}
      </aside>
    </div>`;
}

function renderChat() {
  const conversations = snapshot.conversations ?? {};
  const rooms = [...snapshot.rooms.map(room => ({ ...room, type: "room" })), ...Object.values(conversations).map(room => ({ ...room, type: "dm" }))];
  if (!rooms.some(room => room.id === activeChat)) activeChat = "general";
  const selected = rooms.find(room => room.id === activeChat) ?? rooms[0];
  const messages = snapshot.chats[activeChat] ?? [];
  return `
    <section class="page-intro compact-intro"><div><span class="eyebrow">Sohbet, sakin sakin</span><h2>Birlikte olmak yeter.</h2><p>Genel odalar ve bu tarayıcıya özel DM taslakları.</p></div><span class="mood-mark" aria-hidden="true">☕</span></section>
    <section class="chat-layout card">
      <aside class="chat-sidebar">
        <div class="chat-sidebar-heading"><strong>Odalar</strong><button class="icon-button" type="button" data-action="new-room" aria-label="Yeni oda oluştur">＋</button></div>
        <div class="room-list">${rooms.map(room => `<button type="button" class="room-link ${room.id === activeChat ? "is-active" : ""}" data-room-id="${escapeHtml(room.id)}"><span>${room.type === "dm" ? "↗" : "#"}</span><span>${escapeHtml(room.name)}</span>${room.type === "dm" ? `<small>özel</small>` : ""}</button>`).join("")}</div>
        <form id="dm-form" class="dm-form"><label for="dm-nickname">Takma ada DM başlat</label><div><input id="dm-nickname" name="nickname" required minlength="2" maxlength="24" placeholder="Örn. Lina" /><button class="button button-small" type="submit" aria-label="DM başlat">→</button></div></form>
        <p class="quiet-note">DM karşı tarafa gönderilmez; bu demo verisi cihazında kalır.</p>
      </aside>
      <div class="chat-main">
        <header class="chat-title"><div><span class="eyebrow">${selected?.type === "dm" ? "Özel sohbet" : "Genel oda"}</span><h3>${selected?.type === "dm" ? "↗ " : "#"}${escapeHtml(selected?.name ?? "genel")}</h3></div><span class="local-badge">● Yerel demo</span></header>
        <div class="message-list" id="message-list" aria-live="polite">
          ${messages.length ? messages.map(message => `<article class="message ${message.authorId === snapshot.currentUser?.id ? "own-message" : ""}"><div>${avatarMarkup({ nickname: message.author })}<strong>${escapeHtml(message.author)}</strong><time>${escapeHtml(formatTime(message.createdAt))}</time></div><p>${escapeHtml(message.text)}</p></article>`).join("") : `<div class="empty-state"><span aria-hidden="true">🍵</span><strong>Oda henüz sessiz.</strong><p>İlk mesajı bırakabilir veya yeni bir alan açabilirsin.</p></div>`}
        </div>
        ${snapshot.currentUser ? `<form id="chat-form" class="chat-composer" data-chat-id="${escapeHtml(activeChat)}"><label class="sr-only" for="chat-message">Mesaj yaz</label><input id="chat-message" name="text" maxlength="500" required placeholder="Nazikçe sohbete katıl..." /><button class="button button-primary" type="submit">Gönder ↗</button></form>` : `<div class="join-prompt">Mesaj göndermek için <button class="inline-link" data-action="profile" type="button">takma adınla katıl</button>.</div>`}
      </div>
    </section>`;
}

function renderWatch() {
  const watch = snapshot.watchState;
  return `
    <section class="page-intro compact-intro"><div><span class="eyebrow">Aynı ana, ayrı ekranlar</span><h2>Ortak izleme odası.</h2><p>Doğrudan MP4, WebM veya Ogg bağlantısı ekle. Oynatma, duraklatma ve konum yerel sekmeler arasında eşitlenir.</p></div><span class="mood-mark" aria-hidden="true">▣</span></section>
    <section class="watch-tools card">
      <form id="watch-url-form" class="watch-url-form"><label for="watch-url">Doğrudan video bağlantısı</label><div><input id="watch-url" name="url" type="url" required placeholder="https://ornek.org/video.mp4" /><button class="button button-primary" type="submit">Odaya ekle</button></div></form>
      <button class="button button-soft" type="button" data-action="screen-start">▣ Bu ekranı paylaş</button>
    </section>
    <div class="watch-grid">
      <section class="video-panel card">
        <video id="watch-video" controls playsinline preload="metadata" aria-label="Ortak izleme odası videosu"></video>
        ${watch.url || screenStream ? "" : `<div class="video-placeholder"><span aria-hidden="true">🐻</span><strong>Oda hazır olduğunda burada buluşuruz.</strong><small>MP4, WebM veya Ogg bağlantısı ekle.</small></div>`}
        <div id="watch-sync-status" class="sync-status" role="status">Bu sekmede oynat/duraklat/konum değişiklikleri yayınlanır.</div>
      </section>
      <aside class="watch-notice card"><span class="eyebrow">Birlikte izleme temeli</span><h3>Konum eşitleme açık</h3><p>URL ve oynatma konumu aynı uygulamanın açık sekmeleri arasında yerel olarak paylaşılır. Farklı cihazlardaki katılımcılar için gerçek zamanlı backend ve WebRTC sinyalleşmesi gerekir.</p><hr /><h3>Ekran paylaşımı</h3><p>Tarayıcı izniyle ekran önizlemesi bu cihazda açılır. Başka katılımcılara yayın bu backend'siz prototipte yapılmaz. Tarayıcı ekran paylaşımını güvenli bağlantıda desteklemelidir.</p><button class="button button-soft button-full" type="button" data-action="screen-stop" ${screenStream ? "" : "disabled"}>Paylaşımı durdur</button></aside>
    </div>`;
}

function renderGames() {
  const cells = game2048.grid.map((value, index) => `<div class="tile ${value ? `tile-${Math.min(value, 2048)}` : "tile-empty"}" role="gridcell" aria-label="${value || "boş"}">${value || ""}</div>`).join("");
  const memoryCards = memory.cards.map((value, index) => {
    const isRevealed = memory.open.includes(index) || memory.matched.includes(index);
    return `<button type="button" class="memory-card ${isRevealed ? "is-revealed" : ""} ${memory.matched.includes(index) ? "is-matched" : ""}" data-memory-index="${index}" aria-label="${isRevealed ? value : "Kapalı hafıza kartı"}" ${isRevealed || memory.open.length === 2 ? "disabled" : ""}>${isRevealed ? value : "?"}</button>`;
  }).join("");
  return `
    <section class="page-intro compact-intro"><div><span class="eyebrow">Ekrandan kısa bir mola</span><h2>Küçük oyunlar, büyük nefes.</h2><p>Ücretsiz, reklamsız ve cihazında çalışan mini oyunlar.</p></div><span class="mood-mark" aria-hidden="true">✦</span></section>
    <div class="games-grid">
      <section class="game-card card">
        <div class="game-heading"><div><span class="eyebrow">Birleştir ve ilerle</span><h3>2048</h3></div><span class="score-pill">Skor ${game2048.score} · Rekor ${snapshot.scores.best2048 ?? 0}</span></div>
        <p class="game-help">Aynı sayıları birleştir. Ok tuşlarını veya ekrandaki düğmeleri kullan.</p>
        <div class="board-2048" role="grid" aria-label="2048 oyun tahtası">${cells}</div>
        <div class="direction-pad" aria-label="Taşları hareket ettir"><button type="button" data-direction="up" aria-label="Yukarı">↑</button><div><button type="button" data-direction="left" aria-label="Sola">←</button><button type="button" data-direction="down" aria-label="Aşağı">↓</button><button type="button" data-direction="right" aria-label="Sağa">→</button></div></div>
        <button class="button button-soft button-full" type="button" data-action="reset-2048">Yeni oyun</button>
      </section>
      <section class="game-card card">
        <div class="game-heading"><div><span class="eyebrow">Kartları eşleştir</span><h3>Orman hafızası</h3></div><span class="score-pill">${memory.matched.length / 2} / ${memory.cards.length / 2} çift</span></div>
        <p class="game-help">Aynı iki sembolü bul. Eşleşenler açık kalır.</p>
        <div class="memory-grid">${memoryCards}</div>
        <button class="button button-soft button-full" type="button" data-action="reset-memory">Karıştır ve başla</button>
      </section>
    </div>`;
}

function renderYoutube() {
  const selected = selectedVideo;
  return `
    <section class="page-intro compact-intro"><div><span class="eyebrow">Daha az dikkat dağıtıcı</span><h2>Yalnızca seçtiğin video.</h2><p>YouTube URL'si doğrulanır; Shorts, oynatma listeleri ve başka alan adları reddedilir.</p></div><span class="mood-mark" aria-hidden="true">▷</span></section>
    <section class="youtube-form-card card">
      <form id="youtube-form"><label for="youtube-url">YouTube video bağlantısı</label><div><input id="youtube-url" name="url" type="url" required placeholder="https://www.youtube.com/watch?v=..." /><button class="button button-primary" type="submit">Videoyu aç</button></div><small>Güvenli gizlilik geliştirilmiş player kullanılır. YouTube, kendi arayüzünde bazı kontrolleri göstermeye devam edebilir.</small></form>
    </section>
    ${selected ? `<section class="youtube-player-card card"><div class="player-caption"><div><span class="eyebrow">Sadece video alanı</span><h3>Video hazır</h3></div><button class="text-action" data-action="save-video" data-video-id="${escapeHtml(selected)}" type="button">◇ Kaydet</button></div><div class="youtube-frame"><iframe src="${escapeHtml(youtubeEmbedUrl(selected))}" title="Seçilen YouTube videosu" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; encrypted-media; picture-in-picture; web-share" allowfullscreen></iframe></div><div class="player-actions"><a class="inline-link" href="https://www.youtube.com/watch?v=${escapeHtml(selected)}" target="_blank" rel="noopener noreferrer">YouTube'da aç ↗</a><button class="inline-link" data-action="share-video" data-video-id="${escapeHtml(selected)}" type="button">Akışta paylaş</button></div></section>` : ""}
    <section class="saved-videos card"><div class="game-heading"><div><span class="eyebrow">Kendi listen</span><h3>Kaydedilen videolar</h3></div><span class="score-pill">${(snapshot.savedVideoIds ?? []).length}</span></div>
      ${(snapshot.savedVideoIds ?? []).length ? `<div class="saved-video-list">${snapshot.savedVideoIds.map(id => `<div><button class="inline-link" type="button" data-action="select-video" data-video-id="${escapeHtml(id)}">▶ ${escapeHtml(id)}</button><button class="text-action" type="button" data-action="remove-video" data-video-id="${escapeHtml(id)}" aria-label="Videoyu kaydedilenlerden kaldır">Kaldır</button></div>`).join("")}</div>` : `<p class="empty-note">Bir videoyu açtıktan sonra kaydedebilirsin.</p>`}
    </section>`;
}

function renderProfile() {
  const user = snapshot.currentUser;
  if (!user) return `
    <section class="page-intro compact-intro"><div><span class="eyebrow">Bear'a hoş geldin</span><h2>Küçük bir alan aç.</h2><p>Bir takma ad seçerek yerel demo profili oluştur.</p></div><span class="mood-mark">🐻</span></section>
    ${renderAuthCard()}
    <p class="quiet-note profile-disclaimer">Bu üyelik akışı yalnızca prototip içindir; cihazlar arasında hesap veya veri aktarımı yapmaz.</p>`;
  const posts = snapshot.posts.filter(post => post.authorId === user.id);
  return `
    <section class="page-intro compact-intro"><div><span class="eyebrow">Kendi köşen</span><h2>Profilini düzenle.</h2><p>Burada paylaştıkların yalnızca bu tarayıcıda saklanır.</p></div><span class="mood-mark">☁</span></section>
    <div class="profile-layout">
      <form id="profile-form" class="profile-editor card">
        <div class="profile-preview">${avatarMarkup(user, "avatar-large")}<div><strong>${escapeHtml(user.nickname)}</strong><small>Bear üyesi</small></div></div>
        <label for="profile-nickname">Takma ad</label><input id="profile-nickname" name="nickname" minlength="2" maxlength="24" required value="${escapeHtml(user.nickname)}" />
        <label for="profile-bio">Kısa biyografi</label><textarea id="profile-bio" name="bio" maxlength="180" rows="3" placeholder="Kendinden biraz bahset...">${escapeHtml(user.bio)}</textarea>
        <label class="file-button avatar-upload">Profil görseli <input id="profile-avatar" type="file" accept="image/png,image/jpeg,image/webp,image/gif" /></label>
        <small class="quiet-note">Görsel en fazla 1 MB. Profil parolası veya e-postası bu demoda istenmez.</small>
        <button class="button button-primary" type="submit">Profili kaydet</button>
        <button class="button button-soft" type="button" data-action="logout">Bu tarayıcıdan çıkış yap</button>
      </form>
      <section class="profile-posts"><div class="game-heading"><div><span class="eyebrow">Senin paylaşımların</span><h3>Gönderiler</h3></div><span class="score-pill">${posts.length}</span></div>
        ${posts.length ? posts.map(renderPost).join("") : `<div class="empty-state card"><span aria-hidden="true">✎</span><strong>Henüz paylaşımın yok.</strong><p>Akışta ilk notunu bırakabilirsin.</p><button class="button button-soft" data-tab="feed" type="button">Akışa git</button></div>`}
      </section>
    </div>`;
}

function render() {
  snapshot = api.getSnapshot();
  document.body.dataset.theme = snapshot.theme ?? "light";
  document.querySelector("#header-name").textContent = snapshot.currentUser?.nickname ?? "Katıl";
  document.querySelector("#header-avatar").outerHTML = avatarMarkup(snapshot.currentUser ?? { nickname: "B" }, "avatar-small").replace('class="avatar', 'id="header-avatar" class="avatar');
  const themeToggle = document.querySelector("#theme-toggle");
  themeToggle.textContent = snapshot.theme === "dark" ? "☼" : "☾";
  themeToggle.setAttribute("aria-label", snapshot.theme === "dark" ? "Açık temaya geç" : "Koyu temaya geç");
  document.querySelectorAll(".primary-nav [data-tab]").forEach(button => {
    const active = button.dataset.tab === activeTab;
    button.classList.toggle("is-active", active);
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  if (watchCleanup) {
    watchCleanup();
    watchCleanup = undefined;
  }
  if (activeTab === "feed") root.innerHTML = renderFeed();
  else if (activeTab === "chat") root.innerHTML = renderChat();
  else if (activeTab === "watch") root.innerHTML = renderWatch();
  else if (activeTab === "games") root.innerHTML = renderGames();
  else if (activeTab === "youtube") root.innerHTML = renderYoutube();
  else root.innerHTML = renderProfile();

  if (activeTab === "watch") {
    const video = document.querySelector("#watch-video");
    watchCleanup = bindWatchSync(video, api, message => {
      const status = document.querySelector("#watch-sync-status");
      if (status) status.textContent = message;
    });
    if (screenStream) {
      video.srcObject = screenStream;
      video.play().catch(() => {});
    }
  }
  updateMusicUi(ambient.getState());
}

function updateMusicUi(state) {
  const names = { rain: "Sessiz bir köşe", focus: "Yumuşak odak", dusk: "Alacakaranlık" };
  const title = document.querySelector("#music-title");
  const status = document.querySelector("#music-status");
  const button = document.querySelector("#music-toggle");
  if (!title || !status || !button) return;
  title.textContent = names[state.mode] ?? "Sessiz bir köşe";
  status.textContent = state.playing ? `${state.label} · cihazında üretiliyor` : "Cihazında üretilen ambient ses";
  button.setAttribute("aria-pressed", String(state.playing));
  button.innerHTML = `${state.playing ? "Ⅱ" : "▶"} <span>${state.playing ? "Duraklat" : "Dinle"}</span>`;
  const select = document.querySelector("#music-mood");
  if (select) select.value = state.mode;
}

function updateWatchStatus(message) {
  const status = document.querySelector("#watch-sync-status");
  if (status) status.textContent = message;
}

api.subscribe((next, event) => {
  snapshot = next;
  if (event?.type === "watch") {
    return;
  }
  render();
});

document.addEventListener("click", event => {
  const tabButton = event.target.closest("[data-tab]");
  if (tabButton) {
    activeTab = tabButton.dataset.tab;
    render();
    return;
  }
  const roomButton = event.target.closest("[data-room-id]");
  if (roomButton) {
    activeChat = roomButton.dataset.roomId;
    render();
    return;
  }
  const directionButton = event.target.closest("[data-direction]");
  if (directionButton) {
    move2048(directionButton.dataset.direction);
    return;
  }
  const memoryButton = event.target.closest("[data-memory-index]");
  if (memoryButton) {
    flipMemory(Number(memoryButton.dataset.memoryIndex));
    return;
  }

  const button = event.target.closest("[data-action]");
  if (!button) return;
  const { action, postId, videoId } = button.dataset;
  try {
    if (action === "profile") activeTab = "profile";
    else if (action === "logout") { api.logout(); activeTab = "feed"; }
    else if (action === "like") { if (!requireMember()) return; api.toggleLike(postId); }
    else if (action === "save") { if (!requireMember()) return; api.toggleSave(postId); }
    else if (action === "comments") {
      if (expandedComments.has(postId)) expandedComments.delete(postId);
      else expandedComments.add(postId);
    } else if (action === "filter") feedFilter = button.dataset.filter;
    else if (action === "clear-image") pendingImage = "";
    else if (action === "new-room") {
      if (!requireMember()) return;
      const name = window.prompt("Yeni oda adı (2–24 karakter):");
      if (name === null) return;
      const room = api.createRoom(name);
      activeChat = room.id;
      notify("Sohbet odası oluşturuldu.", "success");
    } else if (action === "screen-start") {
      startScreenShare();
      return;
    } else if (action === "screen-stop") {
      stopScreenShare();
      return;
    } else if (action === "reset-2048") game2048 = newGame2048();
    else if (action === "reset-memory") memory = newMemory();
    else if (action === "select-video" || action === "open-video") {
      selectedVideo = videoId;
      activeTab = "youtube";
    } else if (action === "save-video") {
      api.saveVideo(videoId);
      notify("Video kaydedildi.", "success");
    } else if (action === "remove-video") api.removeVideo(videoId);
    else if (action === "share-video") {
      if (!requireMember()) return;
      api.createPost({ text: "Sakin sakin izlemek için bir video bıraktım.", videoId, tag: "Müzik" });
      notify("Video akışta paylaşıldı.", "success");
      activeTab = "feed";
    }
    render();
  } catch (error) {
    notify(error.message, "error");
  }
});

document.addEventListener("submit", event => {
  event.preventDefault();
  const form = event.target;
  const data = new FormData(form);
  try {
    if (form.id === "auth-form") {
      const intent = event.submitter?.value ?? "register";
      if (intent === "login") api.login(data.get("nickname"));
      else api.register(data.get("nickname"));
      activeTab = "feed";
      notify(intent === "login" ? "Tekrar hoş geldin." : "Bear alanın hazır.", "success");
    } else if (form.id === "post-form") {
      if (!requireMember()) return;
      api.createPost({ text: data.get("text"), image: pendingImage, tag: data.get("tag") });
      pendingImage = "";
      notify("Gönderin akışta.", "success");
    } else if (form.matches("[data-comment-form]")) {
      api.addComment(form.dataset.commentForm, data.get("text"));
      expandedComments.add(form.dataset.commentForm);
    } else if (form.id === "chat-form") api.sendMessage(form.dataset.chatId, data.get("text"));
    else if (form.id === "dm-form") {
      activeChat = api.startDirectMessage(data.get("nickname"));
      notify("Özel sohbet bu tarayıcıda açıldı.", "info");
    } else if (form.id === "watch-url-form") {
      const url = new URL(String(data.get("url")).trim());
      if (!["http:", "https:"].includes(url.protocol) || !/\.(mp4|webm|ogv|ogg)$/i.test(url.pathname)) {
        throw new Error("Doğrudan .mp4, .webm veya .ogg video bağlantısı ekle.");
      }
      api.setWatchState({ url: url.href, title: url.pathname.split("/").pop(), currentTime: 0, playing: false });
      notify("Video oda için hazır.", "success");
    } else if (form.id === "youtube-form") {
      const id = parseYouTubeVideoUrl(data.get("url"));
      if (!id) throw new Error("Geçerli YouTube video bağlantısı ekle. Shorts ve oynatma listeleri desteklenmiyor.");
      selectedVideo = id;
      api.saveVideo(id);
      notify("Video bağlantısı doğrulandı.", "success");
    } else if (form.id === "profile-form") {
      const avatar = form.dataset.avatar ?? snapshot.currentUser.avatar ?? "";
      api.updateProfile({ nickname: data.get("nickname"), bio: data.get("bio"), avatar });
      notify("Profilin güncellendi.", "success");
    }
    render();
  } catch (error) {
    notify(error.message, "error");
  }
});

document.addEventListener("input", event => {
  if (event.target.id === "feed-search") {
    feedSearch = event.target.value;
    const list = document.querySelector("#feed-list");
    if (list) {
      const posts = snapshot.posts.filter(post => {
        const selected = feedFilter === "Tümü" || (feedFilter === "Kaydedilenler" ? snapshot.savedPostIds?.includes(post.id) : post.tag === feedFilter);
        const query = feedSearch.trim().toLocaleLowerCase("tr-TR");
        return selected && (!query || `${post.author} ${post.text} ${post.tag}`.toLocaleLowerCase("tr-TR").includes(query));
      });
      list.innerHTML = posts.length ? posts.map(renderPost).join("") : `<div class="empty-state card"><span>🌱</span><strong>Eşleşen bir gönderi yok.</strong></div>`;
    }
  }
});

document.addEventListener("change", async event => {
  const input = event.target;
  try {
    if (input.id === "post-image" || input.id === "profile-avatar") {
      const file = input.files?.[0];
      if (!file) return;
      if (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type) || file.size > 1_000_000) {
        throw new Error("PNG, JPEG, WebP veya GIF seç; dosya 1 MB'tan küçük olmalı.");
      }
      const image = await readAsDataUrl(file);
      if (input.id === "post-image") {
        pendingImage = image;
        const preview = document.querySelector("#image-preview");
        if (preview) {
          preview.classList.remove("is-hidden");
          preview.innerHTML = `<img src="${escapeHtml(image)}" alt="Gönderi görseli önizlemesi" /><button type="button" class="inline-link" data-action="clear-image">Görseli kaldır</button>`;
        }
      } else {
        document.querySelector("#profile-form").dataset.avatar = image;
        const preview = document.querySelector(".profile-preview");
        if (preview) preview.innerHTML = `${avatarMarkup({ nickname: snapshot.currentUser.nickname, avatar: image }, "avatar-large")}<div><strong>${escapeHtml(snapshot.currentUser.nickname)}</strong><small>Yeni profil görseli</small></div>`;
      }
    } else if (input.id === "music-mood") {
      ambient.setMode(input.value);
    } else if (input.id === "music-volume") ambient.setVolume(input.value);
  } catch (error) {
    notify(error.message, "error");
  }
});

document.querySelector("#theme-toggle").addEventListener("click", () => {
  try { api.setTheme(snapshot.theme === "dark" ? "light" : "dark"); }
  catch (error) { notify(error.message, "error"); }
});

document.querySelector("#profile-button").addEventListener("click", () => {
  activeTab = "profile";
  render();
});

document.querySelector("#music-toggle").addEventListener("click", async () => {
  try { await ambient.toggle(); }
  catch (error) { notify(error.message, "error"); }
});

document.addEventListener("keydown", event => {
  if (activeTab !== "games" || event.target.matches("input, textarea, select, button")) return;
  const direction = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" }[event.key];
  if (direction) {
    event.preventDefault();
    move2048(direction);
  }
});

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(String(reader.result)));
    reader.addEventListener("error", () => reject(new Error("Görsel okunamadı.")));
    reader.readAsDataURL(file);
  });
}

async function startScreenShare() {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    notify("Ekran paylaşımı için desteklenen tarayıcı ve güvenli bağlantı gerekiyor.", "error");
    return;
  }
  try {
    screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    const video = document.querySelector("#watch-video");
    if (video) {
      video.srcObject = screenStream;
      await video.play();
      updateWatchStatus("Ekran paylaşımı bu cihazda önizleniyor; uzak katılımcılara yayınlanmıyor.");
    }
    screenStream.getVideoTracks()[0]?.addEventListener("ended", stopScreenShare, { once: true });
    render();
  } catch (error) {
    if (error.name !== "NotAllowedError") notify("Ekran paylaşımı başlatılamadı.", "error");
  }
}

function stopScreenShare() {
  screenStream?.getTracks().forEach(track => track.stop());
  screenStream = undefined;
  const video = document.querySelector("#watch-video");
  if (video) {
    video.srcObject = null;
    video.pause();
    const latest = api.getSnapshot().watchState;
    if (latest.url) video.src = latest.url;
  }
  render();
}

function newGame2048() {
  const game = { grid: Array(16).fill(0), score: 0 };
  addTile(game);
  addTile(game);
  return game;
}

function addTile(game) {
  const empty = game.grid.map((value, index) => value === 0 ? index : -1).filter(index => index >= 0);
  if (empty.length) game.grid[empty[Math.floor(Math.random() * empty.length)]] = Math.random() < 0.9 ? 2 : 4;
}

function compressRow(row, game) {
  const values = row.filter(Boolean);
  const merged = [];
  for (let index = 0; index < values.length; index += 1) {
    if (values[index] === values[index + 1]) {
      const value = values[index] * 2;
      merged.push(value);
      game.score += value;
      index += 1;
    } else merged.push(values[index]);
  }
  return [...merged, ...Array(4 - merged.length).fill(0)];
}

function move2048(direction) {
  const before = [...game2048.grid];
  const next = [...game2048.grid];
  for (let index = 0; index < 4; index += 1) {
    const positions = direction === "left" || direction === "right"
      ? [0, 1, 2, 3].map(column => index * 4 + column)
      : [0, 1, 2, 3].map(row => row * 4 + index);
    if (direction === "right" || direction === "down") positions.reverse();
    const shifted = compressRow(positions.map(position => next[position]), game2048);
    positions.forEach((position, offset) => { next[position] = shifted[offset]; });
  }
  if (next.every((value, index) => value === before[index])) return;
  game2048.grid = next;
  addTile(game2048);
  api.saveScore("best2048", game2048.score);
  render();
}

function newMemory() {
  const symbols = ["🐻", "🍃", "☕", "🌙", "🌼", "🍯"];
  const cards = [...symbols, ...symbols].sort(() => Math.random() - 0.5);
  return { cards, open: [], matched: [] };
}

function flipMemory(index) {
  if (memory.open.length >= 2 || memory.open.includes(index) || memory.matched.includes(index)) return;
  memory.open.push(index);
  if (memory.open.length === 2) {
    const [first, second] = memory.open;
    if (memory.cards[first] === memory.cards[second]) {
      memory.matched.push(first, second);
      memory.open = [];
      api.saveScore("bestMemory", memory.matched.length / 2);
    } else {
      clearTimeout(memoryTimer);
      memoryTimer = setTimeout(() => { memory.open = []; render(); }, 750);
    }
  }
  render();
}

render();

window.addEventListener("pagehide", () => {
  if (screenStream) screenStream.getTracks().forEach(track => track.stop());
  ambient.destroy();
});
