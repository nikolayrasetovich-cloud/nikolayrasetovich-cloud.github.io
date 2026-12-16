import { supabase } from "./supabase.js";

const $ = (selector) => document.querySelector(selector);
const loginPanel = $("#loginPanel");
const editorPanel = $("#editorPanel");
const loginForm = $("#loginForm");
const loginMessage = $("#loginMessage");
const editorMessage = $("#editorMessage");
const postList = $("#postList");
const postForm = $("#postForm");
const imageInput = $("#postImages");
const imagePreview = $("#imagePreview");
let currentUser = null;
let posts = [];
let mediaUrls = [];
let pendingFiles = [];

const escapeHTML = (value = "") => String(value).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const setMessage = (node, message, error = false) => { node.textContent = message; node.style.color = error ? "#a34f42" : "#6e8d56"; };

function showEditor(user) {
  currentUser = user;
  loginPanel.hidden = true;
  editorPanel.hidden = false;
  $("#signOut").hidden = false;
  loadPosts();
}
function showLogin() {
  currentUser = null;
  loginPanel.hidden = false;
  editorPanel.hidden = true;
  $("#signOut").hidden = true;
}
async function loadPosts() {
  postList.innerHTML = '<p class="muted">Загружаем записи…</p>';
  const { data, error } = await supabase.from("ttfbb_blog_posts")
    .select("id,title,body,excerpt,cover_url,media_urls,published_at,is_published,created_at")
    .eq("owner_id", currentUser.id).order("updated_at", {ascending:false});
  if (error) {
    postList.innerHTML = '<p class="muted">Не удалось загрузить записи. Проверь SQL-миграцию прав владельца.</p>';
    setMessage(editorMessage, error.message, true);
    return;
  }
  posts = data || [];
  $("#postTotal").textContent = String(posts.length);
  postList.innerHTML = posts.length ? posts.map(post => '<button class="post-item" data-id="' + escapeHTML(post.id) + '"><strong>' + escapeHTML(post.title || "Без заголовка") + '</strong><small>' + (post.is_published ? "Опубликовано" : "Черновик") + ' · ' + escapeHTML(new Date(post.updated_at || post.created_at).toLocaleDateString("ru-RU")) + '</small></button>').join("") : '<p class="muted">Пока нет публикаций. Создай первую запись.</p>';
  postList.querySelectorAll("[data-id]").forEach(button => button.addEventListener("click", () => selectPost(button.dataset.id)));
}
function resetEditor() {
  postForm.reset();
  $("#postId").value = "";
  $("#editorTitle").textContent = "Новая публикация";
  $("#deletePost").hidden = true;
  $("#postPublished").checked = true;
  mediaUrls = [];
  pendingFiles = [];
  renderImages();
  setMessage(editorMessage, "");
}
function selectPost(id) {
  const post = posts.find(item => item.id === id);
  if (!post) return;
  resetEditor();
  $("#postId").value = post.id;
  $("#postTitle").value = post.title || "";
  $("#postBody").value = post.body || "";
  $("#postPublished").checked = Boolean(post.is_published);
  $("#editorTitle").textContent = "Редактирование записи";
  $("#deletePost").hidden = false;
  mediaUrls = Array.isArray(post.media_urls) ? [...post.media_urls] : (post.cover_url ? [post.cover_url] : []);
  renderImages();
  postList.querySelectorAll(".post-item").forEach(item => item.classList.toggle("active", item.dataset.id === id));
  window.scrollTo({top:0,behavior:"smooth"});
}
function renderImages() {
  imagePreview.innerHTML = mediaUrls.map((url,index) => '<div class="preview-item"><img src="' + escapeHTML(url) + '" alt="Изображение ' + (index+1) + '"><button type="button" data-remove-url="' + index + '" aria-label="Убрать фото">×</button></div>').join("") +
    pendingFiles.map((file,index) => '<div class="preview-item"><img src="' + URL.createObjectURL(file) + '" alt="' + escapeHTML(file.name) + '"><button type="button" data-remove-file="' + index + '" aria-label="Убрать фото">×</button></div>').join("");
  imagePreview.querySelectorAll("[data-remove-url]").forEach(button => button.addEventListener("click", () => {mediaUrls.splice(Number(button.dataset.removeUrl),1);renderImages();}));
  imagePreview.querySelectorAll("[data-remove-file]").forEach(button => button.addEventListener("click", () => {pendingFiles.splice(Number(button.dataset.removeFile),1);renderImages();}));
}
imageInput.addEventListener("change", () => {
  const accepted = [...imageInput.files].filter(file => /^image\/(jpeg|png|webp|gif)$/.test(file.type) && file.size <= 20*1024*1024);
  const rejected = imageInput.files.length - accepted.length;
  pendingFiles.push(...accepted);
  imageInput.value = "";
  renderImages();
  if (rejected) setMessage(editorMessage, "Некоторые файлы пропущены: поддерживаются JPEG, PNG, WEBP и GIF до 20 МБ.", true);
});
$("#newPost").addEventListener("click", () => {resetEditor();postList.querySelectorAll(".post-item").forEach(item=>item.classList.remove("active"));window.scrollTo({top:0,behavior:"smooth"});});
async function uploadPending() {
  for (const file of pendingFiles) {
    const safeName = file.name.toLowerCase().replace(/[^a-z0-9._-]/g,"-");
    const path = currentUser.id + "/" + crypto.randomUUID() + "-" + safeName;
    const {error} = await supabase.storage.from("ttfbb-blog-media").upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});
    if (error) throw error;
    const {data} = supabase.storage.from("ttfbb-blog-media").getPublicUrl(path);
    mediaUrls.push(data.publicUrl);
  }
  pendingFiles = [];
}
postForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (!currentUser) return;
  const submit = postForm.querySelector('button[type="submit"]');
  submit.disabled = true;
  setMessage(editorMessage, "Сохраняем публикацию…");
  try {
    await uploadPending();
    const title = $("#postTitle").value.trim();
    const body = $("#postBody").value;
    const payload = {
      title, body, excerpt: body.replace(/\s+/g," ").trim().slice(0,220),
      cover_url: mediaUrls[0] || null, media_urls: mediaUrls,
      owner_id: currentUser.id, is_published: $("#postPublished").checked,
      published_at: $("#postPublished").checked ? new Date().toISOString() : null,
      updated_at: new Date().toISOString()
    };
    const id = $("#postId").value;
    const result = id
      ? await supabase.from("ttfbb_blog_posts").update(payload).eq("id",id).eq("owner_id",currentUser.id).select("id").single()
      : await supabase.from("ttfbb_blog_posts").insert(payload).select("id").single();
    if (result.error) throw result.error;
    setMessage(editorMessage, "Публикация сохранена.");
    await loadPosts();
    if (result.data?.id) selectPost(result.data.id);
  } catch (error) {
    console.error(error);
    setMessage(editorMessage, error.message || "Не удалось сохранить запись.", true);
  } finally { submit.disabled = false; }
});
$("#deletePost").addEventListener("click", async () => {
  const id = $("#postId").value;
  if (!id || !confirm("Удалить эту публикацию без возможности восстановления?")) return;
  const {error} = await supabase.from("ttfbb_blog_posts").delete().eq("id",id).eq("owner_id",currentUser.id);
  if (error) return setMessage(editorMessage,error.message,true);
  resetEditor();
  setMessage(editorMessage,"Публикация удалена.");
  await loadPosts();
});
loginForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (!supabase) return setMessage(loginMessage,"Supabase не настроен.",true);
  const {data,error} = await supabase.auth.signInWithPassword({email:$("#loginEmail").value.trim(),password:$("#loginPassword").value});
  if (error) return setMessage(loginMessage,error.message,true);
  showEditor(data.user);
});
$("#signOut").addEventListener("click", async () => {await supabase.auth.signOut();showLogin();});
if (!supabase) setMessage(loginMessage,"Supabase не настроен. Проверь js/config.js.",true);
else {
  const {data} = await supabase.auth.getSession();
  if (data.session?.user) showEditor(data.session.user);
  supabase.auth.onAuthStateChange((_event,session) => {if(session?.user)showEditor(session.user);else showLogin();});
}
