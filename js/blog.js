import { supabase } from "./supabase.js";

const grid = document.querySelector("#blogGrid");
const featured = document.querySelector("#blogFeatured");
const search = document.querySelector("#blogSearch");
const pagination = document.querySelector("#blogPagination");
const article = document.querySelector("#blogArticle");
const postCount = document.querySelector("#postCount");
const PAGE_SIZE = 9;
let posts = [];
let page = 1;
let query = "";

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
}
function dateLabel(value) {
  if (!value) return "";
  return new Intl.DateTimeFormat("ru-RU",{day:"numeric",month:"long",year:"numeric"}).format(new Date(value));
}
function excerpt(text = "", max = 170) {
  const clean = String(text).replace(/\s+/g," ").trim();
  return clean.length > max ? clean.slice(0,max).trimEnd() + "…" : clean;
}
function showState(title, message = "") {
  grid.innerHTML = '<div class="blog-state"><p>' + escapeHTML(title) + '</p><small>' + escapeHTML(message) + '</small></div>';
}
function postUrl(post) {
  return "/blog.html?id=" + encodeURIComponent(post.id);
}
function openPost(post) {
  history.pushState({}, "", postUrl(post));
  renderArticle(post);
}
function renderArticle(post) {
  featured.hidden = true;
  grid.hidden = true;
  pagination.hidden = true;
  article.hidden = false;
  const images = Array.isArray(post.media_urls) ? post.media_urls : [];
  const cover = post.cover_url || images[0] || "";
  const gallery = images.filter(url => url && url !== cover).map(url => '<img loading="lazy" src="' + escapeHTML(url) + '" alt="">').join("");
  article.innerHTML =
    (cover ? '<img class="blog-article-cover" src="' + escapeHTML(cover) + '" alt="">' : "") +
    '<div class="blog-article-body"><a class="blog-back" href="/blog.html">← ВСЕ ПУБЛИКАЦИИ</a>' +
    '<div class="blog-kicker">TTFBB JOURNAL · TELEGRAM</div><h1>' + escapeHTML(post.title || "Без заголовка") + '</h1>' +
    '<div class="blog-date">' + escapeHTML(dateLabel(post.published_at)) + '</div>' +
    '<div class="blog-article-text">' + escapeHTML(post.body || "") + '</div>' +
    (gallery ? '<div class="blog-article-gallery">' + gallery + '</div>' : "") +
    '</div>';
  article.querySelector(".blog-back").addEventListener("click", event => {
    event.preventDefault();
    history.pushState({}, "", "/blog.html");
    renderList();
  });
  window.scrollTo({top:0,behavior:"smooth"});
}
function renderList() {
  article.hidden = true;
  featured.hidden = false;
  grid.hidden = false;
  pagination.hidden = false;
  const filtered = posts.filter(post => {
    const hay = ((post.title || "") + " " + (post.body || "") + " " + (post.excerpt || "")).toLocaleLowerCase("ru");
    return hay.includes(query);
  });
  postCount.textContent = String(posts.length);
  const first = filtered[0];
  if (first && !query && page === 1) {
    const image = first.cover_url || (Array.isArray(first.media_urls) ? first.media_urls[0] : "") || "";
    featured.innerHTML = '<div class="blog-featured-image" style="' + (image ? 'background-image:url(&quot;' + escapeHTML(image) + '&quot;)' : '') + '"></div>' +
      '<div class="blog-featured-copy"><span class="blog-kicker">СВЕЖАЯ ПУБЛИКАЦИЯ</span><h2>' + escapeHTML(first.title || "Без заголовка") + '</h2><p>' + escapeHTML(excerpt(first.excerpt || first.body || "")) + '</p><span class="blog-date">' + escapeHTML(dateLabel(first.published_at)) + ' · ОТКРЫТЬ ЗАПИСЬ ↗</span></div>';
    featured.onclick = () => openPost(first);
  } else {
    featured.hidden = true;
    featured.innerHTML = "";
  }
  const visible = filtered.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE);
  if (!visible.length) {
    showState(posts.length ? "Ничего не найдено" : "Пока нет публикаций", posts.length ? "Попробуй изменить поисковый запрос." : "Отправь сообщение своему Telegram-боту — оно появится здесь после настройки интеграции.");
  } else {
    grid.innerHTML = visible.map(post => {
      const image = post.cover_url || (Array.isArray(post.media_urls) ? post.media_urls[0] : "") || "";
      return '<article class="blog-card" data-id="' + escapeHTML(post.id) + '">' +
        '<div class="blog-card-image ' + (image ? '' : 'no-image') + '" ' + (image ? 'style="background-image:url(&quot;' + escapeHTML(image) + '&quot;)"' : '') + '></div>' +
        '<div class="blog-card-copy"><span class="blog-card-date">' + escapeHTML(dateLabel(post.published_at)) + '</span>' +
        '<h3>' + escapeHTML(post.title || "Без заголовка") + '</h3><p>' + escapeHTML(excerpt(post.excerpt || post.body || "")) + '</p><span class="blog-read">ЧИТАТЬ ЗАПИСЬ ↗</span></div></article>';
    }).join("");
    grid.querySelectorAll(".blog-card").forEach(card => card.addEventListener("click", () => {
      const post = posts.find(item => item.id === card.dataset.id);
      if (post) openPost(post);
    }));
  }
  const pages = Math.ceil(filtered.length/PAGE_SIZE);
  pagination.innerHTML = pages > 1 ? Array.from({length:pages},(_,i)=>'<button class="' + (page===i+1?'active':'') + '" data-page="' + (i+1) + '">' + (i+1) + '</button>').join("") : "";
  pagination.querySelectorAll("button").forEach(button => button.addEventListener("click",()=>{page=Number(button.dataset.page);renderList();window.scrollTo({top:document.querySelector(".blog-toolbar").offsetTop-90,behavior:"smooth"});}));
}
async function loadPosts() {
  if (!supabase) {
    showState("База данных не подключена","Проверь настройки Supabase в js/config.js.");
    return;
  }
  const {data,error} = await supabase.from("ttfbb_blog_posts")
    .select("id,title,body,excerpt,cover_url,media_urls,published_at")
    .eq("is_published",true).order("published_at",{ascending:false});
  if (error) {
    console.error("TTFBB blog:",error);
    showState("Не удалось загрузить блог","Проверь, что SQL-миграция блога выполнена в Supabase.");
    return;
  }
  posts = data || [];
  const id = new URLSearchParams(location.search).get("id");
  if (id) {
    const selected = posts.find(post => post.id === id);
    if (selected) renderArticle(selected);
    else renderList();
  } else renderList();
}
search.addEventListener("input",()=>{query=search.value.trim().toLocaleLowerCase("ru");page=1;renderList();});
window.addEventListener("popstate",()=>{const id=new URLSearchParams(location.search).get("id");const post=posts.find(item=>item.id===id);if(post)renderArticle(post);else renderList();});
const burger=document.querySelector(".burger");
burger?.addEventListener("click",()=>document.querySelector(".nav-menu")?.classList.toggle("active"));
loadPosts();