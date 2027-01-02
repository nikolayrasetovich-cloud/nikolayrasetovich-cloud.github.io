import { supabase } from "./supabase.js";

const $ = (selector) => document.querySelector(selector);
const state = { user: null, posts: [], stories: [], filter: "all", selectedFiles: [], storyFile: null, viewerItems: [], viewerIndex: 0 };
const MAX_IMAGE = 20 * 1024 * 1024;
const MAX_VIDEO = 100 * 1024 * 1024;
const BUCKET = "personal-blog-media";

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[char]);
}
function toast(message, error = false) {
  const node = $("#toast"); node.textContent = message; node.classList.toggle("error", error); node.classList.add("show");
  clearTimeout(toast.timer); toast.timer = setTimeout(() => node.classList.remove("show"), 2800);
}
function formatDate(value) {
  const date = new Date(value);
  return date.toLocaleString("ru-RU", { day:"numeric", month:"long", year:"numeric", hour:"2-digit", minute:"2-digit" });
}
function fileKind(file) { return file.type.startsWith("video/") ? "video" : "image"; }
function publicUrl(path) { return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl; }

async function init() {
  if (!supabase) {
    $("#feedGrid").innerHTML = '<div class="feed-loading">Не удалось подключить Supabase. Проверь js/config.js.</div>';
    return;
  }
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error) console.warn(error);
  state.user = user || null;
  renderAccount();
  bindEvents();
  await Promise.all([loadPosts(), loadStories()]);
}
function renderAccount() {
  const area = $("#accountArea");
  if (!state.user) {
    area.innerHTML = '<a class="back-link" href="character.html">Войти</a>';
    return;
  }
  const name = state.user.user_metadata?.display_name || state.user.user_metadata?.username || state.user.email?.split("@")[0] || "Автор";
  area.innerHTML = '<span>Привет, ' + escapeHTML(name) + '</span>';
}
function bindEvents() {
  $("#openComposer").addEventListener("click", openPostComposer);
  document.querySelectorAll("[data-open-composer]").forEach((button) => button.addEventListener("click", openPostComposer));
  $("#closeComposer").addEventListener("click", () => $("#composer").close());
  $("#closeStoryComposer").addEventListener("click", () => $("#storyComposer").close());
  $("#mediaFiles").addEventListener("change", (event) => {
    const incoming = Array.from(event.target.files || []);
    for (const file of incoming) {
      const limit = fileKind(file) === "video" ? MAX_VIDEO : MAX_IMAGE;
      if (file.size > limit) { toast(file.name + ": файл слишком большой.", true); continue; }
      if (!file.type.startsWith("image/") && !["video/mp4","video/webm","video/quicktime"].includes(file.type)) { toast("Поддерживаются изображения, MP4, WebM и MOV.", true); continue; }
      if (state.selectedFiles.length >= 10) { toast("В одной записи можно добавить до 10 файлов.", true); break; }
      state.selectedFiles.push(file);
    }
    event.target.value = ""; renderMediaPreview();
  });
  $("#storyFile").addEventListener("change", (event) => {
    const file = event.target.files?.[0]; if (!file) return;
    if (file.size > (fileKind(file) === "video" ? MAX_VIDEO : MAX_IMAGE)) { toast("Файл превышает допустимый размер.", true); event.target.value = ""; return; }
    state.storyFile = file; renderStoryPreview();
  });
  $("#postForm").addEventListener("submit", publishPost);
  $("#storyForm").addEventListener("submit", publishStory);
  document.querySelectorAll(".filter").forEach((button) => button.addEventListener("click", () => {
    state.filter = button.dataset.filter;
    document.querySelectorAll(".filter").forEach((item) => item.classList.toggle("active", item === button));
    renderPosts();
  }));
  $("#storiesTrack").addEventListener("click", (event) => {
    const add = event.target.closest("[data-add-story]");
    if (add) { openStoryComposer(); return; }
    const item = event.target.closest("[data-story-index]");
    if (item) openViewer([state.stories[Number(item.dataset.storyIndex)]?.media].filter(Boolean), 0, state.stories[Number(item.dataset.storyIndex)]?.caption || "");
  });
  $("#feedGrid").addEventListener("click", async (event) => {
    const media = event.target.closest("[data-post-media]");
    if (media) { const post = state.posts.find((item) => item.id === media.dataset.postId); if (post) openViewer(post.media || [], Number(media.dataset.mediaIndex), post.body || ""); return; }
    const remove = event.target.closest("[data-delete-post]");
    if (remove) await deletePost(remove.dataset.deletePost);
  });
  $("#closeViewer").addEventListener("click", () => $("#viewer").close());
  $("#viewerPrev").addEventListener("click", () => moveViewer(-1));
  $("#viewerNext").addEventListener("click", () => moveViewer(1));
  $("#viewer").addEventListener("click", (event) => { if (event.target === $("#viewer")) $("#viewer").close(); });
  document.addEventListener("keydown", (event) => { if ($("#viewer").open && event.key === "Escape") $("#viewer").close(); });
}
function requireAuthor() {
  if (!state.user) { toast("Войди в аккаунт, чтобы публиковать записи.", true); window.location.href = "character.html"; return false; }
  return true;
}
function openPostComposer() {
  if (!requireAuthor()) return;
  $("#composer").showModal();
}
function openStoryComposer() {
  if (!requireAuthor()) return;
  $("#storyComposer").showModal();
}
function renderMediaPreview() {
  const target = $("#mediaPreview"); target.innerHTML = "";
  state.selectedFiles.forEach((file, index) => {
    const url = URL.createObjectURL(file);
    const item = document.createElement("div"); item.className = "preview-item";
    item.innerHTML = fileKind(file) === "video" ? '<video muted playsinline></video>' : '<img alt="">';
    item.querySelector(fileKind(file) === "video" ? "video" : "img").src = url;
    const remove = document.createElement("button"); remove.type = "button"; remove.textContent = "×"; remove.addEventListener("click", () => { state.selectedFiles.splice(index, 1); renderMediaPreview(); });
    item.append(remove); target.append(item);
  });
}
function renderStoryPreview() {
  const target = $("#storyPreview"); target.innerHTML = "";
  if (!state.storyFile) return;
  const url = URL.createObjectURL(state.storyFile);
  const media = document.createElement(fileKind(state.storyFile) === "video" ? "video" : "img");
  media.src = url; if (media.tagName === "VIDEO") { media.controls = true; media.muted = true; }
  target.append(media);
}
async function uploadFile(file, folder) {
  const safeName = file.name.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").slice(-90) || "media";
  const path = state.user.id + "/" + folder + "/" + crypto.randomUUID() + "-" + safeName;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { cacheControl:"3600", upsert:false, contentType:file.type });
  if (error) throw error;
  return { url: publicUrl(path), type:fileKind(file), path };
}
async function publishPost(event) {
  event.preventDefault(); if (!requireAuthor()) return;
  const body = $("#postText").value.trim();
  if (!body && !state.selectedFiles.length) { toast("Добавь текст или медиафайл.", true); return; }
  const button = $("#publishBtn"); button.disabled = true; button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Публикуем…';
  $("#composerStatus").textContent = "Загружаем материалы…";
  try {
    const media = [];
    for (const file of state.selectedFiles) media.push(await uploadFile(file, "posts"));
    const authorName = state.user.user_metadata?.display_name || state.user.user_metadata?.username || state.user.email?.split("@")[0] || "Николай";
    const { error } = await supabase.from("personal_blog_posts").insert({ user_id:state.user.id, author_name:authorName, body, media });
    if (error) throw error;
    $("#composer").close(); $("#postForm").reset(); state.selectedFiles = []; $("#mediaPreview").innerHTML = ""; toast("Запись опубликована.");
    await loadPosts();
  } catch (error) { console.error(error); $("#composerStatus").textContent = error.message || "Не удалось опубликовать."; toast("Ошибка публикации: " + (error.message || "попробуй ещё раз"), true); }
  finally { button.disabled = false; button.innerHTML = 'Опубликовать <i class="fa-solid fa-arrow-up"></i>'; }
}
async function publishStory(event) {
  event.preventDefault(); if (!requireAuthor()) return;
  if (!state.storyFile) { toast("Выбери фото или видео для истории.", true); return; }
  const button = $("#publishStoryBtn"); button.disabled = true; button.textContent = "Загружаем…";
  try {
    const media = await uploadFile(state.storyFile, "stories");
    const authorName = state.user.user_metadata?.display_name || state.user.user_metadata?.username || state.user.email?.split("@")[0] || "Николай";
    const { error } = await supabase.from("personal_blog_stories").insert({ user_id:state.user.id, author_name:authorName, caption:$("#storyCaption").value.trim(), media });
    if (error) throw error;
    $("#storyComposer").close(); $("#storyForm").reset(); state.storyFile = null; $("#storyPreview").innerHTML = ""; toast("История опубликована на 24 часа."); await loadStories();
  } catch (error) { console.error(error); $("#storyStatus").textContent = error.message || "Не удалось опубликовать."; toast("Ошибка истории: " + (error.message || "попробуй ещё раз"), true); }
  finally { button.disabled = false; button.innerHTML = 'Опубликовать <i class="fa-solid fa-arrow-up"></i>'; }
}
async function loadPosts() {
  const { data, error } = await supabase.from("personal_blog_posts").select("*").order("created_at", { ascending:false }).limit(80);
  if (error) { console.error(error); $("#feedGrid").innerHTML = '<div class="feed-loading">Не удалось загрузить ленту. Проверь SQL-миграцию блога в Supabase.</div>'; $("#postCount").textContent = "Лента недоступна"; return; }
  state.posts = data || []; $("#postCount").textContent = state.posts.length + " " + plural(state.posts.length, ["запись","записи","записей"]); renderPosts();
}
async function loadStories() {
  const { data, error } = await supabase.from("personal_blog_stories").select("*").gt("expires_at", new Date().toISOString()).order("created_at", { ascending:true }).limit(40);
  if (error) { console.warn("Истории:", error); state.stories = []; }
  else state.stories = data || [];
  renderStories();
}
function plural(number, forms) { const n = Math.abs(number) % 100; const n1 = n % 10; return n > 10 && n < 20 ? forms[2] : n1 > 1 && n1 < 5 ? forms[1] : n1 === 1 ? forms[0] : forms[2]; }
function renderStories() {
  const target = $("#storiesTrack");
  const add = '<button class="story-bubble" type="button" data-add-story><div class="story-ring add"><i class="fa-solid fa-plus"></i></div><span>Добавить</span></button>';
  const items = state.stories.map((story, index) => {
    const media = story.media || {}; const preview = media.type === "video" ? '<video muted playsinline src="' + escapeHTML(media.url) + '"></video>' : '<img src="' + escapeHTML(media.url || "") + '" alt="">';
    return '<button class="story-bubble" type="button" data-story-index="' + index + '"><div class="story-ring">' + preview + '</div><span>' + escapeHTML(story.author_name || "Автор") + '</span></button>';
  }).join("");
  target.innerHTML = add + (items || '<span class="story-loading">Новых историй пока нет.</span>');
}
function renderPosts() {
  const target = $("#feedGrid"); const filtered = state.posts.filter((post) => {
    if (state.filter === "all") return true;
    const media = post.media || []; if (state.filter === "text") return !media.length;
    return media.some((item) => item.type === state.filter);
  });
  $("#postCount").textContent = state.posts.length + " " + plural(state.posts.length, ["запись","записи","записей"]);
  $("#emptyState").hidden = state.posts.length > 0;
  if (!filtered.length) { target.innerHTML = state.posts.length ? '<div class="feed-loading">В этой категории пока нет записей.</div>' : ""; return; }
  target.innerHTML = filtered.map((post) => {
    const media = post.media || []; const kind = media.some((item) => item.type === "video") ? "ВИДЕО" : media.length ? "ФОТО" : "ЗАМЕТКА";
    const mediaHTML = media.length ? '<div class="post-media ' + (media.length === 1 ? "single" : "") + '">' + media.slice(0,4).map((item,index) => '<div class="media-item" data-post-media data-post-id="' + post.id + '" data-media-index="' + index + '">' + (item.type === "video" ? '<video muted playsinline preload="metadata" src="' + escapeHTML(item.url) + '"></video>' : '<img loading="lazy" src="' + escapeHTML(item.url) + '" alt="Фото из записи">') + (index === 3 && media.length > 4 ? '<div class="more-overlay">+' + (media.length-4) + '</div>' : "") + '</div>').join("") + '</div>' : "";
    const initial = escapeHTML((post.author_name || "Н").trim().charAt(0).toUpperCase());
    const own = state.user && post.user_id === state.user.id;
    return '<article class="post-card"><div class="post-head"><div class="post-avatar">' + initial + '</div><div><div class="post-author">' + escapeHTML(post.author_name || "Николай") + '</div><div class="post-date">' + formatDate(post.created_at) + '</div></div><span class="post-type">' + kind + '</span></div>' + (post.body ? '<div class="post-text">' + escapeHTML(post.body) + '</div>' : "") + mediaHTML + '<div class="post-foot"><span><i class="fa-regular fa-clock"></i> ' + new Date(post.created_at).toLocaleDateString("ru-RU") + '</span><div class="post-actions">' + (media.length ? '<button class="post-action" data-post-media data-post-id="' + post.id + '" data-media-index="0" aria-label="Открыть медиа"><i class="fa-solid fa-expand"></i></button>' : "") + (own ? '<button class="post-action delete-post" data-delete-post="' + post.id + '" aria-label="Удалить запись"><i class="fa-regular fa-trash-can"></i></button>' : "") + '</div></div></article>';
  }).join("");
}
async function deletePost(id) {
  const post = state.posts.find((item) => item.id === id);
  if (!post || !state.user || post.user_id !== state.user.id || !confirm("Удалить эту запись?")) return;
  const { error } = await supabase.from("personal_blog_posts").delete().eq("id", id).eq("user_id", state.user.id);
  if (error) { toast(error.message, true); return; }
  const paths = (post.media || []).map((item) => item.path).filter(Boolean);
  if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
  toast("Запись удалена."); await loadPosts();
}
function openViewer(items, index, caption) {
  if (!items?.length) return; state.viewerItems = items; state.viewerIndex = index; $("#viewerCaption").textContent = caption || ""; renderViewer(); $("#viewer").showModal();
}
function renderViewer() {
  const item = state.viewerItems[state.viewerIndex]; if (!item) return;
  $("#viewerContent").innerHTML = item.type === "video" ? '<video controls autoplay playsinline src="' + escapeHTML(item.url) + '"></video>' : '<img src="' + escapeHTML(item.url) + '" alt="Медиа из блога">';
  $("#viewerPrev").hidden = state.viewerItems.length < 2; $("#viewerNext").hidden = state.viewerItems.length < 2;
}
function moveViewer(direction) { state.viewerIndex = (state.viewerIndex + direction + state.viewerItems.length) % state.viewerItems.length; renderViewer(); }
init().catch((error) => { console.error(error); toast("Не удалось запустить блог.", true); });