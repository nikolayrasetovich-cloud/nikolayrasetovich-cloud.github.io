import { supabase } from "./supabase.js";
const $=s=>document.querySelector(s);
const state={user:null,posts:[],stories:[],filter:"all",query:"",files:[],storyFile:null,editingId:null,viewerItems:[],viewerIndex:0,page:0,pageSize:12,hasMore:true,urls:[]};
const BUCKET="personal-blog-media",MAX_IMAGE=20*1024*1024,MAX_VIDEO=100*1024*1024,VIDEO_TYPES=["video/mp4","video/webm","video/quicktime"];
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const kind=f=>f.type.startsWith("video/")?"video":"image";
const name=()=>state.user?.user_metadata?.display_name||state.user?.user_metadata?.username||state.user?.email?.split("@")[0]||"Николай";
function toast(message,error=false){const el=$("#toast");el.textContent=message;el.classList.toggle("error",error);el.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("show"),3000);}
function date(v){return new Date(v).toLocaleDateString("ru-RU",{day:"2-digit",month:"long",year:"numeric"});}
function url(path){return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;}
function objectURL(file){const u=URL.createObjectURL(file);state.urls.push(u);return u;}
function clearURLs(){state.urls.forEach(u=>URL.revokeObjectURL(u));state.urls=[];}
async function init(){
 $("#todayDate").textContent=new Date().toLocaleDateString("ru-RU",{day:"numeric",month:"long",year:"numeric"}).toUpperCase();
 if(!supabase){$("#feedGrid").innerHTML='<div class="feed-loading">Supabase не настроен. Проверьте js/config.js.</div>';return;}
 const {data:{user},error}=await supabase.auth.getUser();if(error)console.warn(error);state.user=user||null;renderAccount();bind();
 supabase.auth.onAuthStateChange((_event,session)=>{state.user=session?.user||null;renderAccount();renderPosts();});
 await Promise.all([loadPosts(true),loadStories()]);
}
function renderAccount(){$("#accountArea").innerHTML=state.user?"<span>Вы вошли как "+esc(name())+"</span>":'<a href="character.html">Войти в аккаунт</a>';}
function bind(){
 $("#openComposer").addEventListener("click",()=>openComposer());
 document.querySelectorAll("[data-open-composer]").forEach(b=>b.addEventListener("click",()=>openComposer()));
 $("#closeComposer").addEventListener("click",()=>$("#composer").close());
 $("#closeStoryComposer").addEventListener("click",()=>$("#storyComposer").close());
 $("#mediaFiles").addEventListener("change",e=>addFiles(Array.from(e.target.files||[])));
 $("#storyFile").addEventListener("change",e=>{const f=e.target.files?.[0];if(f&&valid(f)){state.storyFile=f;renderStoryPreview();}e.target.value="";});
 $("#postForm").addEventListener("submit",publishPost);$("#storyForm").addEventListener("submit",publishStory);
 $("#searchPosts").addEventListener("input",e=>{state.query=e.target.value.trim().toLocaleLowerCase("ru");renderPosts();});
 document.querySelectorAll(".filter").forEach(b=>b.addEventListener("click",()=>{state.filter=b.dataset.filter;document.querySelectorAll(".filter").forEach(x=>x.classList.toggle("active",x===b));renderPosts();}));
 $("#storiesTrack").addEventListener("click",e=>{if(e.target.closest("[data-add-story]")){openStoryComposer();return;}const b=e.target.closest("[data-story-index]");if(b){const s=state.stories[+b.dataset.storyIndex];if(s)openViewer([s.media],0,s.caption||"");}});
 $("#feedGrid").addEventListener("click",async e=>{
  const m=e.target.closest("[data-post-media]");if(m){const p=state.posts.find(x=>x.id===m.dataset.postId);if(p)openViewer(p.media||[],+m.dataset.mediaIndex,p.body||"");return;}
  const edit=e.target.closest("[data-edit-post]");if(edit){openComposer(state.posts.find(x=>x.id===edit.dataset.editPost));return;}
  const del=e.target.closest("[data-delete-post]");if(del)await deletePost(del.dataset.deletePost);
  const ds=e.target.closest("[data-delete-story]");if(ds)await deleteStory(ds.dataset.deleteStory);
 });
 $("#loadMore").addEventListener("click",()=>loadPosts(false));
 $("#closeViewer").addEventListener("click",()=>$("#viewer").close());$("#viewerPrev").addEventListener("click",()=>moveViewer(-1));$("#viewerNext").addEventListener("click",()=>moveViewer(1));
 $("#viewer").addEventListener("click",e=>{if(e.target===$("#viewer"))$("#viewer").close();});
 document.addEventListener("keydown",e=>{if(!$("#viewer").open)return;if(e.key==="ArrowLeft")moveViewer(-1);if(e.key==="ArrowRight")moveViewer(1);});
 $("#viewer").addEventListener("touchstart",e=>{state.touchX=e.changedTouches[0].screenX;},{passive:true});
 $("#viewer").addEventListener("touchend",e=>{if(state.touchX==null)return;const d=e.changedTouches[0].screenX-state.touchX;if(Math.abs(d)>55)moveViewer(d<0?1:-1);state.touchX=null;},{passive:true});
}
function requireAuthor(){if(state.user)return true;toast("Войдите в аккаунт, чтобы публиковать записи.",true);setTimeout(()=>location.href="character.html",700);return false;}
function openComposer(post=null){if(!requireAuthor())return;clearURLs();state.editingId=post?.id||null;state.files=[];$("#postText").value=post?.body||"";$("#mediaPreview").innerHTML=post?.media?.length?'<span class="existing-media-note">Сохранено вложений: '+post.media.length+'</span>':"";$("#composerTitle").textContent=post?"Редактировать запись":"Что нового?";$("#composerEyebrow").textContent=post?"ИЗМЕНИТЬ ЗАПИСЬ":"НОВАЯ ЗАПИСЬ";$("#composerStatus").textContent=post?"Существующие вложения сохранятся; новые можно добавить.":"Публикация появится в дневнике.";$("#composer").showModal();}
function openStoryComposer(){if(!requireAuthor())return;state.storyFile=null;clearURLs();$("#storyPreview").innerHTML="";$("#storyForm").reset();$("#storyComposer").showModal();}
function valid(f){if(!f.type.startsWith("image/")&&!VIDEO_TYPES.includes(f.type)){toast("Поддерживаются изображения, MP4, WebM и MOV.",true);return false;}if(f.size>(kind(f)==="video"?MAX_VIDEO:MAX_IMAGE)){toast(f.name+": превышен лимит размера.",true);return false;}return true;}
function addFiles(files){const existing=state.posts.find(p=>p.id===state.editingId)?.media?.length||0;for(const f of files){if(!valid(f))continue;if(existing+state.files.length>=10){toast("Максимум 10 вложений в одной записи.",true);break;}if(!state.files.some(x=>x.name===f.name&&x.size===f.size))state.files.push(f);}renderPreview();}
function renderPreview(){const target=$("#mediaPreview");target.querySelectorAll(".preview-item").forEach(x=>x.remove());state.files.forEach((f,i)=>{const box=document.createElement("div");box.className="preview-item";const media=document.createElement(kind(f)==="video"?"video":"img");media.src=objectURL(f);if(media.tagName==="VIDEO"){media.muted=true;media.playsInline=true;}const remove=document.createElement("button");remove.type="button";remove.textContent="×";remove.setAttribute("aria-label","Убрать файл");remove.addEventListener("click",()=>{state.files.splice(i,1);renderPreview();});box.append(media,remove);target.append(box);});}
function renderStoryPreview(){const target=$("#storyPreview");target.innerHTML="";if(!state.storyFile)return;const media=document.createElement(kind(state.storyFile)==="video"?"video":"img");media.src=objectURL(state.storyFile);if(media.tagName==="VIDEO"){media.controls=true;media.muted=true;}target.append(media);}
async function upload(file,folder){const safe=file.name.toLowerCase().replace(/[^a-z0-9._-]+/g,"-").slice(-90)||"media";const path=state.user.id+"/"+folder+"/"+crypto.randomUUID()+"-"+safe;const {error}=await supabase.storage.from(BUCKET).upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});if(error)throw error;return{url:url(path),type:kind(file),path};}
async function publishPost(e){
 e.preventDefault();if(!requireAuthor())return;const body=$("#postText").value.trim(),old=state.posts.find(p=>p.id===state.editingId);
 if(!body&&!(old?.media?.length)&&!state.files.length){toast("Добавьте текст или медиафайл.",true);return;}
 const button=$("#publishBtn"),uploaded=[];button.disabled=true;button.textContent="Сохраняем…";
 try{for(const f of state.files)uploaded.push(await upload(f,"posts"));const payload={body,media:[...(old?.media||[]),...uploaded]};
  const result=old?await supabase.from("personal_blog_posts").update(payload).eq("id",old.id).eq("user_id",state.user.id):await supabase.from("personal_blog_posts").insert({user_id:state.user.id,author_name:name(),...payload});
  if(result.error)throw result.error;$("#composer").close();$("#postForm").reset();state.editingId=null;state.files=[];clearURLs();toast(old?"Запись обновлена.":"Запись опубликована.");await loadPosts(true);
 }catch(err){if(uploaded.length)await supabase.storage.from(BUCKET).remove(uploaded.map(x=>x.path));console.error(err);$("#composerStatus").textContent=err.message||"Не удалось сохранить.";toast("Ошибка: "+(err.message||"повторите попытку"),true);}
 finally{button.disabled=false;button.textContent="Опубликовать ↗";}
}
async function publishStory(e){
 e.preventDefault();if(!requireAuthor())return;if(!state.storyFile){toast("Выберите фото или видео.",true);return;}const button=$("#publishStoryBtn");button.disabled=true;button.textContent="Загружаем…";let uploaded;
 try{uploaded=await upload(state.storyFile,"stories");const {error}=await supabase.from("personal_blog_stories").insert({user_id:state.user.id,author_name:name(),caption:$("#storyCaption").value.trim(),media:uploaded});if(error)throw error;$("#storyComposer").close();$("#storyForm").reset();state.storyFile=null;clearURLs();toast("История опубликована на 24 часа.");await loadStories();}
 catch(err){if(uploaded)await supabase.storage.from(BUCKET).remove([uploaded.path]);console.error(err);$("#storyStatus").textContent=err.message||"Не удалось опубликовать.";toast("Ошибка истории: "+(err.message||"повторите попытку"),true);}
 finally{button.disabled=false;button.textContent="Опубликовать ↗";}
}
async function loadPosts(reset){if(reset){state.page=0;state.posts=[];state.hasMore=true;$("#feedGrid").innerHTML='<div class="feed-loading">Собираем записи…</div>';}if(!state.hasMore)return;const from=state.page*state.pageSize,to=from+state.pageSize-1;const {data,error}=await supabase.from("personal_blog_posts").select("*").order("created_at",{ascending:false}).range(from,to);if(error){console.error(error);$("#feedGrid").innerHTML='<div class="feed-loading">Не удалось загрузить записи. Проверьте SQL-настройки блога.</div>';return;}const rows=data||[];state.posts.push(...rows);state.page++;state.hasMore=rows.length===state.pageSize;$("#loadMore").hidden=!state.hasMore;renderPosts();}
async function loadStories(){const {data,error}=await supabase.from("personal_blog_stories").select("*").gt("expires_at",new Date().toISOString()).order("created_at",{ascending:true}).limit(80);if(error){console.warn(error);state.stories=[];}else state.stories=data||[];renderStories();}
function renderStories(){const target=$("#storiesTrack"),add='<button class="story-bubble" type="button" data-add-story><div class="story-ring add">＋</div><span>Добавить</span></button>';const items=state.stories.map((s,i)=>{const m=s.media||{},preview=m.type==="video"?'<video muted playsinline preload="metadata" src="'+esc(m.url)+'"></video>':'<img loading="lazy" src="'+esc(m.url||"")+'" alt="">';const own=state.user&&s.user_id===state.user.id;return '<div class="story-wrap"><button class="story-bubble" data-story-index="'+i+'"><div class="story-ring">'+preview+'</div><span>'+esc(s.author_name||"Автор")+'</span></button>'+(own?'<button class="story-delete" data-delete-story="'+s.id+'" aria-label="Удалить историю">×</button>':"")+'</div>';}).join("");target.innerHTML=add+(items||'<span class="loading-copy">Историй пока нет.</span>');}
function renderPosts(){const target=$("#feedGrid"),filtered=state.posts.filter(p=>{const m=p.media||[],type=m.some(x=>x.type==="video")?"video":m.length?"photo":"text",text=(p.body+" "+(p.author_name||"")).toLocaleLowerCase("ru");return(state.filter==="all"||state.filter===type)&&(!state.query||text.includes(state.query));});$("#postCount").textContent=state.posts.length+" "+(state.posts.length===1?"ЗАПИСЬ":"ЗАПИСЕЙ");$("#emptyState").hidden=state.posts.length>0;if(!filtered.length){target.innerHTML=state.posts.length?'<div class="feed-loading">Ничего не найдено по этому запросу.</div>':"";return;}target.innerHTML=filtered.map(p=>{const m=p.media||[],type=m.some(x=>x.type==="video")?"ВИДЕО":m.length?"ФОТО":"ЗАМЕТКА",media=m.length?'<div class="post-media '+(m.length===1?"single":"")+'">'+m.slice(0,4).map((x,i)=>'<div class="media-item" data-post-media data-post-id="'+p.id+'" data-media-index="'+i+'">'+(x.type==="video"?'<video muted playsinline preload="metadata" src="'+esc(x.url)+'"></video>':'<img loading="lazy" src="'+esc(x.url)+'" alt="Фото из записи">')+(i===3&&m.length>4?'<div class="media-more">+'+(m.length-4)+'</div>':"")+'</div>').join("")+'</div>':"",own=state.user&&p.user_id===state.user.id;return '<article class="post-card"><aside class="post-meta"><span class="post-date"><time>'+date(p.created_at)+'</time></span><span class="post-author">'+esc(p.author_name||"Николай")+'</span><span class="post-category">'+type+'</span></aside><div class="post-content">'+(p.body?'<p class="post-text">'+esc(p.body)+'</p>':"")+media+(own?'<div class="post-actions"><button class="post-action" data-edit-post="'+p.id+'">Изменить запись</button><button class="post-action delete" data-delete-post="'+p.id+'">Удалить</button></div>':"")+'</div></article>';}).join("");}
async function deletePost(id){const p=state.posts.find(x=>x.id===id);if(!p||p.user_id!==state.user?.id||!confirm("Удалить запись без возможности восстановления?"))return;const {error}=await supabase.from("personal_blog_posts").delete().eq("id",id).eq("user_id",state.user.id);if(error){toast(error.message,true);return;}const paths=(p.media||[]).map(x=>x.path).filter(Boolean);if(paths.length)await supabase.storage.from(BUCKET).remove(paths);toast("Запись удалена.");await loadPosts(true);}
async function deleteStory(id){const s=state.stories.find(x=>x.id===id);if(!s||s.user_id!==state.user?.id||!confirm("Удалить эту историю?"))return;const {error}=await supabase.from("personal_blog_stories").delete().eq("id",id).eq("user_id",state.user.id);if(error){toast(error.message,true);return;}if(s.media?.path)await supabase.storage.from(BUCKET).remove([s.media.path]);toast("История удалена.");await loadStories();}
function openViewer(items,index,caption){if(!items?.length)return;state.viewerItems=items;state.viewerIndex=index;$("#viewerCaption").textContent=caption||"";renderViewer();$("#viewer").showModal();}
function renderViewer(){const item=state.viewerItems[state.viewerIndex];if(!item)return;const media=document.createElement(item.type==="video"?"video":"img");media.src=item.url;if(media.tagName==="VIDEO"){media.controls=true;media.autoplay=true;media.playsInline=true;}else media.alt="Медиа из личного дневника";$("#viewerContent").replaceChildren(media);$("#viewerPrev").hidden=$("#viewerNext").hidden=state.viewerItems.length<2;$("#viewerCounter").textContent=(state.viewerIndex+1)+" / "+state.viewerItems.length;}
function moveViewer(d){state.viewerIndex=(state.viewerIndex+d+state.viewerItems.length)%state.viewerItems.length;renderViewer();}
init().catch(err=>{console.error(err);toast("Не удалось запустить дневник.",true);});