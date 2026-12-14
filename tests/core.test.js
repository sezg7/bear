import test from "node:test";
import assert from "node:assert/strict";
import { createLocalApi, normalizeNickname } from "../src/api.js";
import { parseYouTubeVideoUrl, youtubeEmbedUrl } from "../src/youtube.js";

function memoryStorage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value))
  };
}

test("nickname validation normalizes case and rejects unsafe or malformed names", () => {
  assert.deepEqual(normalizeNickname("  Ada_7 "), { nickname: "Ada_7", normalized: "ada_7" });
  assert.throws(() => normalizeNickname("<script>"), /Takma ad/);
  assert.throws(() => normalizeNickname("a"), /Takma ad/);
});

test("local membership, feed, likes, comments, and saved posts persist", () => {
  const storage = memoryStorage();
  const api = createLocalApi(storage);
  const user = api.register("Ada");
  assert.equal(api.getSnapshot().currentUser.id, user.id);
  assert.throws(() => api.register("ada"), /zaten kayıtlı/);

  const post = api.createPost({ text: "Küçük bir mola", tag: "Günlük" });
  api.toggleLike(post.id);
  api.toggleSave(post.id);
  api.addComment(post.id, "Ne güzel.");

  const nextApi = createLocalApi(storage);
  const snapshot = nextApi.getSnapshot();
  const created = snapshot.posts.find(item => item.id === post.id);
  assert.deepEqual(created.likedBy, [user.id]);
  assert.equal(created.comments[0].text, "Ne güzel.");
  assert.ok(snapshot.savedPostIds.includes(post.id));
});

test("nickname login and private chat create a local conversation", () => {
  const api = createLocalApi(memoryStorage());
  api.register("Lale");
  const conversationId = api.startDirectMessage("Mert");
  api.sendMessage(conversationId, "Merhaba");
  const snapshot = api.getSnapshot();
  assert.equal(snapshot.conversations[conversationId].name, "Mert");
  assert.equal(snapshot.chats[conversationId][0].text, "Merhaba");
  api.logout();
  api.login("lale");
  assert.equal(api.getSnapshot().currentUser.nickname, "Lale");
});

test("watch state accepts secure direct URLs and rejects non-HTTP schemes", () => {
  const api = createLocalApi(memoryStorage());
  api.register("Oya");
  api.setWatchState({ url: "https://cdn.example/video.mp4", playing: true, currentTime: 12 });
  const firstUpdate = api.getSnapshot().watchState.updatedAt;
  assert.equal(api.getSnapshot().watchState.currentTime, 12);
  api.setWatchState({ currentTime: 13 });
  assert.ok(api.getSnapshot().watchState.updatedAt > firstUpdate);
  assert.throws(() => api.setWatchState({ url: "javascript:alert(1)" }), /http\(s\)/);
});

test("YouTube parser accepts normal video URLs and excludes Shorts and lookalike hosts", () => {
  const id = "dQw4w9WgXcQ";
  assert.equal(parseYouTubeVideoUrl(`https://www.youtube.com/watch?v=${id}&t=20`), id);
  assert.equal(parseYouTubeVideoUrl(`https://youtu.be/${id}`), id);
  assert.equal(parseYouTubeVideoUrl(`https://youtube.com/shorts/${id}`), null);
  assert.equal(parseYouTubeVideoUrl(`https://youtube.com.evil.example/watch?v=${id}`), null);
  assert.equal(parseYouTubeVideoUrl(`javascript:alert(1)`), null);
  assert.match(youtubeEmbedUrl(id), /^https:\/\/www\.youtube-nocookie\.com\/embed\//);
});
