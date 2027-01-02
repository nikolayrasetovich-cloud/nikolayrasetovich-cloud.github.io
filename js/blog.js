import { supabase } from "./supabase.js";
const $=s=>document.querySelector(s),BUCKET="personal-blog-media";
const state={posts:[],stories:[],page:0,pageSize:12,hasMore:true,filter:"all",query:"",viewer:[],viewerIndex:0};
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const date=v=>new Date(v).toLocaleDateString("ru-RU",{day:"numeric",month:"long",year:"numeric"});
function mediaMarkup(m){if(!m?.url)return "";return m.type==="video"?'<video muted playsinline preload="metadata" src="'+esc(m.url)+'"></video>':'<img loading="lazy" src="'+esc(m.url)+'" alt="">';}
async function init(){
 $("#year").textContent=new Date().getFullYear();
 $("#menuToggle").addEventListener("click",()=>document.querySelector(".site-header nav").classList.toggle("open"));
 $("#searchPosts").addEventListener("input",e=>{state.query=e.target.value.trim().toLocaleLowerCase("ru");render();});
 $("#filterPosts").addEventListener("change",e=>{state.filter=e.target.value;render();});
 $("#loadMore").addEventListener("click",()=>loadPosts());
 $("#storiesTrack").addEventListener("click",e=>{const b=e.target.closest("[data-story]");if(!b)return;const s=state.stories[+b.dataset.story];openViewer([s.media],0,s.caption||"");});
 $("#feedGrid").addEventListener("click",e=>{const b=e.target.closest("[data-post]");if(!b)return;const p=state.posts.find(x=>x.id===b.dataset.post);if(p)openViewer(p.media||[],+b.dataset.index,p.body||"");});
 $("#featuredPost").addEventListener("click",e=>{const b=e.target.closest("[data-featured]");if(!b)return;const p=state.posts[0];if(p)openViewer(p.media||[],0,p.body||"");});
 $("#closeViewer").addEventListener("click",()=>$("#viewer").close());$("#viewerPrev").addEventListener("click",()=>move(-1));$("#viewerNext").addEventListener("click",()=>move(1));
 $("#viewer").addEventListener("click",e=>{if(e.target===$("#viewer"))$("#viewer").close();});
 document.addEventListener("keydown",e=>{if($("#viewer").open){if(e.key==="Escape")$("#viewer").close();if(e.key==="ArrowLeft")move(-1);if(e.key==="ArrowRight")move(1);}});
 if(!supabase){$("#feedGrid").innerHTML='<p class="loading">Лента временно недоступна.</p>';return;}
 await Promise.all([loadPosts(),loadStories()]);
}
async function loadPosts(){if(!state.hasMore)return;const from=state.page*state.pageSize,to=from+state.pageSize-1;const {data,error}=await supabase.from("personal_blog_posts").select("*").order("created_at",{ascending:false}).range(from,to);if(error){console.error(error);$("#feedGrid").innerHTML='<p class="loading">Не удалось загрузить публикации.</p>';return;}const rows=data||[];state.posts.push(...rows);state.page++;state.hasMore=rows.length===state.pageSize;$("#loadMore").hidden=!state.hasMore;render();}
async function loadStories(){const {data,error}=await supabase.from("personal_blog_stories").select("*").gt("expires_at",new Date().toISOString()).order("created_at",{ascending:false}).limit(80);if(error){console.warn(error);return;}state.stories=data||[];$("#storiesTrack").innerHTML=state.stories.length?state.stories.map((s,i)=>'<button class="story" data-story="'+i+'"><div class="story-thumb">'+mediaMarkup(s.media)+'</div><span class="story-name">'+esc(s.author_name||"Николай")+'</span></button>').join(""):'<span class="loading">Новых историй пока нет.</span>';}
function render(){const filtered=state.posts.filter(p=>{const m=p.media||[],type=m.some(x=>x.type==="video")?"video":m.length?"photo":"text";return(state.filter==="all"||state.filter===type)&&(!state.query||(p.body||"").toLocaleLowerCase("ru").includes(state.query));});$("#emptyState").hidden=filtered.length>0;
 if(state.posts.length&&state.page===1){const p=state.posts[0],m=p.media?.[0];$("#featuredPost").innerHTML='<article class="featured-card">'+(m?'<div class="featured-media" data-featured>'+mediaMarkup(m)+'</div>':'<div class="featured-media"></div>')+'<div class="featured-copy"><span class="eyebrow">ПОСЛЕДНЯЯ ПУБЛИКАЦИЯ</span><h3>'+esc((p.body||"НОВОСТИ И СОБЫТИЯ").slice(0,90))+'</h3><span class="post-date">'+date(p.created_at)+'</span>'+(p.body?'<p>'+esc(p.body.slice(0,260))+(p.body.length>260?"…":"")+'</p>':"")+'</div></article>';}
 const cards=filtered.filter(p=>p.id!==state.posts[0]?.id||state.filter!=="all"||state.query);$("#feedGrid").innerHTML=cards.map(p=>{const m=p.media?.[0],type=m?.type==="video"?"ВИДЕО":m?"ФОТО":"ЗАМЕТКА";return '<article class="news-card">'+(m?'<div class="card-media" data-post="'+p.id+'" data-index="0">'+mediaMarkup(m)+'</div>':'<div class="card-media"></div>')+'<div class="card-copy"><time class="post-date">'+date(p.created_at)+'</time><p>'+esc(p.body||"Публикация")+'</p><span class="card-tag">'+type+'</span></div></article>';}).join("");if(!cards.length&&filtered.length===0&&state.posts.length===0)$("#emptyState").hidden=false;}
function openViewer(items,index,caption){if(!items?.length||!items[0]?.url)return;state.viewer=items;state.viewerIndex=Math.min(index,items.length-1);$("#viewerCaption").textContent=caption;drawViewer();$("#viewer").showModal();}
function drawViewer(){const m=state.viewer[state.viewerIndex];$("#viewerContent").innerHTML=mediaMarkup(m);$("#viewerPrev").hidden=$("#viewerNext").hidden=state.viewer.length<2;$("#viewerCounter").textContent=(state.viewerIndex+1)+" / "+state.viewer.length;}
function move(d){if(!state.viewer.length)return;state.viewerIndex=(state.viewerIndex+d+state.viewer.length)%state.viewer.length;drawViewer();}
init().catch(e=>{console.error(e);$("#feedGrid").innerHTML='<p class="loading">Ошибка загрузки блога.</p>';});
