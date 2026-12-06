import { requireSupabase } from "./supabase.js";
const $=id=>document.getElementById(id);
const client=requireSupabase();
const notice=(message,error=false)=>{const el=$("adminNotice");el.textContent=message;el.classList.toggle("error",error);el.classList.add("show");};
async function editor(){
 const {data:{user},error}=await client.auth.getUser();if(error)throw error;if(!user)throw new Error("Сначала войди в аккаунт на сайте.");
 const {data:roles,error:roleError}=await client.from("user_roles").select("role").eq("user_id",user.id);if(roleError)throw roleError;
 if(!(roles||[]).some(x=>["admin","editor"].includes(x.role)))throw new Error("Доступ только для Editor и Admin.");
 return user;
}
async function load(){
 const {data,error}=await client.from("music_tracks").select("id,title,artist,genre,is_published,created_at").order("created_at",{ascending:false});
 if(error)throw error;
 $("adminTrackList").innerHTML=(data||[]).length?data.map(t=>'<div class="track-row"><span class="row-index"><i class="fa-solid fa-music"></i></span><div><strong>'+esc(t.title)+'</strong><span>'+esc(t.artist)+' · '+esc(t.genre||"Без жанра")+'</span></div><span class="row-duration">'+(t.is_published?"Опубликован":"Черновик")+'</span><button data-toggle="'+t.id+'" data-published="'+t.is_published+'">'+(t.is_published?"Скрыть":"Опубликовать")+'</button><button data-delete="'+t.id+'" aria-label="Удалить"><i class="fa-solid fa-trash"></i></button></div>').join(""):'<div class="empty-state">Каталог пуст.</div>';
}
const esc=s=>String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
$("trackForm").addEventListener("submit",async e=>{
 e.preventDefault();const formEl=e.currentTarget;const button=$("uploadTrack");button.disabled=true;button.textContent="Загружаем…";
 try{
  const user=await editor();const form=new FormData(e.currentTarget);const audio=form.get("audio"),cover=form.get("cover");
  if(!audio||!audio.size)throw new Error("Выбери аудиофайл.");
  if(!audio.type.startsWith("audio/"))throw new Error("Файл должен быть аудиозаписью.");
  if(audio.size>50*1024*1024)throw new Error("Максимальный размер аудио — 50 МБ.");
  const ext=(audio.name.split(".").pop()||"mp3").toLowerCase().replace(/[^a-z0-9]/g,"")||"mp3";
  const audioPath="tracks/"+crypto.randomUUID()+"."+ext;
  const up=await client.storage.from("tmusic").upload(audioPath,audio,{contentType:audio.type,upsert:false});if(up.error)throw up.error;
  let coverUrl=null;
  if(cover&&cover.size){if(!["image/jpeg","image/png","image/webp"].includes(cover.type))throw new Error("Обложка должна быть JPG, PNG или WebP.");const cp="covers/"+crypto.randomUUID()+"."+cover.name.split(".").pop().toLowerCase();const cu=await client.storage.from("tmusic").upload(cp,cover,{contentType:cover.type,upsert:false});if(cu.error)throw cu.error;coverUrl=client.storage.from("tmusic").getPublicUrl(cp).data.publicUrl;}
  const audioUrl=client.storage.from("tmusic").getPublicUrl(audioPath).data.publicUrl;
  const {error}=await client.from("music_tracks").insert({title:String(form.get("title")).trim(),artist:String(form.get("artist")).trim(),album:String(form.get("album")||"").trim()||null,genre:String(form.get("genre")||"").trim()||null,audio_url:audioUrl,cover_url:coverUrl,duration_seconds:null,is_published:form.get("publish")==="on",created_by:user.id});
  if(error)throw error;formEl.reset();notice("Трек добавлен в каталог.");await load();
 }catch(err){console.error(err);notice(err.message||"Не удалось загрузить трек.",true);}finally{button.disabled=false;button.textContent="Загрузить трек";}
});
$("adminTrackList").addEventListener("click",async e=>{
 const toggle=e.target.closest("[data-toggle]"),del=e.target.closest("[data-delete]");
 try{if(toggle){const id=toggle.dataset.toggle;const {error}=await client.from("music_tracks").update({is_published:toggle.dataset.published!=="true"}).eq("id",id);if(error)throw error;await load();}
 if(del){if(!confirm("Удалить запись о треке? Загруженные файлы в Storage останутся."))return;const {error}=await client.from("music_tracks").delete().eq("id",del.dataset.delete);if(error)throw error;await load();}}
 catch(err){notice(err.message,true);}
});
$("refreshTracks").addEventListener("click",()=>load().catch(e=>notice(e.message,true)));
editor().then(load).catch(e=>{notice(e.message,true);$("trackForm").hidden=true;});
