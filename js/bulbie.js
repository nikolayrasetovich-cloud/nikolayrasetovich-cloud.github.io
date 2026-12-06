import { supabase } from "/js/supabase.js";

const $ = id => document.getElementById(id);
const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, ch => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[ch]));
let currentUser = null;
let selectedImage = null;
let authMode = "login";
let toastTimer;

function toast(message) {
  const el = $("toast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}
function setComposerEnabled(enabled) {
  $("postText").disabled = !enabled;
  $("postForm").querySelector('button[type="submit"]').disabled = !enabled;
  $("photoButton").disabled = !enabled;
  $("composerHint").textContent = enabled ? "Публикации будут видны другим пользователям Bulbie." : "Войди в аккаунт, чтобы публиковать записи.";
}
function openAuth(mode = "login") {
  $("authModal").hidden = false;
  setAuthMode(mode);
  $("authEmail").focus();
}
function closeAuth() { $("authModal").hidden = true; }
function setAuthMode(mode) {
  authMode = mode;
  const signup = mode === "signup";
  $("authTitle").textContent = signup ? "Создай аккаунт" : "Войди в Bulbie";
  $("authSubmit").textContent = signup ? "Зарегистрироваться" : "Войти в аккаунт";
  $("displayNameField").hidden = !signup;
  $("authName").required = signup;
  $("authPassword").autocomplete = signup ? "new-password" : "current-password";
  document.querySelectorAll("[data-auth-mode]").forEach(button => button.classList.toggle("selected", button.dataset.authMode === mode));
  $("authMessage").textContent = "";
}
function updateAuthUI() {
  $("authTrigger").textContent = currentUser ? "Выйти" : "Войти";
  $("profileAvatar").textContent = currentUser ? (currentUser.email?.[0] || "U").toUpperCase() : "?";
  setComposerEnabled(!!currentUser);
}
async function loadFeed() {
  const container = $("posts");
  if (!supabase) {
    container.innerHTML = '<div class="card post-card">Supabase не настроен. Проверь файл js/config.js.</div>';
    return;
  }
  const { data: posts, error } = await supabase.from("bulbie_posts").select("id,user_id,body,image_url,created_at").order("created_at", { ascending: false }).limit(40);
  if (error) {
    container.innerHTML = '<div class="card post-card">Не удалось загрузить ленту. Выполни миграцию supabase/bulbie.sql в Supabase SQL Editor.</div>';
    console.error("Bulbie feed:", error);
    return;
  }
  if (!posts?.length) {
    container.innerHTML = '<div class="card post-card empty-feed"><strong>Пока здесь тихо ✨</strong><p>Стань первым, кто поделится новостью в Bulbie.</p></div>';
    return;
  }
  const ids = posts.map(post => post.user_id);
  const postIds = posts.map(post => post.id);
  const [{ data: profiles }, { data: likes }, { data: comments }] = await Promise.all([
    supabase.from("bulbie_profiles").select("id,username,display_name,avatar_url").in("id", ids),
    supabase.from("bulbie_likes").select("post_id,user_id").in("post_id", postIds),
    supabase.from("bulbie_comments").select("post_id").in("post_id", postIds)
  ]);
  const profileMap = new Map((profiles || []).map(profile => [profile.id, profile]));
  const likeMap = new Map(), commentMap = new Map();
  (likes || []).forEach(item => likeMap.set(item.post_id, (likeMap.get(item.post_id) || []).concat(item.user_id)));
  (comments || []).forEach(item => commentMap.set(item.post_id, (commentMap.get(item.post_id) || 0) + 1));
  container.replaceChildren();
  posts.forEach(post => {
    const profile = profileMap.get(post.user_id) || {};
    const name = profile.display_name || "Пользователь";
    const username = profile.username ? "@" + profile.username : "@bulbie-user";
    const postLikes = likeMap.get(post.id) || [];
    const liked = currentUser && postLikes.includes(currentUser.id);
    const card = document.createElement("article");
    card.className = "post-card card";
    card.dataset.postId = post.id;
    card.innerHTML = `
      <div class="post-head"><div class="avatar">${escapeHTML(name.slice(0,1).toUpperCase())}</div><div class="post-author"><strong>${escapeHTML(name)}</strong><span>${escapeHTML(username)} · ${new Date(post.created_at).toLocaleString("ru-RU",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}</span></div>${currentUser?.id === post.user_id ? '<button class="more-button delete-post" type="button" aria-label="Удалить публикацию">•••</button>' : ""}</div>
      ${post.body ? `<p class="post-copy">${escapeHTML(post.body).replace(/\n/g,"<br>")}</p>` : ""}
      ${post.image_url ? `<img class="post-uploaded-image" src="${escapeHTML(post.image_url)}" alt="Изображение публикации" loading="lazy">` : ""}
      <div class="post-stats"><span>♡ ${postLikes.length} отметок</span><span>${commentMap.get(post.id) || 0} комментариев</span></div>
      <div class="post-actions"><button class="like-button ${liked ? "liked" : ""}" type="button">${liked ? "♥" : "♡"} <span>Нравится</span></button><button class="comment-button" type="button">▢ <span>Комментировать</span></button><button class="share-button" type="button">↗ <span>Поделиться</span></button></div>`;
    container.append(card);
  });
}
async function refreshSession() {
  if (!supabase) { updateAuthUI(); return; }
  const { data, error } = await supabase.auth.getSession();
  if (error) console.error(error);
  currentUser = data?.session?.user || null;
  updateAuthUI();
  await loadFeed();
}
async function ensureProfile(user, displayName) {
  const { data: existing } = await supabase.from("bulbie_profiles").select("id").eq("id", user.id).maybeSingle();
  if (existing) return;
  const fallback = (user.email?.split("@")[0] || "user").replace(/[^a-zA-Z0-9_]/g,"").slice(0,20) || "user";
  const { error } = await supabase.from("bulbie_profiles").upsert({
    id: user.id,
    username: fallback + "_" + user.id.slice(0,6),
    display_name: displayName || fallback
  });
  if (error) console.warn("Bulbie profile will be created by database trigger:", error.message);
}

$("authTrigger").addEventListener("click", async () => {
  if (!currentUser) return openAuth();
  const { error } = await supabase.auth.signOut();
  if (error) toast(error.message); else toast("Ты вышел из Bulbie");
});
$("profileAvatar").addEventListener("click", () => currentUser ? toast(currentUser.email || "Аккаунт Bulbie") : openAuth());
document.querySelectorAll("[data-close-auth]").forEach(el => el.addEventListener("click", closeAuth));
document.querySelectorAll("[data-auth-mode]").forEach(button => button.addEventListener("click", () => setAuthMode(button.dataset.authMode)));
$("authForm").addEventListener("submit", async event => {
  event.preventDefault();
  if (!supabase) return $("authMessage").textContent = "Supabase не настроен.";
  const email = $("authEmail").value.trim();
  const password = $("authPassword").value;
  const name = $("authName").value.trim();
  const submit = $("authSubmit");
  submit.disabled = true;
  $("authMessage").textContent = "Подожди немного…";
  try {
    if (authMode === "signup") {
      const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { display_name: name } } });
      if (error) throw error;
      if (data.user && !data.session) {
        $("authMessage").textContent = "Проверь почту и подтверди регистрацию. После этого вернись сюда и войди.";
      } else {
        currentUser = data.user;
        await ensureProfile(data.user, name);
        closeAuth(); updateAuthUI(); await loadFeed(); toast("Добро пожаловать в Bulbie!");
      }
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      currentUser = data.user;
      await ensureProfile(data.user);
      closeAuth(); updateAuthUI(); await loadFeed(); toast("Ты вошёл в Bulbie!");
    }
  } catch (error) {
    $("authMessage").textContent = error.message || "Не удалось выполнить вход.";
  } finally { submit.disabled = false; }
});

$("photoButton").addEventListener("click", () => {
  if (!currentUser) return openAuth();
  $("photoInput").click();
});
$("photoInput").addEventListener("change", () => {
  const file = $("photoInput").files?.[0];
  if (!file) { selectedImage = null; return; }
  if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
    toast("Нужно изображение до 5 МБ.");
    $("photoInput").value = "";
    return;
  }
  selectedImage = file;
  $("composerHint").textContent = "Фото прикреплено: " + file.name;
});
$("feelingButton").addEventListener("click", () => { $("postText").value += ($("postText").value ? " " : "") + "😊"; $("postText").focus(); });
$("postForm").addEventListener("submit", async event => {
  event.preventDefault();
  if (!currentUser) return openAuth();
  const body = $("postText").value.trim();
  if (!body && !selectedImage) return toast("Напиши текст или добавь фото.");
  const submit = $("postForm").querySelector('button[type="submit"]');
  submit.disabled = true;
  try {
    let imageUrl = null;
    if (selectedImage) {
      const ext = selectedImage.name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g,"") || "jpg";
      const path = `${currentUser.id}/${crypto.randomUUID()}.${ext}`;
      const { error: uploadError } = await supabase.storage.from("bulbie-media").upload(path, selectedImage, { contentType: selectedImage.type, upsert: false });
      if (uploadError) throw uploadError;
      imageUrl = supabase.storage.from("bulbie-media").getPublicUrl(path).data.publicUrl;
    }
    const { error } = await supabase.from("bulbie_posts").insert({ user_id: currentUser.id, body, image_url: imageUrl });
    if (error) throw error;
    $("postText").value = "";
    $("photoInput").value = "";
    selectedImage = null;
    $("composerHint").textContent = "Публикация сохранена.";
    await loadFeed();
    toast("Публикация опубликована!");
  } catch (error) { toast(error.message || "Не удалось опубликовать запись."); }
  finally { submit.disabled = false; }
});

$("posts").addEventListener("click", async event => {
  const card = event.target.closest("[data-post-id]");
  if (!card) return;
  const postId = card.dataset.postId;
  if (event.target.closest(".like-button")) {
    if (!currentUser) return openAuth();
    const button = event.target.closest(".like-button");
    const { data: existing, error: findError } = await supabase.from("bulbie_likes").select("post_id").eq("post_id",postId).eq("user_id",currentUser.id).maybeSingle();
    if (findError) return toast(findError.message);
    const result = existing
      ? await supabase.from("bulbie_likes").delete().eq("post_id",postId).eq("user_id",currentUser.id)
      : await supabase.from("bulbie_likes").insert({post_id:postId,user_id:currentUser.id});
    if (result.error) toast(result.error.message); else await loadFeed();
  }
  if (event.target.closest(".comment-button")) {
    if (!currentUser) return openAuth();
    const body = prompt("Твой комментарий:");
    if (!body?.trim()) return;
    const { error } = await supabase.from("bulbie_comments").insert({post_id:postId,user_id:currentUser.id,body:body.trim()});
    if (error) toast(error.message); else { toast("Комментарий добавлен"); await loadFeed(); }
  }
  if (event.target.closest(".share-button")) {
    const url = location.origin + "/bulbie.html#post-" + postId;
    try { await navigator.clipboard.writeText(url); toast("Ссылка скопирована"); } catch { toast(url); }
  }
  if (event.target.closest(".delete-post")) {
    if (!confirm("Удалить эту публикацию?")) return;
    const { error } = await supabase.from("bulbie_posts").delete().eq("id",postId).eq("user_id",currentUser.id);
    if (error) toast(error.message); else { toast("Публикация удалена"); await loadFeed(); }
  }
});
$("addStory").addEventListener("click", () => toast("Истории — следующий этап разработки."));
$("storyInfo").addEventListener("click", () => toast("Истории добавим после запуска профилей."));
document.querySelectorAll(".feed-tab").forEach(tab => tab.addEventListener("click", () => {
  document.querySelectorAll(".feed-tab").forEach(item => item.classList.toggle("active", item === tab));
  if (tab.dataset.filter === "following") toast("Лента подписок появится после следующего обновления.");
  else loadFeed();
}));
$("globalSearch").addEventListener("keydown", event => { if (event.key === "Enter" && event.target.value.trim()) toast("Поиск пользователей — следующий этап."); });
if (supabase) supabase.auth.onAuthStateChange((_event, session) => {
  currentUser = session?.user || null;
  updateAuthUI();
  setTimeout(loadFeed, 0);
});
refreshSession();
