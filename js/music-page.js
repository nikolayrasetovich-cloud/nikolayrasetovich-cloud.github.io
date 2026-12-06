import { requireSupabase } from "./supabase.js";

const $ = id => document.getElementById(id);
const audio = $("tmusicAudio");
const fallbackCover = "/images/RADIO-TTFBB.png";
let youtubePlayer=null, youtubeReady=null, youtubeLoggedId=null;
const YOUTUBE_SEARCH="/.netlify/functions/youtube-search";
const state = { client:null,user:null,tracks:[],likes:new Set(),playlists:[],current:null,queue:[],queueIndex:0,shuffle:false,repeat:0,view:"home",activePlaylist:null,history:[],wave:[],daily:[],searchToken:0 };

const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const cover = track => track.cover_url || fallbackCover;
const duration = value => { const n=Number(value)||0; return Math.floor(n/60)+":"+String(Math.floor(n%60)).padStart(2,"0"); };
const notify = (message,error=false) => { const box=$("notice"); box.textContent=message; box.classList.toggle("error",error); box.classList.add("show"); window.clearTimeout(notify.timer); notify.timer=window.setTimeout(()=>box.classList.remove("show"),5000); };
const requireLogin = () => { if(state.user) return true; notify("Войди в аккаунт, чтобы сохранять лайки и плейлисты.",true); return false; };

function trackCard(track){
  const liked=state.likes.has(track.id);
  return '<article class="track-card"><img class="track-cover" src="'+escapeHtml(cover(track))+'" alt="" loading="lazy" onerror="this.src=\''+fallbackCover+'\'"><h3 title="'+escapeHtml(track.title)+'">'+escapeHtml(track.title)+'</h3><p>'+escapeHtml(track.artist)+'</p><div class="track-actions"><button class="track-play" data-play="'+track.id+'" aria-label="Слушать"><i class="fa-solid fa-play"></i></button><button class="track-like '+(liked?"liked":"")+'" data-like="'+track.id+'" aria-label="Мне нравится"><i class="'+(liked?"fa-solid":"fa-regular")+' fa-heart"></i></button><button class="track-add" data-add="'+track.id+'" aria-label="Добавить в плейлист"><i class="fa-solid fa-plus"></i></button></div></article>';
}
function renderCards(target,tracks,empty){ $(target).innerHTML=tracks.length?tracks.map(trackCard).join(""):'<div class="empty-state">'+escapeHtml(empty||"Пока нет треков.")+'</div>'; }
function renderRows(target,tracks){
  $(target).innerHTML=tracks.length?tracks.map((t,i)=>'<div class="track-row"><span class="row-index">'+(i+1)+'</span><img src="'+escapeHtml(cover(t))+'" alt=""><div><strong>'+escapeHtml(t.title)+'</strong><span>'+escapeHtml(t.artist)+'</span></div><span class="row-duration">'+duration(t.duration_seconds)+'</span><button class="track-play" data-play="'+t.id+'" aria-label="Слушать"><i class="fa-solid fa-play"></i></button><button class="row-like '+(state.likes.has(t.id)?"liked":"")+'" data-like="'+t.id+'" aria-label="Мне нравится"><i class="'+(state.likes.has(t.id)?"fa-solid":"fa-regular")+' fa-heart"></i></button></div>').join(""):'<div class="empty-state">Здесь пока нет треков.</div>';
}
function switchView(view){
  const changed=state.view!==view;
  state.view=view;
  document.querySelectorAll(".music-view").forEach(el=>el.hidden=true);
  const target=$(view+"View")||$("emptyView"); target.hidden=false;
  document.querySelectorAll(".nav-item").forEach(el=>el.classList.toggle("active",el.dataset.view===view));
  if(view==="liked") renderRows("likedTracks",state.tracks.filter(t=>state.likes.has(t.id)));
  if(view==="wave") renderCards("waveTracks",state.wave,"Послушай и отметь несколько треков — волна начнёт лучше понимать твой вкус.");
  if(view==="daily") renderCards("dailyTracks",state.daily,"В каталоге пока недостаточно музыки для подборки.");
  if(view==="search") renderSearch($("musicSearch").value).catch(error=>console.warn(error));
  if(view==="playlist") renderPlaylist();
  if(changed)window.scrollTo({top:0,behavior:"smooth"});
}
function normalizeYouTube(item){
  const videoId=String(item.id?.videoId||item.videoId||"");
  const snippet=item.snippet||{},thumbs=snippet.thumbnails||{};
  return {id:"youtube:"+videoId,external_id:videoId,source:"youtube",title:snippet.title||"Без названия",artist:snippet.channelTitle||"YouTube",album:"",genre:"Музыка",cover_url:thumbs.high?.url||thumbs.medium?.url||thumbs.default?.url||null,audio_url:null,duration_seconds:0};
}
async function youtubeRequest(query){
  const response=await fetch(YOUTUBE_SEARCH+"?q="+encodeURIComponent(query||"music"),{headers:{Accept:"application/json"}});
  const payload=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(payload.error||"Поиск YouTube временно недоступен ("+response.status+").");
  return (payload.items||[]).map(normalizeYouTube).filter(t=>t.external_id);
}
async function renderSearch(query){
  const q=String(query||"").trim(),token=++state.searchToken;
  if(!q){document.__tmusicSearchTracks=state.tracks;renderCards("searchResults",state.tracks,"Каталог пока пуст.");return;}
  $("searchResults").innerHTML='<div class="empty-state">Ищем на YouTube…</div>';
  try{
    const external=await youtubeRequest(q);
    if(token!==state.searchToken)return;
    const local=state.tracks.filter(t=>t.source==="local"&&[t.title,t.artist,t.album,t.genre].some(v=>String(v||"").toLowerCase().includes(q.toLowerCase())));
    const merged=[...external,...local];
    state.tracks=[...state.tracks,...external.filter(x=>!state.tracks.some(t=>t.id===x.id))];
    document.__tmusicSearchTracks=merged;
    renderCards("searchResults",merged,"По этому запросу ничего не найдено.");
  }catch(error){
    if(token!==state.searchToken)return;
    const local=state.tracks.filter(t=>[t.title,t.artist,t.album,t.genre].some(v=>String(v||"").toLowerCase().includes(q.toLowerCase())));
    document.__tmusicSearchTracks=local;renderCards("searchResults",local,"Поиск YouTube сейчас недоступен. Проверь API-ключ и настройки Netlify.");notify(error.message,true);
  }
}

function renderSidebar(){
  $("accountStatus").textContent=state.user?(state.user.email||"Аккаунт подключён"):"Гостевой режим";
  $("authButton").innerHTML=state.user?'<i class="fa-solid fa-user-check"></i><span>Аккаунт</span>':'<i class="fa-regular fa-user"></i><span>Войти</span>';
  $("playlistList").innerHTML=state.playlists.length?state.playlists.map(p=>'<button class="playlist-link" data-playlist="'+p.id+'"><i class="fa-solid fa-music"></i> '+escapeHtml(p.title)+'</button>').join(""):'<p class="muted small">'+(state.user?"Создай свой первый плейлист.":"Войди, чтобы сохранять плейлисты")+'</p>';
}
function makeDaily(){
  const seed=new Date().toISOString().slice(0,10).replace(/-/g,"");
  const sorted=[...state.tracks].sort((a,b)=>hash(seed+a.id)-hash(seed+b.id));
  state.daily=sorted.slice(0,Math.min(12,sorted.length));
  $("dailyDate").textContent=new Date().toLocaleDateString("ru-RU",{day:"numeric",month:"long",year:"numeric"});
  renderCards("homeTracks",state.wave.length?state.wave.slice(0,8):sorted.slice(0,8),"В каталоге пока нет треков.");
  renderCards("dailyTracks",state.daily,"Добавь треки в каталог, чтобы собрать плейлист дня.");
}
function hash(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
function makeWave(){
  const liked=state.tracks.filter(t=>state.likes.has(t.id));
  const recent=state.history.map(id=>state.tracks.find(t=>t.id===id)).filter(Boolean);
  const seeds=[...liked,...recent];
  if(!seeds.length){state.wave=[...state.tracks].sort((a,b)=>hash(a.id)-hash(b.id)).slice(0,12);$("waveHint").textContent="Пока это открытие каталога. Ставь лайки и слушай — подборка станет персональной.";return;}
  const genres=new Map(),artists=new Map();
  seeds.forEach(t=>{if(t.genre)genres.set(t.genre,(genres.get(t.genre)||0)+2);if(t.artist)artists.set(t.artist,(artists.get(t.artist)||0)+1);});
  state.wave=state.tracks.filter(t=>!state.likes.has(t.id)).map(t=>({t,score:(genres.get(t.genre)||0)*3+(artists.get(t.artist)||0)*4+hash(t.id)%7})).sort((a,b)=>b.score-a.score).map(x=>x.t).slice(0,16);
  if(!state.wave.length)state.wave=[...state.tracks];
  $("waveHint").textContent="Учитываются твои лайки и недавние прослушивания.";
}
async function loadUserData(){
  if(!state.user){state.likes.clear();state.playlists=[];state.history=[];renderSidebar();return;}
  const c=state.client,uid=state.user.id;
  const [likes,externalLikes,lists,history,externalHistory]=await Promise.all([
    c.from("music_likes").select("track_id").eq("user_id",uid),
    c.from("music_external_likes").select("source,external_track_id").eq("user_id",uid),
    c.from("music_playlists").select("id,title,description,is_daily,created_at").eq("owner_id",uid).order("created_at",{ascending:false}),
    c.from("music_play_events").select("track_id").eq("user_id",uid).order("played_at",{ascending:false}).limit(40),
    c.from("music_external_play_events").select("source,external_track_id").eq("user_id",uid).order("played_at",{ascending:false}).limit(40)
  ]);
  for(const result of [likes,externalLikes,lists,history,externalHistory])if(result.error)throw result.error;
  state.likes=new Set([...(likes.data||[]).map(x=>x.track_id),...(externalLikes.data||[]).map(x=>x.source+":"+x.external_track_id)]);
  state.playlists=lists.data||[];
  state.history=[...(history.data||[]).map(x=>x.track_id),...(externalHistory.data||[]).map(x=>x.source+":"+x.external_track_id)];
  renderSidebar();
}
async function loadTracks(){
  const localResult=await state.client.from("music_tracks").select("id,title,artist,album,genre,cover_url,audio_url,duration_seconds").eq("is_published",true).order("created_at",{ascending:false});
  if(localResult.error)console.warn("Локальная библиотека недоступна:",localResult.error.message);
  let external=[];
  try{external=await youtubeRequest("music");}
  catch(error){console.warn("YouTube catalog unavailable:",error);if(!localResult.data?.length)throw error;notify("Каталог YouTube недоступен. Проверь API-ключ и Netlify Deploy.",true);}
  const local=(localResult.data||[]).map(t=>({...t,source:"local"}));
  state.tracks=[...external,...local];
  makeWave();makeDaily();renderCards("homeTracks",state.wave.slice(0,8),"В каталоге пока нет треков.");
  document.__tmusicSearchTracks=state.tracks;
}

async function toggleLike(id){
  if(!requireLogin())return;
  const track=state.tracks.find(t=>t.id===id)||document.__tmusicSearchTracks?.find(t=>t.id===id);
  if(!track)throw new Error("Трек больше не найден в каталоге.");
  const liked=state.likes.has(id),external=track.source!=="local";
  const table=external?"music_external_likes":"music_likes";
  const result=liked
    ?await state.client.from(table).delete().eq("user_id",state.user.id).eq(external?"external_track_id":"track_id",external?track.external_id:id)
    :await state.client.from(table).insert(external?{user_id:state.user.id,source:track.source,external_track_id:track.external_id}:{user_id:state.user.id,track_id:id});
  if(result.error)throw result.error;
  if(liked)state.likes.delete(id);else state.likes.add(id);
  makeWave();renderCards("homeTracks",state.wave.slice(0,8));
  if(state.view==="liked")renderRows("likedTracks",state.tracks.filter(t=>state.likes.has(t.id)));
  document.querySelectorAll('[data-like="'+id+'"]').forEach(btn=>{btn.classList.toggle("liked",!liked);btn.innerHTML='<i class="'+(!liked?"fa-solid":"fa-regular")+' fa-heart"></i>';});
  if(state.current?.id===id){$("playerLike").classList.toggle("liked",!liked);$("playerLike").innerHTML='<i class="'+(!liked?"fa-solid":"fa-regular")+' fa-heart"></i>';}
}

async function createPlaylist(event){
  event.preventDefault();if(!requireLogin())return;
  const title=$("playlistName").value.trim();if(!title)return;
  const {data,error}=await state.client.from("music_playlists").insert({owner_id:state.user.id,title,description:$("playlistDescriptionInput").value.trim()||null}).select("id,title,description,is_daily,created_at").single();
  if(error)throw error;state.playlists.unshift(data);renderSidebar();$("playlistDialog").close();$("playlistForm").reset();notify("Плейлист создан.");
}
async function addToPlaylist(id){
  if(!requireLogin())return;
  const track=state.tracks.find(t=>t.id===id)||document.__tmusicSearchTracks?.find(t=>t.id===id);
  if(!track)throw new Error("Трек не найден.");
  if(!state.playlists.length){notify("Сначала создай плейлист.");$("playlistDialog").showModal();return;}
  const labels=state.playlists.map((p,i)=>(i+1)+". "+p.title).join("\n");
  const answer=prompt("В какой плейлист добавить трек? Введи номер:\n"+labels,"1");
  const index=Number(answer)-1;
  if(answer===null||!Number.isInteger(index)||index<0||index>=state.playlists.length)return;
  const chosen=state.playlists[index];
  const result=track.source!=="local"
    ?await state.client.from("music_external_playlist_tracks").insert({playlist_id:chosen.id,source:track.source,external_track_id:track.external_id,track_data:track,position:0})
    :await state.client.from("music_playlist_tracks").insert({playlist_id:chosen.id,track_id:id,position:0});
  if(result.error&&result.error.code!=="23505")throw result.error;
  notify("Трек добавлен в «"+chosen.title+"».");
}

async function openPlaylist(id){
  const p=state.playlists.find(x=>x.id===id);if(!p)return;
  state.activePlaylist=p;
  const [local,external]=await Promise.all([
    state.client.from("music_playlist_tracks").select("track_id,position,music_tracks(id,title,artist,album,genre,cover_url,audio_url,duration_seconds)").eq("playlist_id",id).order("position"),
    state.client.from("music_external_playlist_tracks").select("external_track_id,track_data,position").eq("playlist_id",id).order("position")
  ]);
  if(local.error)throw local.error;if(external.error)throw external.error;
  state.activePlaylist.tracks=[...(local.data||[]).map(x=>({...x.music_tracks,source:"local"})).filter(Boolean),...(external.data||[]).map(x=>x.track_data).filter(Boolean)];
  $("playlistHeader").innerHTML='<div class="collection-icon"><i class="fa-solid fa-music"></i></div><div><span class="section-kicker">ТВОЯ МЕДИАТЕКА</span><h1>'+escapeHtml(p.title)+'</h1><p>'+escapeHtml(p.description||"Твой личный плейлист")+'</p></div>';
  renderRows("playlistTracks",state.activePlaylist.tracks);switchView("playlist");
}

async function deletePlaylist(){
  if(!state.activePlaylist||!requireLogin())return;
  if(!confirm("Удалить плейлист «"+state.activePlaylist.title+"»?"))return;
  const {error}=await state.client.from("music_playlists").delete().eq("id",state.activePlaylist.id);if(error)throw error;
  state.playlists=state.playlists.filter(p=>p.id!==state.activePlaylist.id);state.activePlaylist=null;renderSidebar();switchView("home");notify("Плейлист удалён.");
}
async function logPlay(track){
  if(!state.user)return;
  const result=track.source!=="local"
    ?await state.client.from("music_external_play_events").insert({user_id:state.user.id,source:track.source,external_track_id:track.external_id})
    :await state.client.from("music_play_events").insert({user_id:state.user.id,track_id:track.id,progress_seconds:0});
  if(result.error)console.warn("Не удалось сохранить историю:",result.error.message);
  state.history.unshift(track.id);state.history=state.history.slice(0,40);makeWave();
}

function setCurrent(track,autoplay=true,queue=null){
  state.current=track;if(queue)state.queue=queue;
  $("playerCover").src=cover(track);$("playerTitle").textContent=track.title;$("playerArtist").textContent=track.artist;
  $("playerLike").disabled=!state.user;$("playerLike").classList.toggle("liked",state.likes.has(track.id));$("playerLike").innerHTML='<i class="'+(state.likes.has(track.id)?"fa-solid":"fa-regular")+' fa-heart"></i>';
  if(track.source==="youtube"){
    audio.pause();audio.removeAttribute("src");audio.load();$("youtubePlayerStage").hidden=false;
    if(autoplay)playYouTube(track.external_id,track);else if(youtubePlayer)youtubePlayer.cueVideoById(track.external_id);
  }else{
    $("youtubePlayerStage").hidden=true;if(youtubePlayer)youtubePlayer.stopVideo();
    audio.src=track.audio_url;audio.load();
    if(autoplay)audio.play().then(()=>logPlay(track)).catch(()=>notify("Не удалось воспроизвести аудиофайл. Проверь audio_url.",true));
  }
  renderQueue();
}
async function playYouTube(videoId,track){
  try{await ensureYouTubePlayer();youtubePlayer.loadVideoById(videoId);if(track)state.current=track;}
  catch(error){notify(error.message||"Не удалось запустить YouTube-плеер.",true);}
}
function loadYouTubeApi(){
  if(window.YT?.Player)return Promise.resolve();
  if(youtubeReady)return youtubeReady;
  youtubeReady=new Promise((resolve,reject)=>{
    window.onYouTubeIframeAPIReady=()=>resolve();
    const script=document.createElement("script");script.src="https://www.youtube.com/iframe_api";script.onerror=()=>reject(new Error("Не удалось загрузить YouTube-плеер."));document.head.appendChild(script);
  });
  return youtubeReady;
}
async function ensureYouTubePlayer(){
  await loadYouTubeApi();
  if(youtubePlayer)return;
  await new Promise(resolve=>{
    youtubePlayer=new YT.Player("youtubePlayerHost",{width:"640",height:"360",videoId:"",playerVars:{playsinline:1,rel:0},events:{
      onReady:()=>resolve(),
      onStateChange:event=>{
        if(event.data===YT.PlayerState.PLAYING){
          $("togglePlayback").innerHTML='<i class="fa-solid fa-pause"></i>';
          if(state.current&&youtubeLoggedId!==state.current.id){youtubeLoggedId=state.current.id;logPlay(state.current);}
        }else if(event.data===YT.PlayerState.PAUSED||event.data===YT.PlayerState.ENDED){
          $("togglePlayback").innerHTML='<i class="fa-solid fa-play"></i>';
          if(event.data===YT.PlayerState.ENDED)next();
        }
      },
      onError:()=>notify("YouTube не разрешил воспроизведение этого видео. Выбери другой результат.",true)
    }});
  });
}
function playList(list,index=0){if(!list.length)return;state.queue=[...list];state.queueIndex=index;setCurrent(state.queue[index],true);}
function next(){
  if(!state.queue.length)return;
  if(state.shuffle&&state.queue.length>1){let i;do{i=Math.floor(Math.random()*state.queue.length);}while(i===state.queueIndex);state.queueIndex=i;}
  else if(state.queueIndex<state.queue.length-1)state.queueIndex++;
  else if(state.repeat===1)state.queueIndex=0;else{if(state.current?.source==="youtube")youtubePlayer?.pauseVideo();else audio.pause();return;}
  setCurrent(state.queue[state.queueIndex],true);
}
function previous(){const position=state.current?.source==="youtube"?(youtubePlayer?.getCurrentTime()||0):audio.currentTime;if(position>3){if(state.current?.source==="youtube")youtubePlayer.seekTo(0,true);else audio.currentTime=0;return;}state.queueIndex=Math.max(0,state.queueIndex-1);if(state.queue[state.queueIndex])setCurrent(state.queue[state.queueIndex],true);}
function renderQueue(){$("queueItems").innerHTML=state.queue.map((t,i)=>'<div class="queue-row" data-queue="'+i+'"><img src="'+escapeHtml(cover(t))+'" alt=""><div>'+escapeHtml(t.title)+'<span>'+escapeHtml(t.artist)+'</span></div></div>').join("")||'<p class="muted small">Очередь пуста.</p>';}
function bindEvents(){
  document.addEventListener("click",async e=>{
    const play=e.target.closest("[data-play]"),like=e.target.closest("[data-like]"),add=e.target.closest("[data-add]"),view=e.target.closest("[data-view]"),go=e.target.closest("[data-go]"),pl=e.target.closest("[data-playlist]"),queue=e.target.closest("[data-queue]");
    try{
      if(play){const track=state.tracks.find(t=>t.id===play.dataset.play)||document.__tmusicSearchTracks?.find(t=>t.id===play.dataset.play)||state.activePlaylist?.tracks?.find(t=>t.id===play.dataset.play);if(track){const list=state.tracks.some(t=>t.id===track.id)?state.tracks:(state.activePlaylist?.tracks?.some(t=>t.id===track.id)?state.activePlaylist.tracks:[track,...state.tracks]);playList(list,list.indexOf(track));}}
      if(like)await toggleLike(like.dataset.like);
      if(add)await addToPlaylist(add.dataset.add);
      if(view)switchView(view.dataset.view);
      if(go)switchView(go.dataset.go);
      if(pl)await openPlaylist(pl.dataset.playlist);
      if(queue){state.queueIndex=Number(queue.dataset.queue);setCurrent(state.queue[state.queueIndex],true);}
    }catch(err){console.error(err);notify(err.message||"Не удалось выполнить действие.",true);}
  });
  let searchTimer=null;
  $("musicSearch").addEventListener("input",e=>{switchView("search");window.clearTimeout(searchTimer);const value=e.target.value;searchTimer=window.setTimeout(()=>renderSearch(value).catch(err=>console.warn(err)),450);});
  $("goHome").addEventListener("click",()=>switchView("home"));
  $("createPlaylist").addEventListener("click",()=>{if(requireLogin())$("playlistDialog").showModal();});
  $("playlistForm").addEventListener("submit",e=>createPlaylist(e).catch(err=>notify(err.message,true)));
  $("authButton").addEventListener("click",async()=>{if(state.user){notify("Аккаунт: "+(state.user.email||"выполнен вход"));return;}const email=prompt("Введи email для входа или регистрации:");if(!email)return;const password=prompt("Введи пароль (не менее 6 символов):");if(!password)return;try{const {data,error}=await state.client.auth.signInWithPassword({email,password});if(error)throw error;state.user=data.user;await loadUserData();makeWave();notify("Вход выполнен.");}catch(err){if(err.message.includes("Invalid login credentials")){if(confirm("Аккаунт не найден или пароль неверный. Создать новый аккаунт с этим email?")){const {data:created,error:signupError}=await state.client.auth.signUp({email,password});if(signupError)throw signupError;if(created.session&&created.user){state.user=created.user;await loadUserData();makeWave();notify("Аккаунт создан.");}else notify("Проверь почту и подтверди регистрацию.");}}else notify(err.message,true);}});
  $("refreshWave").addEventListener("click",()=>{makeWave();renderCards("waveTracks",state.wave);});
  $("playDaily").addEventListener("click",()=>playList(state.daily));$("playDailyPage").addEventListener("click",()=>playList(state.daily));
  $("playPlaylist").addEventListener("click",()=>playList(state.activePlaylist?.tracks||[]));
  $("deletePlaylist").addEventListener("click",()=>deletePlaylist().catch(e=>notify(e.message,true)));
  $("playerLike").addEventListener("click",()=>state.current&&toggleLike(state.current.id).catch(e=>notify(e.message,true)));
  $("togglePlayback").addEventListener("click",()=>{if(!state.current){playList(state.tracks);return;}if(state.current.source==="youtube"){const status=youtubePlayer?.getPlayerState();if(status===window.YT?.PlayerState.PLAYING)youtubePlayer.pauseVideo();else youtubePlayer?.playVideo();}else if(audio.paused)audio.play().catch(()=>{});else audio.pause();});
  $("nextTrack").addEventListener("click",next);$("previousTrack").addEventListener("click",previous);
  $("shuffleTrack").addEventListener("click",()=>{state.shuffle=!state.shuffle;$("shuffleTrack").classList.toggle("active",state.shuffle);});
  $("repeatTrack").addEventListener("click",()=>{state.repeat=(state.repeat+1)%2;$("repeatTrack").classList.toggle("active",state.repeat===1);});
  $("volume").addEventListener("input",e=>{const value=Number(e.target.value);audio.volume=value;if(state.current?.source==="youtube")youtubePlayer?.setVolume(value*100);});
  $("progress").addEventListener("input",e=>{const fraction=Number(e.target.value)/1000;if(state.current?.source==="youtube"){const total=youtubePlayer?.getDuration()||0;if(total)youtubePlayer.seekTo(fraction*total,true);}else if(Number.isFinite(audio.duration))audio.currentTime=fraction*audio.duration;});
  window.setInterval(()=>{if(state.current?.source!=="youtube"||!youtubePlayer)return;const total=youtubePlayer.getDuration()||0,current=youtubePlayer.getCurrentTime()||0;$("progress").value=total?current/total*1000:0;$("elapsed").textContent=duration(current);$("total").textContent=duration(total);},500);
  audio.addEventListener("timeupdate",()=>{const p=audio.duration?audio.currentTime/audio.duration*1000:0;$("progress").value=p;$("elapsed").textContent=duration(audio.currentTime);});
  audio.addEventListener("loadedmetadata",()=>$("total").textContent=duration(audio.duration));
  audio.addEventListener("play",()=>$("togglePlayback").innerHTML='<i class="fa-solid fa-pause"></i>');
  audio.addEventListener("pause",()=>$("togglePlayback").innerHTML='<i class="fa-solid fa-play"></i>');
  audio.addEventListener("ended",next);
  $("queueToggle").addEventListener("click",()=>$("queuePanel").hidden=!$("queuePanel").hidden);
  $("closeQueue").addEventListener("click",()=>$("queuePanel").hidden=true);
  $("dailyHero").addEventListener("click",e=>{if(e.target.closest("#playDaily"))return;switchView("daily");});
}
async function init(){
  try{
    state.client=requireSupabase();audio.volume=.8;
    loadYouTubeApi().catch(error=>{console.warn("YouTube player API:",error);notify(error.message,true);});
    const {data:{user},error}=await state.client.auth.getUser();if(error)throw error;state.user=user||null;
    renderSidebar();await loadTracks();await loadUserData();makeWave();makeDaily();bindEvents();
    if(state.tracks.length)switchView("home");
  }catch(error){console.error("T-MUSIC init:",error);notify(error.message||"Не удалось подключиться к музыкальной платформе.",true);$("homeTracks").innerHTML='<div class="empty-state">Не удалось загрузить каталог. Проверь настройки Supabase и SQL-миграцию T-MUSIC.</div>';$("accountStatus").textContent="Нет подключения";}
}
init();
