import { supabase } from "/js/supabase.js";

const $ = id => document.getElementById(id);
const icon = name => `<svg class="ui-icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, ch => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[ch]));
let currentUser = null;
let currentProfile = null;
let selectedImage = null;
let composerObjectUrl = null;
let activeMedia = null;
let authMode = "login";
let feedFilter = "all";
let activeHashtag = "";
let savedPostIds = new Set();
let activeCommentPostId = null;
let openedProfile = null;
let activeChatUser = null;
let messageChannel = null;
let notificationChannel = null;
let presenceChannel = null;
let typingChannel = null;
let typingTimer = null;
let typingHideTimer = null;
let onlineUserIds = new Set();
let notificationsCache = [];
let notificationFilter = "all";
let conversationsCache = [];
let toastTimer;


/* BULBIE CLIPS */
let clipsSort="latest", clipsFile=null, clipsObjectUrl=null, clipsObserver=null, clipViewIds=new Set();
function showClipsSection(show){
  const layout=document.querySelector(".bulbie-layout");
  const section=$("clips"),feed=$("feed");
  if(!layout||!section||!feed)return;
  section.hidden=!show;feed.hidden=show;layout.classList.toggle("clips-mode",show);
  document.querySelectorAll(".main-nav .nav-item").forEach(link=>link.classList.toggle("active",show?link.id==="openClips":link.id==="openFeed"));
  if(show)loadClips();
}
function clearClipDraft(){
  if(clipsObjectUrl)URL.revokeObjectURL(clipsObjectUrl);
  clipsObjectUrl=null;clipsFile=null;$("clipFileInput").value="";$("clipCaption").value="";
  $("clipUploadPreview").removeAttribute("src");$("clipUploadPreview").hidden=true;
  $("publishClipButton").disabled=true;$("clipUploadStatus").textContent="Будь ярким. Будь собой.";
}
function openClipUploader(){
  if(!currentUser)return openAuth();
  $("clipsUploadPanel").hidden=false;
  $("clipsUploadPanel").scrollIntoView({behavior:"smooth",block:"nearest"});
}
function validateClipFile(file){
  if(!file)return "Выбери видео.";
  if(!/^video\/(mp4|webm|quicktime)$/i.test(file.type))return "Поддерживаются MP4, WebM и MOV.";
  if(file.size>200*1024*1024)return "Максимальный размер видео — 200 МБ.";
  return "";
}
async function loadClipPreview(file){
  const problem=validateClipFile(file);if(problem){toast(problem);return;}
  clearClipDraft();clipsFile=file;clipsObjectUrl=URL.createObjectURL(file);
  const video=$("clipUploadPreview");video.src=clipsObjectUrl;video.hidden=false;
  $("publishClipButton").disabled=true;$("clipUploadStatus").textContent=(file.size/1024/1024).toFixed(1)+" МБ · проверяем длительность";
  video.onerror=()=>{$("clipUploadStatus").textContent="Не удалось прочитать видео. Попробуй MP4 или WebM.";$("publishClipButton").disabled=true;};
  video.onloadedmetadata=()=>{
    if(!Number.isFinite(video.duration)||video.duration<3||video.duration>180){
      clearClipDraft();$("clipUploadStatus").textContent="Длительность должна быть от 3 секунд до 3 минут.";
      toast("Clip должен длиться от 3 секунд до 3 минут.");return;
    }
    $("clipUploadStatus").textContent=Math.round(video.duration)+" сек. · готово к публикации";$("publishClipButton").disabled=false;
  };
}
async function publishClip(){
  if(!currentUser)return openAuth();
  if(!clipsFile)return toast("Сначала выбери видео.");
  const problem=validateClipFile(clipsFile);if(problem)return toast(problem);
  const video=$("clipUploadPreview");
  if(!Number.isFinite(video.duration)||video.duration<3||video.duration>180)return toast("Дождись проверки видео. Допустимо от 3 секунд до 3 минут.");
  const button=$("publishClipButton");button.disabled=true;$("clipUploadStatus").textContent="Загружаем видео…";
  const ext=clipsFile.type==="video/webm"?"webm":clipsFile.type==="video/quicktime"?"mov":"mp4";
  const path=currentUser.id+"/clips/"+crypto.randomUUID()+"."+ext;
  try{
    const {error:uploadError}=await supabase.storage.from("bulbie-media").upload(path,clipsFile,{contentType:clipsFile.type,cacheControl:"3600",upsert:false});
    if(uploadError)throw uploadError;
    const url=supabase.storage.from("bulbie-media").getPublicUrl(path).data.publicUrl;
    const {error}=await supabase.from("bulbie_clips").insert({user_id:currentUser.id,video_url:url,caption:$("clipCaption").value.trim(),duration_seconds:Math.round(video.duration)});
    if(error){await supabase.storage.from("bulbie-media").remove([path]);throw error;}
    $("clipsUploadPanel").hidden=true;clearClipDraft();toast("Твой Clip опубликован! ✨");await loadClips();
  }catch(error){console.error("Bulbie Clips upload:",error);$("clipUploadStatus").textContent=error.message||"Не удалось загрузить видео";button.disabled=false;toast(error.message||"Ошибка публикации Clip.");}
}
async function loadClips(){
  const feed=$("clipsFeed");if(!feed||!supabase)return;
  if(clipsObserver){clipsObserver.disconnect();clipsObserver=null;}clipViewIds=new Set();
  feed.innerHTML='<div class="clips-empty card">Загружаем видео…</div>';
  let query=supabase.from("bulbie_clips").select("id,user_id,video_url,caption,duration_seconds,views_count,created_at");
  if(clipsSort==="following"){
    if(!currentUser){feed.innerHTML='<div class="clips-empty card">Войди, чтобы смотреть видео подписок.</div>';return;}
    const {data:follows,error}=await supabase.from("bulbie_follows").select("following_id").eq("follower_id",currentUser.id);
    if(error){feed.textContent=error.message;return;}
    const ids=(follows||[]).map(x=>x.following_id);
    if(!ids.length){feed.innerHTML='<div class="clips-empty card">Подпишись на авторов — их Clips появятся здесь.</div>';return;}
    query=query.in("user_id",ids);
  }
  if(clipsSort==="saved"){
    if(!currentUser){feed.innerHTML='<div class="clips-empty card">Войди, чтобы открыть сохранённые Clips.</div>';return;}
    const {data:saves,error}=await supabase.from("bulbie_clip_saves").select("clip_id").eq("user_id",currentUser.id).order("created_at",{ascending:false});
    if(error){feed.textContent=error.message;return;}
    const ids=(saves||[]).map(x=>x.clip_id);
    if(!ids.length){feed.innerHTML='<div class="clips-empty card">Здесь появятся видео, которые ты сохранишь.</div>';return;}
    query=query.in("id",ids);
  }
  const {data:clips,error}=await query.order("created_at",{ascending:false}).limit(40);
  if(error){feed.innerHTML='<div class="clips-empty card">Не удалось загрузить Clips. Проверь миграцию supabase/bulbie-clips.sql.</div>';console.error("Bulbie Clips:",error);return;}
  if(!clips?.length){feed.innerHTML='<div class="clips-empty card"><strong>Пока нет Clips</strong><p>Стань первым автором короткого видео.</p><button type="button" class="primary-button" data-create-first-clip>Создать первый Clip</button></div>';return;}
  const ids=[...new Set(clips.map(x=>x.user_id))];
  const {data:profiles,error:profileError}=await supabase.from("bulbie_profiles").select("id,username,display_name,avatar_url,is_private").in("id",ids);
  if(profileError)console.warn("Clip profiles:",profileError.message);
  const map=new Map((profiles||[]).map(x=>[x.id,x]));
  let likedIds=new Set(),savedIds=new Set(),followedIds=new Set(),requestedIds=new Set(),likeCounts=new Map(),commentCounts=new Map();
  if(currentUser){
    const [likes,saves,follows,requests]=await Promise.all([
      supabase.from("bulbie_clip_likes").select("clip_id").eq("user_id",currentUser.id).in("clip_id",clips.map(x=>x.id)),
      supabase.from("bulbie_clip_saves").select("clip_id").eq("user_id",currentUser.id).in("clip_id",clips.map(x=>x.id)),
      supabase.from("bulbie_follows").select("following_id").eq("follower_id",currentUser.id).in("following_id",ids),
      supabase.from("bulbie_follow_requests").select("target_id").eq("requester_id",currentUser.id).in("target_id",ids)
    ]);
    likedIds=new Set((likes.data||[]).map(x=>x.clip_id));savedIds=new Set((saves.data||[]).map(x=>x.clip_id));followedIds=new Set((follows.data||[]).map(x=>x.following_id));requestedIds=new Set((requests.data||[]).map(x=>x.target_id));
  }
  const [allLikes,allComments]=await Promise.all([
    supabase.from("bulbie_clip_likes").select("clip_id").in("clip_id",clips.map(x=>x.id)),
    supabase.from("bulbie_clip_comments").select("clip_id").in("clip_id",clips.map(x=>x.id))
  ]);
  (allLikes.data||[]).forEach(x=>likeCounts.set(x.clip_id,(likeCounts.get(x.clip_id)||0)+1));
  (allComments.data||[]).forEach(x=>commentCounts.set(x.clip_id,(commentCounts.get(x.clip_id)||0)+1));
  feed.replaceChildren();
  clips.forEach(clip=>{
    const profile=map.get(clip.user_id)||{display_name:"Пользователь"};
    const card=document.createElement("article");card.className="clip-card";card.dataset.clipId=clip.id;card.dataset.ownerId=clip.user_id;
    const isOwn=currentUser?.id===clip.user_id,followed=followedIds.has(clip.user_id),requested=requestedIds.has(clip.user_id);
    const followLabel=isOwn?"":followed?"Вы подписаны":requested?"Запрос отправлен":profile.is_private?"＋ Запросить":"＋ Подписаться";
    card.innerHTML='<video class="clip-video" src="'+escapeHTML(clip.video_url)+'" playsinline muted loop preload="none"></video><div class="clip-video-shade"></div><button class="clip-play-toggle" type="button" aria-label="Пауза">Ⅱ</button><button class="clip-mute-toggle" type="button" aria-label="Включить звук">🔇</button><div class="clip-overlay"><div class="clip-author" data-profile-id="'+clip.user_id+'"><span class="avatar">'+avatarHTML(profile)+'</span><strong>'+escapeHTML(profile.display_name||"Пользователь")+'</strong><span>@'+escapeHTML(profile.username||"user")+'</span></div>'+(!isOwn?'<button class="clip-follow-button" type="button" data-clip-follow="'+clip.user_id+'" data-private="'+Boolean(profile.is_private)+'">'+followLabel+'</button>':'')+'<p class="clip-caption">'+renderHashtags(clip.caption||"").replace(/\n/g,"<br>")+'</p><div class="clip-meta"><span>▶ <b class="clip-view-count">'+Number(clip.views_count||0).toLocaleString("ru-RU")+'</b> просмотров</span><span>'+new Date(clip.created_at).toLocaleDateString("ru-RU",{day:"numeric",month:"short"})+'</span></div></div><aside class="clip-actions"><button type="button" class="clip-action-button '+(likedIds.has(clip.id)?"is-active":"")+'" data-clip-like="'+clip.id+'" aria-label="Нравится"><span>♥</span><b data-like-count="'+clip.id+'">'+(likeCounts.get(clip.id)||0)+'</b></button><button type="button" class="clip-action-button" data-clip-comments="'+clip.id+'" aria-label="Комментарии"><span>▤</span><b data-comment-count="'+clip.id+'">'+(commentCounts.get(clip.id)||0)+'</b></button><button type="button" class="clip-action-button '+(savedIds.has(clip.id)?"is-active":"")+'" data-clip-save="'+clip.id+'" aria-label="Сохранить"><span>▣</span><b>Сохранить</b></button><button class="clip-action-button" type="button" data-share-clip="'+clip.id+'" aria-label="Скопировать ссылку"><span>↗</span><b>Поделиться</b></button></aside><section class="clip-comments-panel" data-comments-panel="'+clip.id+'" hidden><header><strong>Комментарии</strong><button type="button" data-close-comments>×</button></header><div class="clip-comments-list" data-comments-list="'+clip.id+'"><p>Загружаем…</p></div><form class="clip-comment-form" data-comment-form="'+clip.id+'"><input name="comment" maxlength="1000" placeholder="Написать комментарий…" required><button type="submit">Отправить</button></form></section>';
    feed.append(card);
  });
  if(clipsObserver)clipsObserver.disconnect();
  clipsObserver=new IntersectionObserver(entries=>{
    entries.forEach(entry=>{
      const video=entry.target.querySelector("video");
      if(entry.isIntersecting&&entry.intersectionRatio>=0.65){video.play().catch(()=>{});const card=entry.target,id=card.dataset.clipId;if(currentUser&&card.dataset.ownerId!==currentUser.id&&!clipViewIds.has(id)){clipViewIds.add(id);supabase.rpc("bulbie_record_clip_view",{p_clip_id:id}).then(({error})=>{if(error){console.warn("Clip view:",error.message);return;}const count=card.querySelector(".clip-view-count");if(count)count.textContent=(Number(count.textContent.replace(/\D/g,""))+1).toLocaleString("ru-RU");});}}
      else video.pause();
    });
  },{root:feed,threshold:[0,0.65,0.9]});
  feed.querySelectorAll(".clip-card").forEach(card=>clipsObserver.observe(card));
}

function renderHashtags(value) {
  return escapeHTML(value).replace(/(^|\s)(#[A-Za-zА-Яа-яЁё0-9_]{2,30})/gu, (match, gap, tag) => gap + '<button type="button" class="hashtag-link" data-hashtag="' + tag.slice(1).toLowerCase() + '">' + tag + '</button>');
}
function showHashtag(tag) {
  activeHashtag = String(tag || "").replace(/^#/, "").toLowerCase();
  if (!/^[a-zа-яё0-9_]{2,30}$/iu.test(activeHashtag)) return;
  feedFilter = "all";
  document.querySelectorAll(".feed-tab").forEach(x => x.classList.remove("active"));
  $("feedHeading").textContent = "#" + activeHashtag;
  $("globalSearch").value = "#" + activeHashtag;
  $("searchResults").hidden = true;
  loadFeed();
  $("feed").scrollIntoView({behavior:"smooth",block:"start"});
}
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
  $("feelingButton").disabled = !enabled;
  $("composerHint").textContent = enabled ? "Публикации будут видны другим пользователям Bulbie." : "Войди в аккаунт, чтобы публиковать записи.";
}
function clearComposerMedia() {
  if (composerObjectUrl) URL.revokeObjectURL(composerObjectUrl);
  composerObjectUrl = null;
  selectedImage = null;
  $("photoInput").value = "";
  $("composerPreview").hidden = true;
  $("composerPreviewContent").replaceChildren();
}
function updateComposerPreview() {
  const text = $("postText").value.trim();
  $("postTextCounter").textContent = text.length + " / 500";
  const preview = $("composerPreview");
  const content = $("composerPreviewContent");
  content.replaceChildren();
  if (!text && !selectedImage) { preview.hidden = true; return; }
  preview.hidden = false;
  const copy = document.createElement("p");
  copy.className = "composer-preview-copy";
  copy.textContent = text || "Текст публикации появится здесь";
  content.append(copy);
  if (selectedImage) {
    const isVideo = selectedImage.type.startsWith("video/");
    composerObjectUrl = URL.createObjectURL(selectedImage);
    const media = document.createElement(isVideo ? "video" : "img");
    media.className = "composer-preview-media";
    media.src = composerObjectUrl;
    if (isVideo) { media.controls = true; media.preload = "metadata"; }
    media.alt = isVideo ? "Предпросмотр видео" : "Предпросмотр изображения";
    content.append(media);
  }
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
function identityProfile() {
  const emailName = currentUser?.email?.split("@")[0] || "";
  return currentProfile || {
    display_name: currentUser?.user_metadata?.display_name || emailName || "Гость",
    username: emailName.replace(/[^a-zA-Z0-9_]/g, "").slice(0, 24).toLowerCase() || "guest",
    avatar_url: null
  };
}
function updateAuthUI() {
  const profile = identityProfile();
  const name = profile.display_name || "Пользователь";
  const username = "@" + (profile.username || "user");
  $("authTrigger").textContent = currentUser ? "Выйти" : "Войти";
  $("profileAvatar").innerHTML = avatarHTML(profile);
  $("profileAvatar").title = currentUser ? "Мой профиль" : "Войти";
  $("profileAvatar").setAttribute("aria-label", currentUser ? "Мой профиль" : "Войти");
  $("currentMiniAvatar").innerHTML = avatarHTML(profile);
  $("currentMiniName").textContent = name;
  $("currentMiniUsername").textContent = username;
  $("currentWelcomeName").textContent = name;
  $("composerAvatar").innerHTML = avatarHTML(profile);
  setComposerEnabled(!!currentUser);
}
async function loadCurrentProfile() {
  currentProfile = null;
  if (!currentUser || !supabase) { updateAuthUI(); return; }
  const { data, error } = await supabase.from("bulbie_profiles")
    .select("id,username,display_name,avatar_url").eq("id", currentUser.id).maybeSingle();
  if (error) console.warn("Bulbie current profile:", error.message);
  currentProfile = data || null;
  updateAuthUI();
}
async function loadFeed() {
  const container = $("posts");
  if (!supabase) {
    container.innerHTML = '<div class="card post-card">Supabase не настроен. Проверь файл js/config.js.</div>';
    return;
  }
  let postQuery = supabase.from("bulbie_posts").select("id,user_id,body,image_url,media_type,created_at");
  if (feedFilter === "saved") {
    if (!currentUser) { container.innerHTML = '<div class="card post-card empty-feed">Войди, чтобы сохранять публикации.</div>'; return; }
    const { data: savedRows, error: savedError } = await supabase.from("bulbie_saved_posts").select("post_id").eq("user_id",currentUser.id);
    if (savedError) { toast(savedError.message); return; }
    const savedIds=(savedRows||[]).map(x=>x.post_id);
    if (!savedIds.length) { container.innerHTML = '<div class="card post-card empty-feed"><strong>Здесь пока пусто</strong><p>Нажимай на значок закладки под публикациями, чтобы сохранить их.</p></div>'; return; }
    postQuery=postQuery.in("id",savedIds);
  }
  if (activeHashtag) postQuery = postQuery.ilike("body", "%#" + activeHashtag + "%");
  if (feedFilter === "following") {
    if (!currentUser) { container.innerHTML = '<div class="card post-card empty-feed">Войди, чтобы видеть ленту подписок.</div>'; return; }
    const { data: follows, error: followError } = await supabase.from("bulbie_follows").select("following_id").eq("follower_id", currentUser.id);
    if (followError) { toast(followError.message); return; }
    const followedIds = (follows || []).map(item => item.following_id);
    if (!followedIds.length) { container.innerHTML = '<div class="card post-card empty-feed"><strong>Пока нет подписок</strong><p>Найди людей через поиск и подпишись на них.</p></div>'; return; }
    postQuery = postQuery.in("user_id", followedIds);
  }
  const { data: posts, error } = await postQuery.order("created_at", { ascending: false }).limit(40);
  if (error) {
    container.innerHTML = '<div class="card post-card">Не удалось загрузить ленту. Выполни миграцию supabase/bulbie.sql в Supabase SQL Editor.</div>';
    console.error("Bulbie feed:", error);
    return;
  }
  if (!posts?.length) {
    const emptyTitle = feedFilter === "following" ? "Пока нет публикаций от твоих подписок" : "Пока здесь тихо ✨";
    const emptyText = feedFilter === "following" ? "Найди людей через поиск, подпишись на них — и их новые публикации появятся здесь." : "Стань первым, кто поделится новостью в Bulbie.";
    container.innerHTML = '<div class="card post-card empty-feed"><strong>'+emptyTitle+'</strong><p>'+emptyText+'</p></div>';
    return;
  }
  const ids = posts.map(post => post.user_id);
  const postIds = posts.map(post => post.id);
  const postStats = new Map();
  const ownPostIds = currentUser ? posts.filter(post => post.user_id === currentUser.id).map(post => post.id) : [];
  if (ownPostIds.length) {
    const statsResult = await supabase.rpc("bulbie_get_my_post_stats", {p_post_ids: ownPostIds});
    if (statsResult.error) console.warn("Bulbie post stats:", statsResult.error.message);
    else (statsResult.data || []).forEach(item => postStats.set(item.post_id, item));
  }
  const [
    { data: profiles, error: profilesError },
    { data: likes, error: likesError },
    { data: reactions, error: reactionsError },
    { data: comments, error: commentsError },
    { data: saved, error: savedError }
  ] = await Promise.all([
    supabase.from("bulbie_profiles").select("id,username,display_name,avatar_url").in("id", ids),
    supabase.from("bulbie_likes").select("post_id,user_id").in("post_id", postIds),
    supabase.from("bulbie_reactions").select("post_id,user_id,reaction").in("post_id", postIds),
    supabase.from("bulbie_comments").select("id,post_id,user_id,body,created_at").in("post_id", postIds),
    currentUser ? supabase.from("bulbie_saved_posts").select("post_id").eq("user_id",currentUser.id).in("post_id",postIds) : Promise.resolve({data:[],error:null})
  ]);
  const feedDataError = profilesError || likesError || reactionsError || commentsError || savedError;
  if (feedDataError) {
    console.error("Bulbie post details:", feedDataError);
    toast("Не удалось загрузить реакции или комментарии: " + feedDataError.message);
    return;
  }
  const commenterIds=[...new Set((comments||[]).map(x=>x.user_id))];
  const commenterResult=commenterIds.length?await supabase.from("bulbie_profiles").select("id,username,display_name,avatar_url").in("id",commenterIds):{data:[]};
  savedPostIds=new Set((saved||[]).map(x=>x.post_id));
  $("feedHeading").textContent=activeHashtag?"#"+activeHashtag:(feedFilter==="saved"?"Сохранённое":"Лента");
  const profileMap = new Map([...(profiles || []), ...(commenterResult.data || [])].map(profile => [profile.id, profile]));
  const likeMap = new Map(), commentMap = new Map();
  (likes || []).forEach(item => likeMap.set(item.post_id, (likeMap.get(item.post_id) || []).concat(item.user_id)));
  const reactionMap = new Map();
  (reactions || []).forEach(item => reactionMap.set(item.post_id, (reactionMap.get(item.post_id) || []).concat(item)));
  (comments || []).forEach(item => commentMap.set(item.post_id, (commentMap.get(item.post_id) || []).concat(item)));
  container.replaceChildren();
  posts.forEach(post => {
    const profile = profileMap.get(post.user_id) || {};
    const name = profile.display_name || "Пользователь";
    const avatarMarkup = profile.avatar_url ? `<img src="${escapeHTML(profile.avatar_url)}" alt="" class="avatar-image">` : escapeHTML(name.slice(0,1).toUpperCase());
    const postLikes = likeMap.get(post.id) || [];
    const liked = currentUser && postLikes.includes(currentUser.id);
    const card = document.createElement("article");
    card.className = "post-card card";
    card.dataset.postId = post.id;
    card.dataset.userId = post.user_id;
    card.innerHTML = `
      <div class="post-head"><button class="avatar post-profile-link" type="button" data-profile-id="${post.user_id}">${avatarMarkup}</button><div class="post-author"><div class="post-author-top"><button class="author-name post-profile-link" type="button" data-profile-id="${post.user_id}">${escapeHTML(name)}</button></div><span class="post-time">${new Date(post.created_at).toLocaleString("ru-RU",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}</span></div><button class="more-button" type="button" aria-label="Действия с публикацией">${icon("more")}</button></div>
      ${post.body ? `<p class="post-copy">${renderHashtags(post.body).replace(/\n/g,"<br>")}</p>` : ""}
      ${post.image_url ? renderPostMedia(post) : ""}
      <div class="post-stats"><span>♡ ${(reactionMap.get(post.id) || []).length} реакций</span><span>${(commentMap.get(post.id) || []).length} комментариев</span>${currentUser?.id===post.user_id?`<span class="post-owner-analytics">Просмотры: ${postStats.get(post.id)?.views ?? 0}</span>`:""}</div>
      <div class="post-comments" id="comments-${post.id}" hidden>${(commentMap.get(post.id)||[]).map(comment=>{const author=profileMap.get(comment.user_id)||{display_name:"Пользователь"};return '<article class="post-comment"><span class="comment-avatar">'+avatarHTML(author)+'</span><div class="post-comment-copy"><strong>'+escapeHTML(author.display_name||"Пользователь")+'</strong><p>'+escapeHTML(comment.body).replace(/\n/g,"<br>")+'</p><time>'+new Date(comment.created_at).toLocaleString("ru-RU",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})+'</time></div></article>';}).join("")||'<p class="comments-empty">Пока нет комментариев. Будь первым!</p>'}</div>
      <div class="post-reactions">${["❤️","😂","🔥","😮"].map(emoji=>{const list=(reactionMap.get(post.id)||[]).filter(x=>x.reaction===emoji);const mine=list.some(x=>x.user_id===currentUser?.id);return list.length?'<button class="post-reaction '+(mine?'active':'')+'" type="button" data-reaction="'+emoji+'"><span class="emoji">'+emoji+'</span><span>'+list.length+'</span></button>':'';}).join("")}
        <div class="post-reaction-picker" aria-label="Добавить реакцию">${["❤️","😂","🔥","😮"].map(emoji=>'<button type="button" data-reaction="'+emoji+'" aria-label="Реакция '+emoji+'">'+emoji+'</button>').join("")}</div></div>
      <div class="post-actions"><button class="comment-button" type="button">${icon("message-square")} <span>Комментарии (${(commentMap.get(post.id) || []).length})</span></button><button class="share-button" type="button">${icon("share")} <span>Поделиться</span></button><button class="save-post-button ${savedPostIds.has(post.id)?"saved":""}" type="button" aria-label="${savedPostIds.has(post.id)?"Убрать из сохранённого":"Сохранить"}">${icon("bookmark")} <span>${savedPostIds.has(post.id)?"Сохранено":"Сохранить"}</span></button></div>`;
    container.append(card);
  });
  trackVisiblePostViews(container);
}

function trackVisiblePostViews(container) {
  if (!currentUser || !("IntersectionObserver" in window)) return;
  const cards = container.querySelectorAll("[data-post-id]");
  if (!cards.length) return;
  const observer = new IntersectionObserver(entries => {
    const visibleIds = entries.filter(entry => entry.isIntersecting)
      .map(entry => { observer.unobserve(entry.target); return entry.target.dataset.postId; });
    if (visibleIds.length) supabase.rpc("bulbie_record_post_views", {p_post_ids: visibleIds})
      .then(({error}) => { if (error) console.warn("Bulbie post views:", error.message); });
  }, {threshold: 0.1});
  cards.forEach(card => observer.observe(card));
}

function renderPostMedia(post) {
 const url=escapeHTML(post.image_url), type=post.media_type||(/\\.(mp4|webm|mov|m4v|avi|mkv)(?:$|\\?)/i.test(post.image_url)?"video":"image");
 if(type==="video")return '<button class="post-media-open" type="button" data-media-url="'+url+'" data-media-type="video" aria-label="Открыть видео"><video class="post-uploaded-image" src="'+url+'" muted playsinline preload="metadata"></video><span class="media-play">▶</span></button>';
 if(type==="image")return '<button class="post-media-open" type="button" data-media-url="'+url+'" data-media-type="image" aria-label="Открыть фотографию"><img class="post-uploaded-image" src="'+url+'" alt="Фотография публикации" loading="lazy"></button>';
 return '<a class="post-file-link" href="'+url+'" target="_blank" rel="noopener">Открыть или скачать файл</a>';
}
function closeProfile() { $("profileModal").hidden = true; openedProfile = null; }

let avatarCropSource = null;
let avatarCropObjectUrl = null;
function updateAvatarCropPreview() {
  const img = $("avatarCropImage");
  if (!img || !avatarCropSource) return;
  const zoom = Number($("avatarCropZoom").value || 1);
  const x = Number($("avatarCropX").value || 50) / 100;
  const y = Number($("avatarCropY").value || 50) / 100;
  const side = Math.min(avatarCropSource.naturalWidth, avatarCropSource.naturalHeight);
  const cropSide = side / zoom;
  const frame = $("avatarCropFrame");
  const frameSize = frame.clientWidth || 220;
  img.style.width = (avatarCropSource.naturalWidth / cropSide * frameSize) + "px";
  img.style.height = (avatarCropSource.naturalHeight / cropSide * frameSize) + "px";
  img.style.left = (-((avatarCropSource.naturalWidth - cropSide) * x) / cropSide * frameSize) + "px";
  img.style.top = (-((avatarCropSource.naturalHeight - cropSide) * y) / cropSide * frameSize) + "px";
}
function resetAvatarCrop() {
  $("avatarCropZoom").value = "1";
  $("avatarCropX").value = "50";
  $("avatarCropY").value = "50";
  updateAvatarCropPreview();
}
function loadAvatarCrop(file) {
  if (avatarCropObjectUrl) URL.revokeObjectURL(avatarCropObjectUrl);
  avatarCropObjectUrl = URL.createObjectURL(file);
  avatarCropSource = new Image();
  avatarCropSource.onload = () => {
    $("avatarCropImage").src = avatarCropObjectUrl;
    $("avatarCropPanel").hidden = false;
    resetAvatarCrop();
  };
  avatarCropSource.onerror = () => toast("Не удалось открыть это изображение.");
  avatarCropSource.src = avatarCropObjectUrl;
}
async function createCroppedAvatarFile(file) {
  if (!avatarCropSource || !avatarCropSource.naturalWidth) return file;
  const zoom = Number($("avatarCropZoom").value || 1);
  const x = Number($("avatarCropX").value || 50) / 100;
  const y = Number($("avatarCropY").value || 50) / 100;
  const side = Math.min(avatarCropSource.naturalWidth, avatarCropSource.naturalHeight);
  const cropSide = side / zoom;
  const sx = (avatarCropSource.naturalWidth - cropSide) * x;
  const sy = (avatarCropSource.naturalHeight - cropSide) * y;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(avatarCropSource, sx, sy, cropSide, cropSide, 0, 0, 512, 512);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", .9));
  if (!blob) throw new Error("Не удалось обрезать аватар.");
  return new File([blob], "avatar-cropped.jpg", {type:"image/jpeg"});
}

function avatarHTML(profile) {
  return profile.avatar_url
    ? '<img class="avatar-image" src="' + escapeHTML(profile.avatar_url) + '" alt="">'
    : escapeHTML((profile.display_name || "?").slice(0,1).toUpperCase());
}
async function openProfile(userId, fromTopActions = false) {
  if (!supabase) return;
  const { data: profile, error } = await supabase.from("bulbie_profiles").select("id,username,display_name,bio,avatar_url,cover_url,is_private").eq("id", userId).maybeSingle();
  if (error || !profile) return toast(error?.message || "Профиль не найден.");
  openedProfile = profile;
  const own = currentUser?.id === userId;
  const [{ count: postsCount }, { count: followersCount }, { count: followingCount }, { data: followRow }, { data: requestRow }, { data: blockRow }, { data: blockedByRow }] = await Promise.all([
    supabase.from("bulbie_posts").select("id", { count:"exact", head:true }).eq("user_id", userId),
    supabase.from("bulbie_follows").select("follower_id", { count:"exact", head:true }).eq("following_id", userId),
    supabase.from("bulbie_follows").select("following_id", { count:"exact", head:true }).eq("follower_id", userId),
    currentUser && !own ? supabase.from("bulbie_follows").select("follower_id").eq("follower_id",currentUser.id).eq("following_id",userId).maybeSingle() : Promise.resolve({data:null}),
    currentUser && !own ? supabase.from("bulbie_follow_requests").select("requester_id").eq("requester_id",currentUser.id).eq("target_id",userId).maybeSingle() : Promise.resolve({data:null}),
    currentUser && !own ? supabase.from("bulbie_blocks").select("blocked_id").eq("blocker_id",currentUser.id).eq("blocked_id",userId).maybeSingle() : Promise.resolve({data:null}),
    currentUser && !own ? supabase.from("bulbie_blocks").select("blocker_id").eq("blocker_id",userId).eq("blocked_id",currentUser.id).maybeSingle() : Promise.resolve({data:null})
  ]);
  $("profileModalTitle").textContent = profile.display_name || "Пользователь";
  $("profileModalUsername").textContent = "@" + (profile.username || "user");
  $("profileModalBio").textContent = profile.bio || "Пока ничего не рассказал о себе.";
  $("profileModalAvatar").innerHTML = avatarHTML(profile);
  $("profileCover").style.backgroundImage = profile.cover_url ? `linear-gradient(0deg,rgba(24,18,48,.12),rgba(24,18,48,.12)),url("${String(profile.cover_url).replace(/["\\]/g, "")}")` : "";
  $("profilePostsCount").textContent = postsCount || 0;
  $("profileFollowersCount").textContent = followersCount || 0;
  $("profileFollowingCount").textContent = followingCount || 0;
  $("profileEditForm").hidden = !(own && currentUser && fromTopActions);
  $("profileEditForm").querySelectorAll("input,button").forEach(control=>control.disabled=!own);
  const blocked = !!blockRow || !!blockedByRow;
  $("profileFollowButton").hidden = own || !currentUser || blocked;
  $("profileMessageButton").hidden = own || !currentUser || blocked;
  $("profileBlockButton").hidden = own || !currentUser;
  $("profileBlockButton").textContent = blockRow ? "Разблокировать" : "Заблокировать";
  $("profileBlockButton").disabled = !!blockedByRow;
  $("profileFollowButton").textContent = followRow ? "Вы подписаны ✓" : requestRow ? "Отменить запрос" : profile.is_private ? "Запросить подписку" : "Подписаться";
  $("profilePrivate").checked = !!profile.is_private;
  $("profileCoverInput").value = "";
  $("profileAvatarInput").value = "";
  $("profileDisplayName").value = profile.display_name || "";
  $("profileUsername").value = profile.username || "";
  $("profileBio").value = profile.bio || "";
  $("profileEditMessage").textContent = "";
  $("profileModal").hidden = false;
  if (own && currentUser) await loadFollowRequests();
  if(profile.is_private && !own && !followRow){
    $("profilePostsList").innerHTML='<p class="messages-empty">Это закрытый профиль. Отправь запрос на подписку, чтобы увидеть публикации.</p>';
    $("profileHighlightsList").innerHTML='<p class="highlight-empty">Подборки доступны подписчикам.</p>';
  } else {
    await loadProfilePosts(userId);
    await loadProfileHighlights(userId, own);
  }
  $("highlightCreator").hidden = true;
}
async function loadProfilePosts(userId) {
  const box = $("profilePostsList");
  if (!box) return;
  box.innerHTML = '<p class="messages-empty">Загружаем публикации…</p>';
  const { data, error } = await supabase.from("bulbie_posts").select("id,body,image_url,media_type,created_at").eq("user_id", userId).order("created_at", { ascending:false }).limit(30);
  if (error) { box.innerHTML = '<p class="messages-empty">Не удалось загрузить публикации.</p>'; return; }
  if (!data?.length) { box.innerHTML = '<p class="messages-empty">У этого пользователя пока нет публикаций.</p>'; return; }
  box.replaceChildren();
  data.forEach(post => {
    const card = document.createElement("article"); card.className = "profile-post-card";
    const date = document.createElement("time"); date.textContent = new Date(post.created_at).toLocaleString("ru-RU", { day:"numeric", month:"long", year:"numeric" }); card.append(date);
    if (post.body) { const body = document.createElement("p"); body.textContent = post.body; card.append(body); }
    if (post.image_url) { const media = document.createElement(post.media_type === "video" ? "video" : "img"); media.src = post.image_url; media.className = "profile-post-media"; if (media.tagName === "VIDEO") { media.controls = true; media.playsInline = true; } else media.alt = "Медиа публикации"; card.append(media); }
    box.append(card);
  });
}
async function loadProfileHighlights(userId, ownProfile = false) {
  const box = $("profileHighlightsList");
  if (!box) return;
  box.innerHTML = '<p class="highlight-empty">Загружаем подборки…</p>';
  const { data: highlights, error } = await supabase.from("bulbie_highlights").select("id,title,cover_url,created_at").eq("user_id", userId).order("created_at", { ascending:false });
  if (error) {
    box.innerHTML = '<p class="highlight-empty">Подборки станут доступны после настройки базы данных.</p>';
    return;
  }
  if (!highlights?.length) {
    box.innerHTML = ownProfile ? '<p class="highlight-empty">Создай первую подборку из своих историй.</p>' : '<p class="highlight-empty">Пока нет сохранённых историй.</p>';
    return;
  }
  const { data: items } = await supabase.from("bulbie_highlight_items").select("highlight_id,media_url,media_type").in("highlight_id", highlights.map(x => x.id)).order("position", { ascending:true });
  const firstByHighlight = new Map();
  (items || []).forEach(item => { if (!firstByHighlight.has(item.highlight_id)) firstByHighlight.set(item.highlight_id,item); });
  box.replaceChildren();
  highlights.forEach(highlight => {
    const first = firstByHighlight.get(highlight.id);
    const button = document.createElement("button"); button.type = "button"; button.className = "profile-highlight";
    const cover = document.createElement("span"); cover.className = "profile-highlight-cover";
    if (highlight.cover_url || first?.media_url) {
      const media = document.createElement(first?.media_type === "video" && !highlight.cover_url ? "video" : "img");
      media.src = highlight.cover_url || first.media_url;
      if (media.tagName === "IMG") media.alt = "";
      else { media.muted = true; media.playsInline = true; }
      cover.append(media);
    } else cover.textContent = "✦";
    const title = document.createElement("span"); title.textContent = highlight.title;
    button.append(cover,title);
    button.addEventListener("click", () => openProfileHighlight(highlight.id, userId));
    box.append(button);
  });
}
async function openProfileHighlight(highlightId, userId) {
  const [{ data: items, error }, { data: profile }] = await Promise.all([
    supabase.from("bulbie_highlight_items").select("media_url,media_type,caption,story_created_at,position").eq("highlight_id", highlightId).order("position", { ascending:true }),
    supabase.from("bulbie_profiles").select("id,display_name,username,avatar_url").eq("id",userId).maybeSingle()
  ]);
  if (error || !items?.length) return toast(error?.message || "В этой подборке пока нет историй.");
  const group = items.map(item => ({...item,created_at:item.story_created_at,profile:profile || {display_name:"Пользователь"},user_id:null,isHighlight:true}));
  storyViewerIndex = 0;
  await showStory(group,0);
}
function openHighlightCreator() {
  if (!currentUser || openedProfile?.id !== currentUser.id) return;
  const choices = $("highlightStoryChoices");
  const stories = activeStories.filter(story => story.user_id === currentUser.id);
  $("highlightCreator").hidden = false;
  $("highlightTitle").value = "";
  choices.replaceChildren();
  if (!stories.length) {
    choices.innerHTML = '<p class="highlight-empty">Сначала опубликуй историю. Её можно добавить в подборку в течение 24 часов.</p>';
    $("saveHighlightButton").disabled = true;
    return;
  }
  $("saveHighlightButton").disabled = false;
  stories.forEach(story => {
    const label = document.createElement("label"); label.className = "highlight-story-choice";
    const checkbox = document.createElement("input"); checkbox.type = "checkbox"; checkbox.value = story.id;
    const media = document.createElement(story.media_type === "video" ? "video" : "img"); media.src = story.media_url;
    if (media.tagName === "VIDEO") { media.muted = true; media.playsInline = true; } else media.alt = "";
    const caption = document.createElement("span"); caption.textContent = story.caption || new Date(story.created_at).toLocaleString("ru-RU",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
    label.append(checkbox,media,caption); choices.append(label);
  });
}
async function saveProfileHighlight() {
  if (!currentUser || openedProfile?.id !== currentUser.id) return;
  const title = $("highlightTitle").value.trim();
  const selectedIds = [...$("highlightStoryChoices").querySelectorAll('input[type="checkbox"]:checked')].map(x=>x.value);
  if (!title || title.length > 30) return toast("Укажи название подборки (до 30 символов).");
  if (!selectedIds.length) return toast("Выбери хотя бы одну историю.");
  const stories = selectedIds.map(id=>activeStories.find(story=>story.id===id)).filter(Boolean);
  if (!stories.length) return toast("Выбранные истории уже недоступны. Обнови страницу.");
  const button = $("saveHighlightButton"); button.disabled = true; button.textContent = "Сохраняем…";
  try {
    const { data: highlight, error } = await supabase.from("bulbie_highlights").insert({user_id:currentUser.id,title,cover_url:stories[0].media_url}).select("id").single();
    if (error) throw error;
    const rows = stories.map((story,position)=>({highlight_id:highlight.id,user_id:currentUser.id,media_url:story.media_url,media_type:story.media_type,caption:story.caption || "",story_created_at:story.created_at,position}));
    const result = await supabase.from("bulbie_highlight_items").insert(rows);
    if (result.error) {
      await supabase.from("bulbie_highlights").delete().eq("id",highlight.id).eq("user_id",currentUser.id);
      throw result.error;
    }
    $("highlightCreator").hidden = true;
    toast("Подборка добавлена в профиль.");
    await loadProfileHighlights(currentUser.id,true);
  } catch(error) { toast(error.message || "Не удалось создать подборку."); }
  finally { button.disabled = false; button.textContent = "Сохранить"; }
}
async function loadFriends() {
  if (!currentUser) return openAuth();
  const box = $("friendsList"); box.innerHTML = '<p class="messages-empty">Загружаем подписки…</p>';
  $("friendsModal").hidden = false;
  const { data: follows, error } = await supabase.from("bulbie_follows").select("following_id").eq("follower_id", currentUser.id).order("created_at", { ascending:false });
  if (error) { box.innerHTML = '<p class="messages-empty">Не удалось загрузить подписки. Попробуй ещё раз.</p>'; return; }
  const ids = [...new Set((follows || []).map(row => row.following_id).filter(Boolean))];
  if (!ids.length) { box.innerHTML = '<div class="friends-empty"><strong>Пока здесь никого нет</strong><p>Найди интересных людей через поиск и подпишись на них — они появятся здесь.</p></div>'; return; }
  const { data: profiles, error: profilesError } = await supabase.from("bulbie_profiles").select("id,username,display_name,avatar_url,bio").in("id", ids);
  if (profilesError) { box.innerHTML = '<p class="messages-empty">Не удалось загрузить профили.</p>'; return; }
  const map = new Map((profiles || []).map(profile => [profile.id, profile])); box.replaceChildren();
  ids.forEach(id => {
    const profile = map.get(id); if (!profile) return;
    const row = document.createElement("article"); row.className = "friend-row";
    const main = document.createElement("button"); main.type = "button"; main.className = "friend-main";
    const avatar = document.createElement("span"); avatar.className = "avatar"; avatar.innerHTML = avatarHTML(profile);
    const info = document.createElement("span"); info.className = "friend-info";
    const name = document.createElement("strong"); name.textContent = profile.display_name || "Пользователь";
    const username = document.createElement("small"); username.textContent = "@" + (profile.username || "user");
    const bio = document.createElement("span"); bio.className = "friend-bio"; bio.textContent = profile.bio || "Профиль Bulbie"; info.append(name, username, bio); main.append(avatar, info);
    main.addEventListener("click", () => { $("friendsModal").hidden = true; openProfile(id); });
    const message = document.createElement("button"); message.type = "button"; message.className = "friend-message"; message.textContent = "Написать"; message.addEventListener("click", () => { $("friendsModal").hidden = true; openMessages(id); });
    row.append(main, message); box.append(row);
  });
}
async function openMessages(withUserId) {
  if (!currentUser) return openAuth();
  $("messagesModal").hidden = false;
  await loadConversations();
  if (withUserId && withUserId !== currentUser.id) await openChat(withUserId);
}
function closeMessages() { stopTypingChannel(); $("messagesModal").hidden = true; activeChatUser = null; $("messagesModal").querySelector(".messages-dialog").classList.remove("chat-open"); }
function messageOtherId(m) { return m.sender_id === currentUser.id ? m.recipient_id : m.sender_id; }
async function loadConversations() {
  if (!currentUser || !supabase) return;
  const list = $("conversationList");
  const r = await supabase.from("bulbie_messages").select("id,sender_id,recipient_id,body,created_at,read_at,edited_at,media_url,media_type,duration_seconds").or("sender_id.eq."+currentUser.id+",recipient_id.eq."+currentUser.id).order("created_at",{ascending:false}).limit(300);
  if (r.error) { list.innerHTML = '<p class="messages-empty">Не удалось загрузить сообщения. Проверь supabase/bulbie.sql.</p>'; return; }
  const latest = new Map(), unread = new Map();
  (r.data||[]).forEach(m=>{const id=messageOtherId(m);if(!latest.has(id))latest.set(id,m);if(m.recipient_id===currentUser.id&&!m.read_at)unread.set(id,(unread.get(id)||0)+1);});
  const ids=[...latest.keys()];
  const pr=ids.length?await supabase.from("bulbie_profiles").select("id,username,display_name,avatar_url").in("id",ids):{data:[]};
  const map=new Map((pr.data||[]).map(p=>[p.id,p]));
  conversationsCache=ids.map(id=>({id:id,profile:map.get(id)||{id:id,display_name:"Пользователь"},message:latest.get(id),unread:unread.get(id)||0}));
  const total=[...unread.values()].reduce((a,b)=>a+b,0);$("unreadCount").textContent=total>99?"99+":String(total);$("unreadCount").hidden=!total;renderConversationList();
}
function renderConversationList() {
  const list=$("conversationList"),q=$("messageSearch").value.trim().toLowerCase();list.replaceChildren();
  const rows=conversationsCache.filter(x=>(x.profile.display_name+" "+(x.profile.username||"")).toLowerCase().includes(q));
  if(!rows.length){list.innerHTML='<p class="messages-empty">Диалогов пока нет. Найди человека и напиши первым!</p>';return;}
  rows.forEach(x=>{const b=document.createElement("button");b.type="button";b.className="conversation-item"+(activeChatUser===x.id?" active":"");const a=document.createElement("span");a.className="avatar presence-avatar";a.dataset.onlineUser=x.id;a.innerHTML=avatarHTML(x.profile);const c=document.createElement("span");c.className="conversation-copy";const n=document.createElement("strong");n.textContent=x.profile.display_name||"Пользователь";const p=document.createElement("small");p.textContent=x.message.media_type==="audio"?"🎤 Голосовое сообщение":x.message.body;c.append(n,p);const meta=document.createElement("span");meta.className="conversation-meta";meta.textContent=new Date(x.message.created_at).toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"})+(x.unread?" · "+x.unread:"");b.append(a,c,meta);b.addEventListener("click",()=>openChat(x.id));list.append(b);});
}
async function openChat(id) {
  if(!currentUser||id===currentUser.id)return;activeChatUser=id;
  const r=await supabase.from("bulbie_profiles").select("id,username,display_name,avatar_url").eq("id",id).maybeSingle();if(r.error||!r.data)return toast("Не удалось открыть профиль.");
  const p=r.data;stopTypingChannel();$("messagesModal").querySelector(".messages-dialog").classList.add("chat-open");
  $("chatPanel").innerHTML='<header class="chat-header"><button class="chat-back" type="button" aria-label="Назад">‹</button><span class="avatar presence-avatar" data-online-user="'+p.id+'">'+avatarHTML(p)+'</span><span class="chat-heading-copy"><strong>'+escapeHTML(p.display_name||"Пользователь")+'</strong><small id="chatOnlineStatus">Не в сети</small></span><span class="chat-call-actions"><button type="button" class="chat-call-button" id="audioCallButton" title="Аудиозвонок">☎</button><button type="button" class="chat-call-button" id="videoCallButton" title="Видеозвонок">▣</button></span></header><div class="chat-messages" id="chatMessages"></div><div class="chat-typing-status" id="chatTypingStatus" aria-live="polite"></div><form class="chat-compose" id="chatForm"><textarea id="chatText" rows="1" maxlength="2000" placeholder="Напиши сообщение…"></textarea><button class="voice-record-button" id="voiceRecordButton" type="button" aria-label="Записать голосовое сообщение" title="Записать голосовое сообщение">🎙</button><span class="voice-record-status" id="voiceRecordStatus" aria-live="polite"></span><button class="primary-button" type="submit">'+icon("send")+'</button></form>';
  startTypingChannel(id);await loadChatMessages(id);$("chatForm").addEventListener("submit",sendChatMessage);$("voiceRecordButton").addEventListener("click",toggleVoiceRecording);
  $("chatText").addEventListener("input",()=>{broadcastTyping(true);clearTimeout(typingTimer);typingTimer=setTimeout(()=>broadcastTyping(false),1200);});
  $("chatPanel").querySelector(".chat-back").addEventListener("click",()=>{$("messagesModal").querySelector(".messages-dialog").classList.remove("chat-open");stopTypingChannel();});
  $("audioCallButton").addEventListener("click",()=>startBulbieCall("audio",p));$("videoCallButton").addEventListener("click",()=>startBulbieCall("video",p));updateOnlineIndicators();
}
async function loadChatMessages(id) {
  if(!id||!currentUser)return;
  const r=await supabase.from("bulbie_messages").select("id,sender_id,recipient_id,body,created_at,read_at,edited_at,media_url,media_type,duration_seconds").or("and(sender_id.eq."+currentUser.id+",recipient_id.eq."+id+"),and(sender_id.eq."+id+",recipient_id.eq."+currentUser.id+")").order("created_at",{ascending:true}).limit(200);
  const box=$("chatMessages");if(!box||activeChatUser!==id)return;if(r.error){box.textContent="Не удалось загрузить переписку.";return;}box.replaceChildren();
  if(!r.data?.length)box.innerHTML='<p class="messages-empty">Это начало вашей переписки. Поздоровайся! 👋</p>';
  (r.data||[]).forEach(m=>{const b=document.createElement("div");b.className="chat-bubble "+(m.sender_id===currentUser.id?"mine":"theirs");const p=document.createElement("p");const cm=/^BULBIE_CALL\|(audio|video)\|([a-f0-9-]{36})$/i.exec(m.body||"");if(cm){p.textContent=cm[1]==="audio"?"📞 Входящий аудиозвонок":"📹 Входящий видеозвонок";if(m.sender_id!==currentUser.id){const a=document.createElement("button");a.type="button";a.className="call-join-button";a.textContent="Присоединиться";a.addEventListener("click",()=>joinBulbieCall(cm[2],cm[1],m.sender_id));p.append(a);}else{const s=document.createElement("small");s.textContent="Ожидает подключения собеседника";p.append(s);}}else p.textContent=m.body;if(m.media_type==="audio"&&m.media_url){const audio=document.createElement("audio");audio.controls=true;audio.preload="none";audio.src=m.media_url;audio.className="chat-voice-audio";b.append(p,audio);}else b.append(p);const t=document.createElement("time");t.textContent=new Date(m.created_at).toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"})+(m.edited_at?" · изменено":"")+(m.sender_id===currentUser.id?(m.read_at?" · Прочитано":" · Отправлено"):"");b.append(t);if(m.sender_id===currentUser.id){const actions=document.createElement("div");actions.className="chat-message-actions";const edit=document.createElement("button");edit.type="button";edit.textContent="Изменить";edit.dataset.editMessage=m.id;const del=document.createElement("button");del.type="button";del.textContent="Удалить";del.dataset.deleteMessage=m.id;if(m.media_type!=="audio")actions.append(edit);actions.append(del);b.append(actions);}box.append(b);});box.scrollTop=box.scrollHeight;
  updateOnlineIndicators();
  const unread=(r.data||[]).filter(m=>m.recipient_id===currentUser.id&&!m.read_at).map(m=>m.id);if(unread.length){await supabase.from("bulbie_messages").update({read_at:new Date().toISOString()}).in("id",unread);await loadConversations();}
}
async function sendChatMessage(e) {
  e.preventDefault();const body=$("chatText").value.trim(),recipient=activeChatUser;if(!body||!recipient)return;
  const b=$("chatForm").querySelector('button[type="submit"]');b.disabled=true;
  const r=await supabase.from("bulbie_messages").insert({sender_id:currentUser.id,recipient_id:recipient,body:body});
  if(r.error)toast(r.error.message);else{$("chatText").value="";broadcastTyping(false);await loadChatMessages(recipient);await loadConversations();}
  b.disabled=false;
}
let activeBulbieCall=null;
const BULBIE_ICE_SERVERS=[{urls:"stun:stun.l.google.com:19302"},{urls:"stun:stun1.l.google.com:19302"}];
function setCallStatus(message){const el=$("bulbieCallStatus");if(el)el.textContent=message;}
function showBulbieCall(kind){
  const modal=$("bulbieCallModal");if(!modal)return;
  $("bulbieCallTitle").textContent=kind==="audio"?"Аудиозвонок":"Видеозвонок";
  modal.hidden=false;document.body.classList.add("call-open");
}
function sendCallSignal(payload){
  if(activeBulbieCall?.channel)activeBulbieCall.channel.send({type:"broadcast",event:"signal",payload:{...payload,from:currentUser.id}});
}
async function createCallPeer(){
  const call=activeBulbieCall;if(!call||call.pc)return;
  const pc=new RTCPeerConnection({iceServers:BULBIE_ICE_SERVERS});
  call.pc=pc;call.remoteStream=new MediaStream();
  $("bulbieRemoteVideo").srcObject=call.remoteStream;
  $("bulbieLocalVideo").srcObject=call.localStream;
  $("bulbieLocalVideo").muted=true;
  call.localStream.getTracks().forEach(track=>pc.addTrack(track,call.localStream));
  pc.ontrack=event=>{event.streams[0]?.getTracks().forEach(track=>call.remoteStream.addTrack(track));$("bulbieRemoteVideo").play().catch(()=>{});};
  pc.onicecandidate=event=>{if(event.candidate)sendCallSignal({type:"candidate",candidate:event.candidate});};
  pc.onconnectionstatechange=()=>{
    if(!activeBulbieCall||activeBulbieCall!==call)return;
    const state=pc.connectionState;
    if(state==="connected")setCallStatus("Соединение установлено");
    else if(state==="connecting")setCallStatus("Подключаемся…");
    else if(state==="failed")setCallStatus("Не удалось соединиться. Возможно, нужен TURN-сервер.");
    else if(state==="disconnected")setCallStatus("Связь прервана…");
  };
}
async function setupCallChannel(room,peerId){
  const channel=supabase.channel("bulbie-call-"+room);
  activeBulbieCall.channel=channel;activeBulbieCall.peerId=peerId;
  channel.on("broadcast",{event:"signal"},async({payload})=>{
    const call=activeBulbieCall;if(!call||call.channel!==channel||!payload||payload.from!==peerId)return;
    try{
      if(payload.type==="ready"&&call.role==="caller"&&!call.offerSent){
        await createCallPeer();
        const offer=await call.pc.createOffer();await call.pc.setLocalDescription(offer);
        call.offerSent=true;sendCallSignal({type:"offer",description:call.pc.localDescription});
        setCallStatus("Вызов отправлен. Ожидаем соединения…");
      }else if(payload.type==="offer"&&call.role==="callee"){
        await createCallPeer();await call.pc.setRemoteDescription(payload.description);
        for(const candidate of call.pendingCandidates.splice(0))await call.pc.addIceCandidate(candidate);
        const answer=await call.pc.createAnswer();await call.pc.setLocalDescription(answer);
        sendCallSignal({type:"answer",description:call.pc.localDescription});
        setCallStatus("Подключаемся к собеседнику…");
      }else if(payload.type==="answer"&&call.role==="caller"&&call.pc){
        await call.pc.setRemoteDescription(payload.description);
        for(const candidate of call.pendingCandidates.splice(0))await call.pc.addIceCandidate(candidate);
      }else if(payload.type==="candidate"){
        if(call.pc?.remoteDescription)await call.pc.addIceCandidate(payload.candidate);
        else call.pendingCandidates.push(payload.candidate);
      }else if(payload.type==="hangup"){
        setCallStatus("Собеседник завершил звонок");setTimeout(closeBulbieCall,900);
      }
    }catch(error){console.error("Bulbie WebRTC signal:",error);setCallStatus("Ошибка соединения: "+(error.message||"попробуй ещё раз"));}
  });
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error("Не удалось подключиться к каналу звонка")),12000);
    channel.subscribe(status=>{if(status==="SUBSCRIBED"){clearTimeout(timer);resolve();}else if(status==="CHANNEL_ERROR"||status==="TIMED_OUT"){clearTimeout(timer);reject(new Error("Канал звонка недоступен: "+status));}});
  });
}
async function getCallMedia(kind){
  if(!navigator.mediaDevices?.getUserMedia)throw new Error("Браузер не поддерживает звонки. Открой сайт по HTTPS.");
  return navigator.mediaDevices.getUserMedia({audio:true,video:kind==="video"?{facingMode:"user"}:false});
}
async function startBulbieCall(kind,profile){
  if(!currentUser||!profile?.id||!supabase)return;
  if(activeBulbieCall)return toast("Сначала заверши текущий звонок.");
  const room=crypto.randomUUID();
  try{
    const localStream=await getCallMedia(kind);
    activeBulbieCall={room,kind,role:"caller",localStream,pc:null,channel:null,peerId:profile.id,pendingCandidates:[],offerSent:false};
    showBulbieCall(kind);$("bulbieLocalVideo").hidden=kind!=="video";$("bulbieRemoteVideo").hidden=kind!=="video";
    setCallStatus("Ожидаем подключения собеседника…");
    await setupCallChannel(room,profile.id);
    const {error}=await supabase.from("bulbie_messages").insert({sender_id:currentUser.id,recipient_id:profile.id,body:"BULBIE_CALL|"+kind+"|"+room});
    if(error)throw error;
    await loadChatMessages(profile.id);await loadConversations();
    toast("Приглашение на звонок отправлено.");
  }catch(error){console.error("Bulbie call start:",error);toast(error.message||"Не удалось начать звонок.");closeBulbieCall();}
}
async function joinBulbieCall(room,kind,peerId){
  if(!currentUser||!supabase||activeBulbieCall)return;
  try{
    const localStream=await getCallMedia(kind);
    activeBulbieCall={room,kind,role:"callee",localStream,pc:null,channel:null,peerId,pendingCandidates:[],offerSent:false};
    showBulbieCall(kind);$("bulbieLocalVideo").hidden=kind!=="video";$("bulbieRemoteVideo").hidden=kind!=="video";
    $("bulbieLocalVideo").srcObject=localStream;setCallStatus("Соединяемся…");
    await setupCallChannel(room,peerId);
    sendCallSignal({type:"ready"});
  }catch(error){console.error("Bulbie call join:",error);toast(error.message||"Не удалось присоединиться к звонку.");closeBulbieCall();}
}
function closeBulbieCall(){
  const call=activeBulbieCall;activeBulbieCall=null;
  if(call?.channel){Promise.resolve(call.channel.send({type:"broadcast",event:"signal",payload:{type:"hangup",from:currentUser?.id}})).catch(()=>{}).finally(()=>supabase.removeChannel(call.channel));}
  if(call?.pc){call.pc.ontrack=null;call.pc.close();}
  call?.localStream?.getTracks().forEach(track=>track.stop());
  $("bulbieLocalVideo").srcObject=null;$("bulbieRemoteVideo").srcObject=null;
  $("bulbieCallModal").hidden=true;document.body.classList.remove("call-open");
}
function toggleCallMicrophone(){
  const track=activeBulbieCall?.localStream?.getAudioTracks()[0];if(!track)return;
  track.enabled=!track.enabled;$("toggleCallMic").textContent=track.enabled?"Микрофон":"Включить звук";
}
function toggleCallCamera(){
  const track=activeBulbieCall?.localStream?.getVideoTracks()[0];if(!track)return;
  track.enabled=!track.enabled;$("toggleCallCamera").textContent=track.enabled?"Камера":"Включить камеру";
}
let voiceRecorder=null,voiceStream=null,voiceChunks=[],voiceStartedAt=0;
async function toggleVoiceRecording() {
  const button=$("voiceRecordButton");
  if(voiceRecorder?.state==="recording"){voiceRecorder.stop();button.disabled=true;return;}
  if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==="undefined")return toast("Запись голоса не поддерживается этим браузером.");
  try {
    voiceStream=await navigator.mediaDevices.getUserMedia({audio:true});
    const mime=["audio/webm;codecs=opus","audio/ogg;codecs=opus","audio/mp4"].find(type=>MediaRecorder.isTypeSupported(type));
    voiceRecorder=new MediaRecorder(voiceStream,mime?{mimeType:mime}:{});
    voiceChunks=[];voiceStartedAt=Date.now();
    voiceRecorder.ondataavailable=event=>{if(event.data?.size)voiceChunks.push(event.data);};
    voiceRecorder.onstop=async()=>{
      const duration=Math.max(1,Math.round((Date.now()-voiceStartedAt)/1000));
      const blob=new Blob(voiceChunks,{type:voiceRecorder.mimeType||"audio/webm"});
      voiceStream?.getTracks().forEach(track=>track.stop());voiceStream=null;voiceRecorder=null;voiceChunks=[];
      button.disabled=false;button.classList.remove("recording");button.textContent="🎙";
      $("voiceRecordStatus").textContent="Отправляем голосовое…";
      if(duration>600){$("voiceRecordStatus").textContent="";return toast("Максимальная длительность голосового сообщения — 10 минут.");}
      if(blob.size>20*1024*1024){$("voiceRecordStatus").textContent="";return toast("Голосовое сообщение не должно превышать 20 МБ.");}
      await uploadVoiceMessage(blob,duration);
      $("voiceRecordStatus").textContent="";
    };
    voiceRecorder.start();button.classList.add("recording");button.textContent="■";
    $("voiceRecordStatus").textContent="Идёт запись… нажми ■ для отправки";
  } catch(error) {
    voiceStream?.getTracks().forEach(track=>track.stop());voiceStream=null;
    toast(error.name==="NotAllowedError"?"Разреши доступ к микрофону в браузере.":error.message||"Не удалось начать запись.");
  }
}
async function uploadVoiceMessage(blob,duration) {
  const recipient=activeChatUser;if(!currentUser||!recipient)return;
  const ext=blob.type.includes("ogg")?"ogg":blob.type.includes("mp4")?"m4a":"webm";
  const path=currentUser.id+"/voice/"+crypto.randomUUID()+"."+ext;
  try {
    const {error:uploadError}=await supabase.storage.from("bulbie-media").upload(path,blob,{contentType:blob.type||"audio/webm",upsert:false});
    if(uploadError)throw uploadError;
    const url=supabase.storage.from("bulbie-media").getPublicUrl(path).data.publicUrl;
    const {error}=await supabase.from("bulbie_messages").insert({sender_id:currentUser.id,recipient_id:recipient,body:"Голосовое сообщение",media_url:url,media_type:"audio",duration_seconds:duration});
    if(error){await supabase.storage.from("bulbie-media").remove([path]);throw error;}
    await loadChatMessages(recipient);await loadConversations();toast("Голосовое сообщение отправлено.");
  } catch(error){toast(error.message||"Не удалось отправить голосовое сообщение.");}
}
function updateOnlineIndicators() {
 document.querySelectorAll("[data-online-user]").forEach(el=>{const on=onlineUserIds.has(el.dataset.onlineUser);el.classList.toggle("is-online",on);el.setAttribute("aria-label",on?"В сети":"Не в сети");});
 const status=$("chatOnlineStatus");if(status&&activeChatUser){const on=onlineUserIds.has(activeChatUser);status.textContent=on?"В сети":"Не в сети";status.classList.toggle("online",on);}
}
function startPresence() {
 if(presenceChannel){supabase.removeChannel(presenceChannel);presenceChannel=null;}onlineUserIds=new Set();
 if(!supabase||!currentUser){updateOnlineIndicators();return;}
 presenceChannel=supabase.channel("bulbie-online",{config:{presence:{key:currentUser.id}}});
 presenceChannel.on("presence",{event:"sync"},()=>{onlineUserIds=new Set(Object.keys(presenceChannel.presenceState()));updateOnlineIndicators();}).subscribe(async status=>{if(status==="SUBSCRIBED")await presenceChannel.track({user_id:currentUser.id,online_at:new Date().toISOString()});});
}
function stopTypingChannel(){if(typingChannel&&supabase)supabase.removeChannel(typingChannel);typingChannel=null;clearTimeout(typingTimer);clearTimeout(typingHideTimer);}
function startTypingChannel(otherId){
 stopTypingChannel();if(!supabase||!currentUser||!otherId)return;
 typingChannel=supabase.channel("bulbie-typing-"+[currentUser.id,otherId].sort().join("-"));
 typingChannel.on("broadcast",{event:"typing"},({payload})=>{if(!payload||payload.user_id===currentUser.id)return;const el=$("chatTypingStatus");if(!el)return;el.textContent=payload.typing?"Печатает…":"";clearTimeout(typingHideTimer);if(payload.typing)typingHideTimer=setTimeout(()=>{if(el)el.textContent="";},3000);}).subscribe();
}
function broadcastTyping(typing){if(typingChannel&&currentUser)typingChannel.send({type:"broadcast",event:"typing",payload:{user_id:currentUser.id,typing:!!typing}});}
function startMessageRealtime(){
 if(messageChannel)supabase?.removeChannel(messageChannel);messageChannel=null;
 if(!supabase||!currentUser){startPresence();return;}
 messageChannel=supabase.channel("bulbie-messages-"+currentUser.id).on("postgres_changes",{event:"*",schema:"public",table:"bulbie_messages"},payload=>{const m=payload.new||payload.old;if(!m||(m.sender_id!==currentUser.id&&m.recipient_id!==currentUser.id))return;loadConversations();if(activeChatUser&&(m.sender_id===activeChatUser||m.recipient_id===activeChatUser))loadChatMessages(activeChatUser);}).subscribe();
 startPresence();
}
async function loadNotifications() {
  if(!currentUser||!supabase)return;
  const box=$("notificationsList");
  const r=await supabase.from("bulbie_notifications").select("id,actor_id,notification_type,source_id,created_at,read_at").eq("recipient_id",currentUser.id).order("created_at",{ascending:false}).limit(80);
  if(r.error){box.innerHTML='<p class="messages-empty">Не удалось загрузить уведомления. Проверь обновлённый supabase/bulbie.sql.</p>';return;}
  const ids=[...new Set((r.data||[]).map(x=>x.actor_id))];
  const pr=ids.length?await supabase.from("bulbie_profiles").select("id,username,display_name,avatar_url").in("id",ids):{data:[]};
  const profiles=new Map((pr.data||[]).map(x=>[x.id,x]));
  notificationsCache=(r.data||[]).map(x=>({...x,actor:profiles.get(x.actor_id)||{display_name:"Пользователь",username:"user"}}));
  const unread=notificationsCache.filter(x=>!x.read_at).length;
  $("notificationCount").textContent=unread>99?"99+":String(unread);$("notificationCount").hidden=!unread;
  renderNotifications();
}
function renderNotifications() {
  const box=$("notificationsList");box.replaceChildren();
  const unreadCount=notificationsCache.filter(x=>!x.read_at).length;
  document.querySelectorAll("[data-notification-filter]").forEach(button=>{
    const active=button.dataset.notificationFilter===notificationFilter;
    button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active));
  });
  const visible=notificationFilter==="unread"?notificationsCache.filter(x=>!x.read_at):notificationsCache;
  if(!visible.length){
    const message=notificationsCache.length?"Непрочитанных уведомлений нет.":"Пока тихо. Здесь появятся реакции, комментарии, подписки и новые сообщения.";
    box.innerHTML='<p class="messages-empty">'+message+'</p>';return;
  }
  const labels={like:"поставил(а) реакцию на твою публикацию",comment:"оставил(а) комментарий",follow:"подписался(ась) на тебя",message:"отправил(а) тебе сообщение"};
  visible.forEach(n=>{const b=document.createElement("button");b.type="button";b.className="notification-item"+(n.read_at?"":" unread");b.dataset.notification=n.id;b.dataset.actor=n.actor_id;b.dataset.kind=n.notification_type;b.dataset.source=n.source_id||"";
    const av=document.createElement("span");av.className="avatar";av.innerHTML=avatarHTML(n.actor);
    const copy=document.createElement("span");copy.className="notification-copy";const title=document.createElement("strong");title.textContent=n.actor.display_name||"Пользователь";const desc=document.createElement("span");desc.textContent=labels[n.notification_type]||"взаимодействовал(а) с тобой";const time=document.createElement("time");time.textContent=new Date(n.created_at).toLocaleString("ru-RU",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});copy.append(title,desc,time);
    const dot=document.createElement("i");dot.className="notification-dot";b.append(av,copy,dot);b.addEventListener("click",()=>openNotification(n));box.append(b);
  });
}
async function openNotification(n) {
  if(!n.read_at){await supabase.from("bulbie_notifications").update({read_at:new Date().toISOString()}).eq("id",n.id);n.read_at=new Date().toISOString();renderNotifications();const count=notificationsCache.filter(x=>!x.read_at).length;$("notificationCount").textContent=count>99?"99+":String(count);$("notificationCount").hidden=!count;}
  $("notificationsModal").hidden=true;
  if(n.notification_type==="message"){openMessages(n.actor_id);return;}
  if(n.notification_type==="like"||n.notification_type==="comment"){feedFilter="all";document.querySelectorAll(".feed-tab").forEach(x=>x.classList.toggle("active",x.dataset.filter==="all"));await loadFeed();const post=document.querySelector(`[data-post-id="${n.source_id}"]`);if(post)post.scrollIntoView({behavior:"smooth",block:"center"});return;}
  openProfile(n.actor_id);
}
async function markAllNotificationsRead() {
  if(!currentUser)return;const now=new Date().toISOString();const r=await supabase.from("bulbie_notifications").update({read_at:now}).eq("recipient_id",currentUser.id).is("read_at",null);if(r.error)return toast(r.error.message);notificationsCache.forEach(x=>{if(!x.read_at)x.read_at=now;});renderNotifications();$("notificationCount").hidden=true;toast("Все уведомления прочитаны");
}
function startNotificationRealtime() {
  if(!supabase||!currentUser)return;if(notificationChannel)supabase.removeChannel(notificationChannel);
  notificationChannel=supabase.channel("bulbie-notifications-"+currentUser.id).on("postgres_changes",{event:"*",schema:"public",table:"bulbie_notifications",filter:"recipient_id=eq."+currentUser.id},()=>loadNotifications()).subscribe();
}
async function loadFollowRequests(){
 const box=$("followRequestsList");if(!box||!currentUser)return;
 const {data,error}=await supabase.from("bulbie_follow_requests").select("requester_id").eq("target_id",currentUser.id);
 if(error){box.textContent="Не удалось загрузить запросы.";return;}
 if(!data?.length){box.textContent="Нет новых запросов.";return;}
 const ids=data.map(x=>x.requester_id),{data:profiles}=await supabase.from("bulbie_profiles").select("id,display_name,username").in("id",ids),map=new Map((profiles||[]).map(x=>[x.id,x]));
 box.replaceChildren();data.forEach(row=>{const p=map.get(row.requester_id);if(!p)return;const line=document.createElement("div");line.className="privacy-request-row";const label=document.createElement("span");label.textContent=(p.display_name||"Пользователь")+" · @"+p.username;const yes=document.createElement("button");yes.textContent="Принять";yes.onclick=()=>resolveFollowRequest(row.requester_id,true);const no=document.createElement("button");no.textContent="Отклонить";no.onclick=()=>resolveFollowRequest(row.requester_id,false);line.append(label,yes,no);box.append(line);});
}
async function resolveFollowRequest(id,accept){
 if(accept){const {error}=await supabase.from("bulbie_follows").insert({follower_id:id,following_id:currentUser.id});if(error)return toast(error.message);}
 const {error}=await supabase.from("bulbie_follow_requests").delete().eq("requester_id",id).eq("target_id",currentUser.id);if(error)return toast(error.message);loadFollowRequests();
}
async function toggleProfileBlock(){
 if(!currentUser||!openedProfile)return;const id=openedProfile.id;
 const {data,error}=await supabase.from("bulbie_blocks").select("blocked_id").eq("blocker_id",currentUser.id).eq("blocked_id",id).maybeSingle();if(error)return toast(error.message);
 const result=data?await supabase.from("bulbie_blocks").delete().eq("blocker_id",currentUser.id).eq("blocked_id",id):await supabase.from("bulbie_blocks").insert({blocker_id:currentUser.id,blocked_id:id});
 if(result.error)return toast(result.error.message);
 if(!data){await supabase.from("bulbie_follows").delete().eq("follower_id",currentUser.id).eq("following_id",id);await supabase.from("bulbie_follows").delete().eq("follower_id",id).eq("following_id",currentUser.id);}
 await openProfile(id);
}
async function saveProfile(event) {
  event.preventDefault();
  if (!currentUser || !openedProfile || openedProfile.id !== currentUser.id || $("profileEditForm").hidden) {
    toast("Редактировать профиль можно только через аватар вверху сайта.");
    return;
  }
  const button = $("saveProfileButton");
  const displayName = $("profileDisplayName").value.trim();
  const username = $("profileUsername").value.trim().toLowerCase();
  const bio = $("profileBio").value.trim();
  const avatarFile = $("profileAvatarInput").files?.[0];
  const coverFile = $("profileCoverInput").files?.[0];
  if (!displayName || !username) {
    $("profileEditMessage").textContent = "Укажи имя и username.";
    return;
  }
  if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) {
    $("profileEditMessage").textContent = "Username: 3–24 символа, только латинские буквы, цифры и _.";
    return;
  }
  for (const file of [avatarFile, coverFile]) {
    if (file && (!file.type.startsWith("image/") || file.size > 10*1024*1024)) {
      $("profileEditMessage").textContent = "Аватар и обложка должны быть изображениями до 10 МБ.";
      return;
    }
  }
  button.disabled = true;
  $("profileEditMessage").textContent = "Сохраняю изменения…";
  try {
    const updates = { display_name: displayName, username, bio, is_private: $("profilePrivate").checked, updated_at: new Date().toISOString() };
    for (const [file, kind] of [[avatarFile ? await createCroppedAvatarFile(avatarFile) : null, "avatar"], [coverFile, "cover"]]) {
      if (!file) continue;
      const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
      const path = currentUser.id + "/" + kind + "-" + crypto.randomUUID() + "." + ext;
      const { error: uploadError } = await supabase.storage.from("bulbie-media").upload(path, file, { contentType: file.type, upsert: false });
      if (uploadError) throw uploadError;
      const url = supabase.storage.from("bulbie-media").getPublicUrl(path).data.publicUrl;
      updates[kind === "avatar" ? "avatar_url" : "cover_url"] = url;
    }
    const { error } = await supabase.from("bulbie_profiles").update(updates).eq("id", currentUser.id);
    if (error) throw error;
    $("profileAvatarInput").value = "";
    $("profileCoverInput").value = "";
    await loadCurrentProfile();
    toast("Профиль обновлён");
    await openProfile(currentUser.id, true);
  } catch (error) {
    $("profileEditMessage").textContent = error.message || "Не удалось сохранить профиль.";
  } finally {
    button.disabled = false;
  }
}
async function toggleProfileFollow() {
  if (!currentUser) return openAuth();
  if (!openedProfile || openedProfile.id === currentUser.id) return;
  const button = $("profileFollowButton");
  button.disabled = true;
  try {
    const { data: existing, error: findError } = await supabase.from("bulbie_follows").select("follower_id").eq("follower_id",currentUser.id).eq("following_id",openedProfile.id).maybeSingle();
    if (findError) throw findError;
    let result;
    if(existing) result=await supabase.from("bulbie_follows").delete().eq("follower_id",currentUser.id).eq("following_id",openedProfile.id);
    else if(openedProfile.is_private){
      const {data:pending}=await supabase.from("bulbie_follow_requests").select("requester_id").eq("requester_id",currentUser.id).eq("target_id",openedProfile.id).maybeSingle();
      result=pending?await supabase.from("bulbie_follow_requests").delete().eq("requester_id",currentUser.id).eq("target_id",openedProfile.id):await supabase.from("bulbie_follow_requests").insert({requester_id:currentUser.id,target_id:openedProfile.id});
    } else result=await supabase.from("bulbie_follows").insert({follower_id:currentUser.id,following_id:openedProfile.id});
    if(result.error)throw result.error;
    await openProfile(openedProfile.id);
    if (feedFilter === "following") await loadFeed();
  } catch (error) { toast(error.message || "Не удалось изменить подписку."); }
  finally { button.disabled = false; }
}
async function searchProfiles(query) {
  const results = $("searchResults");
  const safeQuery = query.replace(/[^a-zA-Z0-9_\u00C0-\u024F\u0400-\u04FF -]/g, "").trim();
  if (!safeQuery) { results.hidden = true; return; }
  const { data, error } = await supabase.from("bulbie_profiles").select("id,username,display_name,avatar_url").or("username.ilike.%"+safeQuery+"%,display_name.ilike.%"+safeQuery+"%").limit(8);
  if (error) {
    results.innerHTML = '<p class="search-empty">Не удалось выполнить поиск. Попробуй ещё раз.</p>';
    results.hidden = false;
    console.warn("Bulbie profile search:", error.message);
    return;
  }
  results.innerHTML = data?.length ? data.map(profile => '<button class="search-result" type="button" data-search-profile="'+profile.id+'"><span class="avatar">'+avatarHTML(profile)+'</span><span><strong>'+escapeHTML(profile.display_name)+'</strong><small>@'+escapeHTML(profile.username)+'</small></span></button>').join("") : '<p class="search-empty">Ничего не найдено</p>';
  results.hidden = false;
  results.querySelectorAll("[data-search-profile]").forEach(button => button.addEventListener("click", () => {
    $("searchResults").hidden = true;
    $("globalSearch").value = "";
    openProfile(button.dataset.searchProfile);
  }));
}


let activeStories = [];
let storyViewerIndex = 0;
async function loadStories() {
  const row = $("storiesRow");
  if (!row || !supabase) return;
  const { data: stories, error } = await supabase.from("bulbie_stories")
    .select("id,user_id,media_url,media_type,caption,created_at,expires_at")
    .gt("expires_at", new Date().toISOString()).order("created_at", { ascending: true });
  if (error) { console.warn("Bulbie stories:", error.message); row.innerHTML = '<p class="stories-error">Истории временно недоступны. Проверь миграцию Supabase.</p>'; return; }
  const userIds = [...new Set((stories || []).map(x => x.user_id))];
  let profiles = [];
  if (userIds.length) {
    const result = await supabase.from("bulbie_profiles").select("id,username,display_name,avatar_url").in("id", userIds);
    if (!result.error) profiles = result.data || [];
  }
  const byId = new Map(profiles.map(x => [x.id,x]));
  activeStories = (stories || []).map(x => ({...x, profile:byId.get(x.user_id) || {id:x.user_id,display_name:"Пользователь",username:"user"}}));
  const groups = new Map();
  activeStories.forEach((story,index) => {
    if (!groups.has(story.user_id)) groups.set(story.user_id,{profile:story.profile,first:index,items:[]});
    groups.get(story.user_id).items.push(story);
  });
  const own = groups.get(currentUser?.id);
  const ownButton = '<button class="story add-story" id="addStory" type="button"><span class="story-ring"><b>'+icon("plus")+'</b></span><span>Ваша история</span></button>';
  const others = [...groups.entries()].filter(([id])=>id!==currentUser?.id).map(([id,g])=>{
    const p=g.profile, label=escapeHTML(p.display_name || p.username || "Пользователь");
    return '<button class="story live-story" type="button" data-story-user="'+id+'"><span class="story-ring story-live-ring"><b class="story-avatar">'+avatarHTML(p)+'</b></span><span>'+label+'</span></button>';
  }).join("");
  const ownStoryButton = own ? '<button class="story live-story" type="button" data-story-user="'+currentUser.id+'"><span class="story-ring story-live-ring"><b class="story-avatar">'+avatarHTML(own.profile)+'</b></span><span>Ваша история</span></button>' : "";
  row.innerHTML = ownStoryButton + ownButton + others;
  const addStoryButton = $("addStory");
  if (addStoryButton) addStoryButton.addEventListener("click", chooseStoryFile);
  row.querySelectorAll("[data-story-user]").forEach(btn=>btn.addEventListener("click",()=>openStoryGroup(btn.dataset.storyUser)));
}
function chooseStoryFile() {
  if (!currentUser) return openAuth();
  $("storyFileInput").click();
}
async function uploadStory(file) {
  if (!currentUser) return openAuth();
  const extGuess=(file.name.split(".").pop()||"").toLowerCase();
  const isImage=file.type.startsWith("image/") || /^(jpg|jpeg|png|gif|webp|bmp|tif|tiff|heic|heif|avif|svg|jxl)$/.test(extGuess);
  const isVideo=file.type.startsWith("video/") || /^(mp4|webm|mov|m4v|avi|mkv|mpeg|mpg|3gp|ogv|wmv|flv)$/.test(extGuess);
  if ((!isImage && !isVideo) || file.size > (isVideo ? 200 : 50)*1024*1024) { toast("Фото — до 50 МБ, видео — до 200 МБ."); return; }
  try {
    const ext=(file.name.split(".").pop()|| (isVideo?"mp4":"jpg")).toLowerCase().replace(/[^a-z0-9]/g,"");
    const path=currentUser.id+"/stories/"+crypto.randomUUID()+"."+ext;
    const {error:uploadError}=await supabase.storage.from("bulbie-media").upload(path,file,{contentType:file.type||"application/octet-stream",upsert:false});
    if(uploadError) throw uploadError;
    const mediaUrl=supabase.storage.from("bulbie-media").getPublicUrl(path).data.publicUrl;
    const caption=(prompt("Подпись к истории (необязательно):")||"").trim().slice(0,180);
    const {error}=await supabase.from("bulbie_stories").insert({user_id:currentUser.id,media_url:mediaUrl,media_type:isVideo?"video":"image",caption});
    if(error) throw error;
    toast("История опубликована на 24 часа.");
    await loadStories();
  } catch(error) { toast(error.message||"Не удалось загрузить историю."); }
}
async function openStoryGroup(userId) {
  const group=activeStories.filter(x=>x.user_id===userId);
  if(!group.length) return;
  storyViewerIndex=0;
  await showStory(group,0);
}
function closeStoryViewer() {
  const video=$("storyViewerContent").querySelector("video");
  if(video){video.pause();video.removeAttribute("src");video.load();}
  $("storyViewer").hidden=true;
}
async function deleteStory(story) {
  if(!currentUser || story.user_id!==currentUser.id) return toast("Удалить можно только свою историю.");
  if(!confirm("Удалить эту историю?")) return;
  const {error}=await supabase.from("bulbie_stories").delete().eq("id",story.id).eq("user_id",currentUser.id);
  if(error) return toast(error.message||"Не удалось удалить историю.");
  const { data: retainedItems, error: retainedError } = await supabase.from("bulbie_highlight_items").select("id").eq("media_url",story.media_url).limit(1);
  const marker="/storage/v1/object/public/bulbie-media/",at=story.media_url.indexOf(marker);
  if(!retainedError && !retainedItems?.length && at>=0) {
    const objectPath=decodeURIComponent(story.media_url.slice(at+marker.length).split("?")[0]);
    const {error:storageError}=await supabase.storage.from("bulbie-media").remove([objectPath]);
    if(storageError) console.warn("Story media cleanup:",storageError.message);
  }
  toast("История удалена");
  closeStoryViewer();
  await loadStories();
}
async function showStory(group,index) {
  if(index<0 || index>=group.length) { closeStoryViewer(); return; }
  const story=group[index],p=story.profile||{display_name:"Пользователь"};
  const media=story.media_type==="video"
    ? '<video class="story-viewer-media" src="'+escapeHTML(story.media_url)+'" controls autoplay playsinline preload="metadata"></video>'
    : '<img class="story-viewer-media" src="'+escapeHTML(story.media_url)+'" alt="История пользователя">';
  const time=new Date(story.created_at).toLocaleString("ru-RU",{hour:"2-digit",minute:"2-digit"});
  $("storyViewerContent").innerHTML='<div class="story-viewer-top"><div class="story-viewer-author"><div class="story-author-avatar">'+avatarHTML(p)+'</div><span><strong>'+escapeHTML(p.display_name||"Пользователь")+'</strong><small>'+time+'</small></span></div><button type="button" class="story-viewer-close" id="closeStoryViewer" aria-label="Закрыть">×</button></div><div class="story-progress"><i style="width:'+((index+1)/group.length*100)+'%"></i></div><div class="story-media-wrap">'+media+(story.caption?'<p class="story-caption">'+escapeHTML(story.caption)+'</p>':'')+'</div><div class="story-viewer-controls"><button type="button" id="prevStory" '+(index===0?'disabled':'')+'><span aria-hidden="true">‹</span> Назад</button><button type="button" id="nextStory">'+(index===group.length-1?'Закрыть':'Далее')+' <span aria-hidden="true">›</span></button>'+(currentUser?.id===story.user_id && !story.isHighlight?'<button type="button" class="story-delete-button" id="deleteStory">Удалить историю</button>':'')+'</div>';
  $("storyViewer").hidden=false;
  $("closeStoryViewer").onclick=closeStoryViewer;
  $("prevStory").onclick=()=>showStory(group,index-1);
  $("nextStory").onclick=()=>index===group.length-1?closeStoryViewer():showStory(group,index+1);
  const del=$("deleteStory");if(del)del.onclick=()=>deleteStory(story);
  if(currentUser && currentUser.id!==story.user_id) {
    const {error}=await supabase.from("bulbie_story_views").upsert({story_id:story.id,viewer_id:currentUser.id},{onConflict:"story_id,viewer_id",ignoreDuplicates:true});
    if(error) console.warn("Story view:",error.message);
  }
}

async function refreshSession() {
  if (!supabase) { updateAuthUI(); return; }
  const { data, error } = await supabase.auth.getSession();
  if (error) console.error(error);
  currentUser = data?.session?.user || null;
  await loadCurrentProfile();
  startMessageRealtime();
  startNotificationRealtime();
  await loadFeed();
  await loadStories();
  if(currentUser) { await loadConversations(); await loadNotifications(); }
  else { $("notificationCount").hidden = true; }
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


$("openClips").addEventListener("click",event=>{event.preventDefault();showClipsSection(true);});
$("openFeed").addEventListener("click",event=>{event.preventDefault();showClipsSection(false);$("feed").scrollIntoView({behavior:"smooth",block:"start"});});
$("uploadClipButton").addEventListener("click",openClipUploader);
$("cancelClipUpload").addEventListener("click",()=>{$("clipsUploadPanel").hidden=true;clearClipDraft();});
$("clipFileInput").addEventListener("change",()=>{const file=$("clipFileInput").files?.[0];if(file)loadClipPreview(file);});
$("publishClipButton").addEventListener("click",publishClip);
document.querySelectorAll("[data-clips-sort]").forEach(button=>button.addEventListener("click",()=>{
  clipsSort=button.dataset.clipsSort;
  document.querySelectorAll("[data-clips-sort]").forEach(x=>x.classList.toggle("active",x===button));
  loadClips();
}));
async function loadClipComments(clipId){
  const list=$("clipsFeed").querySelector('[data-comments-list="'+clipId+'"]');if(!list)return;
  list.innerHTML="<p>Загружаем комментарии…</p>";
  const {data,error}=await supabase.from("bulbie_clip_comments").select("id,user_id,body,created_at").eq("clip_id",clipId).order("created_at",{ascending:true}).limit(100);
  if(error){list.innerHTML='<p class="clip-comment-error">Не удалось загрузить комментарии.</p>';return;}
  if(!data?.length){list.innerHTML='<p class="clip-comment-empty">Пока нет комментариев. Начни разговор!</p>';return;}
  const userIds=[...new Set(data.map(x=>x.user_id))];
  const {data:profiles}=await supabase.from("bulbie_profiles").select("id,display_name,username,avatar_url").in("id",userIds);
  const map=new Map((profiles||[]).map(x=>[x.id,x]));
  list.innerHTML=data.map(row=>{const p=map.get(row.user_id)||{};return '<article class="clip-comment"><span class="avatar">'+avatarHTML(p)+'</span><div><strong>'+escapeHTML(p.display_name||"Пользователь")+'</strong><p>'+escapeHTML(row.body)+'</p><small>'+new Date(row.created_at).toLocaleString("ru-RU",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})+'</small></div></article>';}).join("");
  list.scrollTop=list.scrollHeight;
}
async function toggleClipFollow(button){
  if(!currentUser)return openAuth();
  const id=button.dataset.clipFollow;if(id===currentUser.id)return;
  button.disabled=true;
  try{
    const {data:existing,error}=await supabase.from("bulbie_follows").select("follower_id").eq("follower_id",currentUser.id).eq("following_id",id).maybeSingle();
    if(error)throw error;
    if(existing){const {error:e}=await supabase.from("bulbie_follows").delete().eq("follower_id",currentUser.id).eq("following_id",id);if(e)throw e;button.textContent="＋ Подписаться";}
    else if(button.dataset.private==="true"){
      const {data:pending,error:pe}=await supabase.from("bulbie_follow_requests").select("requester_id").eq("requester_id",currentUser.id).eq("target_id",id).maybeSingle();if(pe)throw pe;
      if(pending){const {error:e}=await supabase.from("bulbie_follow_requests").delete().eq("requester_id",currentUser.id).eq("target_id",id);if(e)throw e;button.textContent="＋ Запросить";}
      else{const {error:e}=await supabase.from("bulbie_follow_requests").insert({requester_id:currentUser.id,target_id:id});if(e)throw e;button.textContent="Запрос отправлен";}
    }else{const {error:e}=await supabase.from("bulbie_follows").insert({follower_id:currentUser.id,following_id:id});if(e)throw e;button.textContent="Вы подписаны";}
  }catch(error){toast(error.message||"Не удалось изменить подписку.");}
  finally{button.disabled=false;}
}
async function toggleClipLike(clipId,button){
  if(!currentUser)return openAuth();button.disabled=true;
  try{
    const {data:existing,error}=await supabase.from("bulbie_clip_likes").select("clip_id").eq("clip_id",clipId).eq("user_id",currentUser.id).maybeSingle();if(error)throw error;
    if(existing){const {error:e}=await supabase.from("bulbie_clip_likes").delete().eq("clip_id",clipId).eq("user_id",currentUser.id);if(e)throw e;button.classList.remove("is-active");}
    else{const {error:e}=await supabase.from("bulbie_clip_likes").insert({clip_id:clipId,user_id:currentUser.id});if(e)throw e;button.classList.add("is-active");}
    const count=$("clipsFeed").querySelector('[data-like-count="'+clipId+'"]');if(count)count.textContent=String(Math.max(0,Number(count.textContent)+(existing?-1:1)));
  }catch(error){toast(error.message||"Не удалось поставить отметку.");}
  finally{button.disabled=false;}
}
async function toggleClipSave(clipId,button){
  if(!currentUser)return openAuth();button.disabled=true;
  try{
    const {data:existing,error}=await supabase.from("bulbie_clip_saves").select("clip_id").eq("clip_id",clipId).eq("user_id",currentUser.id).maybeSingle();if(error)throw error;
    if(existing){const {error:e}=await supabase.from("bulbie_clip_saves").delete().eq("clip_id",clipId).eq("user_id",currentUser.id);if(e)throw e;button.classList.remove("is-active");button.querySelector("b").textContent="Сохранить";toast("Убрано из сохранённого.");}
    else{const {error:e}=await supabase.from("bulbie_clip_saves").insert({clip_id:clipId,user_id:currentUser.id});if(e)throw e;button.classList.add("is-active");button.querySelector("b").textContent="Сохранено";toast("Clip сохранён.");}
  }catch(error){toast(error.message||"Не удалось сохранить Clip.");}
  finally{button.disabled=false;}
}
async function submitClipComment(form){
  if(!currentUser)return openAuth();
  const clipId=form.dataset.commentForm,input=form.elements.comment,body=input.value.trim();if(!body)return;
  const button=form.querySelector("button");button.disabled=true;
  const {error}=await supabase.from("bulbie_clip_comments").insert({clip_id:clipId,user_id:currentUser.id,body});
  if(error)toast(error.message||"Не удалось отправить комментарий.");
  else{input.value="";await loadClipComments(clipId);const count=$("clipsFeed").querySelector('[data-comment-count="'+clipId+'"]');if(count)count.textContent=String(Number(count.textContent)+1);}
  button.disabled=false;
}
$("clipsFeed").addEventListener("submit",event=>{const form=event.target.closest("[data-comment-form]");if(form){event.preventDefault();submitClipComment(form);}});
$("clipsFeed").addEventListener("click",async event=>{
  const like=event.target.closest("[data-clip-like]");if(like){toggleClipLike(like.dataset.clipLike,like);return;}
  const save=event.target.closest("[data-clip-save]");if(save){toggleClipSave(save.dataset.clipSave,save);return;}
  const follow=event.target.closest("[data-clip-follow]");if(follow){toggleClipFollow(follow);return;}
  const comments=event.target.closest("[data-clip-comments]");if(comments){const panel=$("clipsFeed").querySelector('[data-comments-panel="'+comments.dataset.clipComments+'"]');panel.hidden=!panel.hidden;if(!panel.hidden)loadClipComments(comments.dataset.clipComments);return;}
  if(event.target.closest("[data-close-comments]")){event.target.closest(".clip-comments-panel").hidden=true;return;}

  const create=event.target.closest("[data-create-first-clip]");if(create)return openClipUploader();
  const play=event.target.closest(".clip-play-toggle");if(play){const video=play.closest(".clip-card").querySelector("video");if(video.paused){await video.play().catch(()=>{});play.textContent="Ⅱ";}else{video.pause();play.textContent="▶";}return;}
  const mute=event.target.closest(".clip-mute-toggle");if(mute){const video=mute.closest(".clip-card").querySelector("video");video.muted=!video.muted;mute.textContent=video.muted?"🔇":"🔊";mute.setAttribute("aria-label",video.muted?"Включить звук":"Выключить звук");return;}
  const share=event.target.closest("[data-share-clip]");if(share){const url=location.origin+"/bulbie.html#clip-"+share.dataset.shareClip;try{await navigator.clipboard.writeText(url);toast("Ссылка на Clip скопирована.");}catch{toast(url);}return;}
  const author=event.target.closest("[data-profile-id]");if(author)openProfile(author.dataset.profileId);
});

$("authTrigger").addEventListener("click", async () => {
  if (!currentUser) return openAuth();
  const { error } = await supabase.auth.signOut();
  if (error) toast(error.message); else toast("Ты вышел из Bulbie");
});
$("profileAvatar").addEventListener("click", () => currentUser ? openProfile(currentUser.id, true) : openAuth());
document.querySelectorAll("[data-close-profile]").forEach(el => el.addEventListener("click", closeProfile));
$("posts").addEventListener("click", event => {
  const target = event.target.closest("[data-profile-id]");
  if (target) openProfile(target.dataset.profileId);
});
$("profileEditForm").addEventListener("submit", saveProfile);
$("createHighlightButton").addEventListener("click", openHighlightCreator);
$("cancelHighlightButton").addEventListener("click",()=>{$("highlightCreator").hidden=true;});
$("saveHighlightButton").addEventListener("click",saveProfileHighlight);
$("profileFollowButton").addEventListener("click", toggleProfileFollow);
$("profileBlockButton").addEventListener("click", toggleProfileBlock);
$("profileMessageButton").addEventListener("click",()=>{const id=openedProfile?.id;if(id){closeProfile();openMessages(id);}});
$("openFriends").addEventListener("click", event => { event.preventDefault(); loadFriends(); });
document.querySelectorAll("[data-close-friends]").forEach(el => el.addEventListener("click", () => { $("friendsModal").hidden = true; }));
$("openNotifications").addEventListener("click",async()=>{if(!currentUser)return openAuth();$("notificationsModal").hidden=false;await loadNotifications();});
document.querySelectorAll("[data-close-notifications]").forEach(x=>x.addEventListener("click",()=> $("notificationsModal").hidden=true));
$("markAllNotifications").addEventListener("click",markAllNotificationsRead);
document.querySelectorAll("[data-notification-filter]").forEach(button=>button.addEventListener("click",()=>{
  notificationFilter=button.dataset.notificationFilter;renderNotifications();
}));
$("openMessages").addEventListener("click",e=>{e.preventDefault();openMessages();});
document.querySelectorAll("[data-close-messages]").forEach(el=>el.addEventListener("click",closeMessages));
$("messageSearch").addEventListener("input",renderConversationList);
$("chatPanel").addEventListener("click",async event=>{
  const edit=event.target.closest("[data-edit-message]");
  const del=event.target.closest("[data-delete-message]");
  if(edit){
    const bubble=edit.closest(".chat-bubble"),old=bubble?.querySelector("p")?.textContent||"";
    const body=prompt("Измени сообщение (до 2000 символов):",old);
    if(body===null)return;
    const clean=body.trim();
    if(!clean||clean.length>2000)return toast("Сообщение должно содержать от 1 до 2000 символов.");
    const {error}=await supabase.rpc("bulbie_edit_message",{p_message_id:edit.dataset.editMessage,p_body:clean});
    if(error)return toast(error.message);
    await loadChatMessages(activeChatUser);toast("Сообщение изменено.");
  }
  if(del){
    if(!confirm("Удалить это сообщение?"))return;
    const {error}=await supabase.from("bulbie_messages").delete().eq("id",del.dataset.deleteMessage).eq("sender_id",currentUser.id);
    if(error)return toast(error.message);
    await loadChatMessages(activeChatUser);await loadConversations();toast("Сообщение удалено.");
  }
});

$("closeBulbieCall").addEventListener("click",closeBulbieCall);
$("endBulbieCall").addEventListener("click",closeBulbieCall);
$("toggleCallMic").addEventListener("click",toggleCallMicrophone);
$("toggleCallCamera").addEventListener("click",toggleCallCamera);
document.querySelectorAll("[data-close-call]").forEach(el=>el.addEventListener("click",closeBulbieCall));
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
        await loadCurrentProfile();
        closeAuth(); await loadFeed(); toast("Добро пожаловать в Bulbie!");
      }
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      currentUser = data.user;
      await ensureProfile(data.user);
      await loadCurrentProfile();
      closeAuth(); await loadFeed(); toast("Ты вошёл в Bulbie!");
    }
  } catch (error) {
    $("authMessage").textContent = error.message || "Не удалось выполнить вход.";
  } finally { submit.disabled = false; }
});


$("profileAvatarInput").addEventListener("change", () => {
  const file = $("profileAvatarInput").files?.[0];
  if (!file) { $("avatarCropPanel").hidden = true; avatarCropSource = null; return; }
  if (!file.type.startsWith("image/") || file.size > 10 * 1024 * 1024) {
    toast("Аватар должен быть изображением до 10 МБ.");
    $("profileAvatarInput").value = "";
    return;
  }
  loadAvatarCrop(file);
});
["avatarCropZoom","avatarCropX","avatarCropY"].forEach(id => $(id).addEventListener("input", updateAvatarCropPreview));
$("resetAvatarCrop").addEventListener("click", resetAvatarCrop);
$("photoButton").addEventListener("click", () => {
  if (!currentUser) return openAuth();
  $("photoInput").click();
});
$("photoInput").addEventListener("change", () => {
  const file = $("photoInput").files?.[0];
  if (!file) return;
  const ext=(file.name.split(".").pop()||"").toLowerCase();
  const isVideo=file.type.startsWith("video/") || /^(mp4|webm|mov|m4v|avi|mkv|mpeg|mpg|3gp|ogv|wmv|flv)$/.test(ext);
  const isImage=file.type.startsWith("image/") || /^(jpg|jpeg|png|gif|webp|bmp|tif|tiff|heic|heif|avif|svg|jxl)$/.test(ext);
  if ((!isImage && !isVideo) || file.size > (isVideo ? 200 : 50) * 1024 * 1024) {
    toast(isVideo ? "Видео должно быть до 200 МБ." : "Фото должно быть до 50 МБ.");
    $("photoInput").value = "";
    return;
  }
  if (composerObjectUrl) URL.revokeObjectURL(composerObjectUrl);
  composerObjectUrl = null;
  selectedImage = file;
  $("composerHint").textContent = "Прикреплено: " + file.name;
  updateComposerPreview();
});
$("postText").addEventListener("input", updateComposerPreview);
$("removeComposerMedia").addEventListener("click", () => {
  clearComposerMedia();
  updateComposerPreview();
  $("composerHint").textContent = "Медиа удалено из черновика.";
});
$("feelingButton").addEventListener("click", () => { $("postText").value += ($("postText").value ? " " : "") + "😊"; $("postText").focus(); });
$("postForm").addEventListener("submit", async event => {
  event.preventDefault();
  if (!currentUser) return openAuth();
  const body = $("postText").value.trim();
  if (!body && !selectedImage) return toast("Напиши текст или добавь медиафайл.");
  const submit = $("postForm").querySelector('button[type="submit"]');
  submit.disabled = true;
  try {
    let imageUrl = null, mediaType = null;
    if (selectedImage) {
      const ext=(selectedImage.name.split(".").pop()||"bin").toLowerCase().replace(/[^a-z0-9]/g,"");
      const isVideo=selectedImage.type.startsWith("video/")||/^(mp4|webm|mov|m4v|avi|mkv|mpeg|mpg|3gp|ogv|wmv|flv)$/.test(ext);
      const isImage=selectedImage.type.startsWith("image/")||/^(jpg|jpeg|png|gif|webp|bmp|tif|tiff|heic|heif|avif|svg|jxl)$/.test(ext);
      if(!isImage&&!isVideo)throw new Error("Выбери фото или видео.");
      if(selectedImage.size>(isVideo?200:50)*1024*1024)throw new Error(isVideo?"Видео должно быть не больше 200 МБ.":"Фото должно быть не больше 50 МБ.");
      mediaType=isVideo?"video":"image";
      const path=`${currentUser.id}/${crypto.randomUUID()}.${ext}`;
      const {error:uploadError}=await supabase.storage.from("bulbie-media").upload(path,selectedImage,{contentType:selectedImage.type||"application/octet-stream",upsert:false});
      if(uploadError)throw uploadError;
      imageUrl=supabase.storage.from("bulbie-media").getPublicUrl(path).data.publicUrl;
    }
    const {error}=await supabase.from("bulbie_posts").insert({user_id:currentUser.id,body,image_url:imageUrl,media_type:mediaType});
    if (error) throw error;
    $("postText").value = "";
    clearComposerMedia();
    updateComposerPreview();
    $("composerHint").textContent = "Публикация сохранена.";
    await loadFeed();
    toast("Публикация опубликована!");
  } catch (error) { toast(error.message || "Не удалось опубликовать запись."); }
  finally { submit.disabled = false; }
});

$("posts").addEventListener("click", async event => {
  const hashtag=event.target.closest("[data-hashtag]");
  if(hashtag){event.preventDefault();showHashtag(hashtag.dataset.hashtag);return;}
  const card = event.target.closest("[data-post-id]");
  if (!card) return;
  const postId = card.dataset.postId;
  if (event.target.closest(".more-button")) {
    document.querySelectorAll(".post-menu").forEach(menu => menu.remove());
    const menu = document.createElement("div");
    menu.className = "post-menu";
    const copy = document.createElement("button");
    copy.type = "button"; copy.textContent = "Скопировать ссылку";
    copy.addEventListener("click", async () => {
      const url = location.origin + "/bulbie.html#post-" + postId;
      try { await navigator.clipboard.writeText(url); toast("Ссылка скопирована"); }
      catch { toast(url); }
      menu.remove();
    });
    menu.append(copy);
    if (currentUser?.id === card.dataset.userId) {
      const edit = document.createElement("button");
      edit.type = "button"; edit.textContent = "Изменить текст";
      edit.addEventListener("click", async () => {
        const currentText = card.querySelector(".post-copy")?.innerText || "";
        const nextText = prompt("Измени текст публикации (до 500 символов):", currentText);
        if (nextText === null) { menu.remove(); return; }
        const body = nextText.trim();
        if (!body && !card.querySelector(".post-media-open, .post-file-link")) {
          toast("Добавь текст или медиа, чтобы публикация не была пустой.");
          return;
        }
        if (body.length > 500) { toast("Максимум 500 символов."); return; }
        const { error } = await supabase.from("bulbie_posts").update({ body }).eq("id", postId).eq("user_id", currentUser.id);
        if (error) toast(error.message);
        else { toast("Публикация обновлена"); await loadFeed(); }
        menu.remove();
      });
      const del = document.createElement("button");
      del.type = "button"; del.className = "delete-post"; del.textContent = "Удалить публикацию";
      del.addEventListener("click", async () => {
        if (!confirm("Удалить эту публикацию?")) return;
        const { error } = await supabase.from("bulbie_posts").delete().eq("id",postId).eq("user_id",currentUser.id);
        if (error) toast(error.message); else { toast("Публикация удалена"); await loadFeed(); }
        menu.remove();
      });
      menu.append(edit, del);
    }
    card.querySelector(".post-head").append(menu);
    return;
  }
  const reactionButton = event.target.closest("[data-reaction]");
  if (reactionButton) {
    if (!currentUser) return openAuth();
    const reaction = reactionButton.dataset.reaction;
    const { data: existing, error } = await supabase.from("bulbie_reactions").select("reaction").eq("post_id",postId).eq("user_id",currentUser.id).maybeSingle();
    if (error) return toast(error.message);
    const result = existing?.reaction === reaction
      ? await supabase.from("bulbie_reactions").delete().eq("post_id",postId).eq("user_id",currentUser.id)
      : await supabase.from("bulbie_reactions").upsert({post_id:postId,user_id:currentUser.id,reaction},{onConflict:"post_id,user_id"});
    if (result.error) toast(result.error.message); else await loadFeed();
  }
  if (event.target.closest(".save-post-button")) {
    if (!currentUser) return openAuth();
    const exists=savedPostIds.has(postId);
    const result=exists ? await supabase.from("bulbie_saved_posts").delete().eq("post_id",postId).eq("user_id",currentUser.id) : await supabase.from("bulbie_saved_posts").insert({post_id:postId,user_id:currentUser.id});
    if(result.error) toast(result.error.message); else { toast(exists?"Удалено из сохранённого":"Публикация сохранена"); await loadFeed(); }
  }
  if (event.target.closest(".comment-button")) {
    if(!currentUser){openAuth();return;}
    await openCommentModal(postId);
  }
  const mediaButton=event.target.closest(".post-media-open");
  if(mediaButton) openMediaViewer(mediaButton.dataset.mediaUrl,mediaButton.dataset.mediaType);
  if (event.target.closest(".share-button")) {
    const url = location.origin + "/bulbie.html#post-" + postId;
    try { await navigator.clipboard.writeText(url); toast("Ссылка скопирована"); } catch { toast(url); }
  }
});
async function openCommentModal(postId) {
 activeCommentPostId=postId;$("commentModalTitle").textContent="Комментарии";$("commentText").value="";$("commentFormMessage").textContent="";$("commentModal").hidden=false;
 const list=$("commentModalList");list.innerHTML='<p class="comments-empty">Загружаем комментарии…</p>';
 const {data:comments,error}=await supabase.from("bulbie_comments").select("id,user_id,body,created_at").eq("post_id",postId).order("created_at",{ascending:true});
 if(error){list.innerHTML='<p class="comments-empty">Не удалось загрузить комментарии.</p>';return;}
 const ids=[...new Set((comments||[]).map(x=>x.user_id))],pr=ids.length?await supabase.from("bulbie_profiles").select("id,display_name,avatar_url").in("id",ids):{data:[]},map=new Map((pr.data||[]).map(x=>[x.id,x]));
 list.replaceChildren();if(!comments?.length){list.innerHTML='<p class="comments-empty">Пока нет комментариев. Начни обсуждение!</p>';return;}
 comments.forEach(c=>{const p=map.get(c.user_id)||{display_name:"Пользователь"},row=document.createElement("article");row.className="comment-modal-item";const av=document.createElement("span");av.className="avatar";av.innerHTML=avatarHTML(p);const copy=document.createElement("div");copy.className="comment-modal-copy";const name=document.createElement("strong");name.textContent=p.display_name||"Пользователь";const body=document.createElement("p");body.textContent=c.body;const time=document.createElement("time");time.textContent=new Date(c.created_at).toLocaleString("ru-RU",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});copy.append(name,body,time);row.append(av,copy);list.append(row);});
 setTimeout(()=>$("commentText").focus(),60);
}
function closeCommentModal(){ $("commentModal").hidden=true; activeCommentPostId=null; }
function openMediaViewer(url,type){const c=$("mediaViewerContent");c.innerHTML=type==="video"?'<video src="'+escapeHTML(url)+'" controls autoplay playsinline></video>':'<img src="'+escapeHTML(url)+'" alt="Просмотр фотографии">';$("mediaViewer").hidden=false;}
function closeMediaViewer(){$("mediaViewer").hidden=true;$("mediaViewerContent").replaceChildren();}
document.querySelectorAll("[data-close-comment]").forEach(el=>el.addEventListener("click",closeCommentModal));
document.querySelectorAll("[data-close-media]").forEach(el=>el.addEventListener("click",closeMediaViewer));
$("commentForm").addEventListener("submit",async event=>{event.preventDefault();if(!currentUser)return openAuth();const body=$("commentText").value.trim(),postId=activeCommentPostId;if(!body||!postId)return;const submit=$("commentForm").querySelector('button[type="submit"]');submit.disabled=true;$("commentFormMessage").textContent="Отправляем…";const {error}=await supabase.from("bulbie_comments").insert({post_id:postId,user_id:currentUser.id,body});if(error){$("commentFormMessage").textContent=error.message;submit.disabled=false;return;}await loadFeed();$("commentText").value="";await openCommentModal(postId);$("commentFormMessage").textContent="Комментарий опубликован";submit.disabled=false;});
$("storyInfo").addEventListener("click", () => toast("Фото и видео доступны 24 часа. Просмотр отмечается автоматически."));
$("storyViewerBackdrop").addEventListener("click", closeStoryViewer);
document.addEventListener("keydown", event => { if (event.key === "Escape" && !$("storyViewer").hidden) closeStoryViewer(); if(event.key==="Escape"&&!$("commentModal").hidden)closeCommentModal(); if(event.key==="Escape"&&!$("mediaViewer").hidden)closeMediaViewer(); });
$("storyFileInput").addEventListener("change", async () => { const file=$("storyFileInput").files?.[0]; $("storyFileInput").value=""; if(file) await uploadStory(file); });
$("openDiscover").addEventListener("click",event=>{event.preventDefault();$("globalSearch").focus();$("globalSearch").scrollIntoView({behavior:"smooth",block:"center"});toast("Введи имя или username, чтобы найти людей.");});
$("savedPostsLink").addEventListener("click",event=>{event.preventDefault();activeHashtag="";feedFilter="saved";document.querySelectorAll(".feed-tab").forEach(x=>x.classList.remove("active"));$("feedHeading").textContent="Сохранённое";loadFeed();$("feed").scrollIntoView({behavior:"smooth"});});
document.querySelectorAll(".feed-tab").forEach(tab => tab.addEventListener("click", () => {
  document.querySelectorAll(".feed-tab").forEach(item => item.classList.toggle("active", item === tab));
  activeHashtag = "";
  feedFilter = tab.dataset.filter;
  $("feedHeading").textContent="Лента";
  loadFeed();
}));
let searchTimer;
$("globalSearch").addEventListener("input", () => {
  clearTimeout(searchTimer);
  const query = $("globalSearch").value.trim();
  if (query.length < 2) { $("searchResults").hidden = true; return; }
  if (/^#[A-Za-zА-Яа-яЁё0-9_]{2,30}$/u.test(query)) {
    const tag=query.slice(1).toLowerCase();
    $("searchResults").innerHTML='<button type="button" class="hashtag-search-result" data-open-hashtag="'+escapeHTML(tag)+'">Показать публикации по #'+escapeHTML(tag)+'</button>';
    $("searchResults").hidden=false;
    return;
  }
  searchTimer = setTimeout(() => searchProfiles(query), 260);
});
$("searchResults").addEventListener("click",event=>{const target=event.target.closest("[data-open-hashtag]");if(target)showHashtag(target.dataset.openHashtag);});
$("globalSearch").addEventListener("keydown", event => { if (event.key === "Escape") $("searchResults").hidden = true; if(event.key==="Enter" && /^#[A-Za-zА-Яа-яЁё0-9_]{2,30}$/u.test($("globalSearch").value.trim())){event.preventDefault();showHashtag($("globalSearch").value.trim().slice(1));} });
document.addEventListener("click", event => {
  if (!event.target.closest(".post-head")) document.querySelectorAll(".post-menu").forEach(menu => menu.remove());
  if (!event.target.closest(".top-search") && !event.target.closest("#searchResults")) $("searchResults").hidden = true;
});
if (supabase) supabase.auth.onAuthStateChange((_event, session) => {
  currentUser = session?.user || null;
  currentProfile = null;
  stopTypingChannel();
  loadCurrentProfile();
  startMessageRealtime();
  startNotificationRealtime();
  setTimeout(()=>{loadFeed();loadStories();if(!$("clips").hidden)loadClips();if(currentUser){loadConversations();loadNotifications();}else{$("unreadCount").hidden=true;$("notificationCount").hidden=true;closeMessages();$("notificationsModal").hidden=true;}},0);
});
refreshSession();


/* Appearance preference */
const themeToggle = $("themeToggle");
function applyBulbieTheme(theme) {
  const dark = theme === "dark";
  document.body.dataset.theme = dark ? "dark" : "light";
  if (themeToggle) {
    themeToggle.textContent = dark ? "☀" : "☾";
    themeToggle.setAttribute("aria-label", dark ? "Включить светлую тему" : "Включить тёмную тему");
    themeToggle.title = dark ? "Светлая тема" : "Тёмная тема";
    themeToggle.setAttribute("aria-pressed", String(dark));
  }
}
let savedTheme = "light";
try { savedTheme = localStorage.getItem("bulbie-theme") === "dark" ? "dark" : "light"; } catch {}
applyBulbieTheme(savedTheme);
themeToggle?.addEventListener("click", () => {
  const nextTheme = document.body.dataset.theme === "dark" ? "light" : "dark";
  applyBulbieTheme(nextTheme);
  try { localStorage.setItem("bulbie-theme", nextTheme); } catch {}
});
