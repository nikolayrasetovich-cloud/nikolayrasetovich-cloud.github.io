import { requireSupabase } from "./supabase.js";
import { escapeHTML, formatDate } from "./utils.js";

function videoCard(row) {
  const video = row.videos?.[0] || row.videos || {};
  const youtubeId = video.youtube_id;

  const thumbnail = row.cover_path
    ? requireSupabase().storage.from("ttfbb-media").getPublicUrl(row.cover_path).data.publicUrl
    : `https://img.youtube.com/vi/${encodeURIComponent(youtubeId || "")}/sddefault.jpg`;

  const url = video.video_url || `https://www.youtube.com/watch?v=${encodeURIComponent(youtubeId || "")}`;

  return `
    <article class="video-card">
      <div class="video-wrapper">
        <img class="video-thumbnail" src="${escapeHTML(thumbnail)}" alt="${escapeHTML(row.title)}" loading="lazy">
        <div class="video-overlay">
          <a class="video-play-btn" href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer" aria-label="Смотреть ${escapeHTML(row.title)}">
            <i class="fas fa-play"></i>
          </a>
        </div>
        <div class="video-date-badge"><i class="fas fa-calendar-alt"></i> ${escapeHTML(formatDate(row.published_at))}</div>
      </div>
      <div class="video-card-content">
        <h3>${escapeHTML(row.title)}</h3>
        <p>${escapeHTML(row.description || "")}</p>
        <a href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer" class="watch-btn">
          <i class="fab fa-youtube"></i> Смотреть на YouTube
        </a>
      </div>
    </article>`;
}

export async function getVideos({ limit = 3 } = {}) {
  const client = requireSupabase();

  const { data, error } = await client
    .from("content_items")
    .select("id,title,slug,description,cover_path,published_at,videos(youtube_id,video_url,duration_seconds)")
    .eq("type", "video")
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .limit(limit);

  if (error) throw error;

  return data || [];
}

export async function renderVideos(target = "#videoGrid", options = {}) {
  const container = document.querySelector(target);

  if (!container) return;

  try {
    const rows = await getVideos(options);

    container.innerHTML = rows.length
      ? rows.map(videoCard).join("")
      : `<p class="db-empty">Пока нет опубликованных видео.</p>`;

  } catch (error) {
    console.error("TTFBB videos:", error);

    container.innerHTML = `
      <p class="db-error">
        Не удалось загрузить видео из базы. Проверь настройки Supabase.
      </p>`;
  }
}

// Получение URL отдельной страницы новости.
function getNewsPageUrl(row) {
  const article = row.news_articles?.[0] || row.news_articles || {};
  const pageUrl = article.page_url?.trim();

  if (pageUrl && (pageUrl.startsWith("/") || /^https?:\/\//i.test(pageUrl))) {
    return pageUrl;
  }

  return `/newswire.html?slug=${encodeURIComponent(row.slug)}`;
}

export async function getNews({ limit = 5 } = {}) {
  const client = requireSupabase();

  const { data, error } = await client
    .from("content_items")
    .select("id,title,slug,description,cover_path,category,published_at,news_articles(excerpt,page_url)")
    .eq("type", "news")
    .eq("status", "published")
    .lte("published_at", new Date().toISOString())
    .order("published_at", { ascending: false })
    .limit(limit);

  if (error) throw error;

  return data || [];
}

export async function renderNewsSpotlight() {
  const main = document.querySelector("#newsMain");
  const sidebar = document.querySelector("#newsSidebar");

  if (!main || !sidebar) return;

  try {
    const rows = await getNews({ limit: 5 });

    if (!rows.length) {
      main.hidden = true;
      sidebar.innerHTML = `<p class="db-empty">Новости скоро появятся.</p>`;
      return;
    }

    const [featured, ...rest] = rows;

    const cover = featured.cover_path
      ? (featured.cover_path.startsWith("/") || /^https?:\/\//i.test(featured.cover_path)
          ? featured.cover_path
          : requireSupabase().storage.from("ttfbb-media").getPublicUrl(featured.cover_path).data.publicUrl)
      : "/images/TTFBB-MUSIC.png";

    main.href = getNewsPageUrl(featured);

    main.querySelector(".news-main-img").style.backgroundImage =
      `url("${cover.replace(/["\\]/g, "")}")`;

    main.querySelector(".news-category").textContent =
      featured.category || "TTFBB COMPANY";

    main.querySelector("h2").textContent = featured.title;

    main.querySelector(".news-date").textContent =
      formatDate(featured.published_at);

    sidebar.innerHTML = rest.map((item) => {
      const image = item.cover_path
        ? (item.cover_path.startsWith("/") || /^https?:\/\//i.test(item.cover_path)
            ? item.cover_path
            : requireSupabase().storage.from("ttfbb-media").getPublicUrl(item.cover_path).data.publicUrl)
        : "/images/TTFBB-MUSIC.png";

      return `
        <a href="${escapeHTML(getNewsPageUrl(item))}" class="news-mini-item">
          <div class="news-mini-img" style="background-image:url('${escapeHTML(image)}')"></div>
          <div class="news-mini-info">
            <span class="news-category">${escapeHTML(item.category || "TTFBB COMPANY")}</span>
            <h3>${escapeHTML(item.title)}</h3>
            <span class="news-date">${escapeHTML(formatDate(item.published_at))}</span>
          </div>
        </a>`;
    }).join("");

  } catch (error) {
    console.error("TTFBB news:", error);

    sidebar.innerHTML = `
      <p class="db-error">Не удалось загрузить новости.</p>`;
  }
}

// Показываем последнее опубликованное видео крупным встроенным плеером.
export async function renderFeaturedVideo() {
  const player = document.querySelector("#featuredVideoPlayer");
  const caption = document.querySelector("#featuredVideoCaption");
  if (!player) return;

  try {
    const [latest] = await getVideos({ limit: 1 });
    if (!latest) {
      player.innerHTML = '<div class="featured-video-placeholder"><i class="fas fa-video-slash" aria-hidden="true"></i><span>Пока нет опубликованных видео.</span></div>';
      return;
    }

    const video = latest.videos?.[0] || latest.videos || {};
    const youtubeId = String(video.youtube_id || "").trim();
    if (!/^[a-zA-Z0-9_-]{11}$/.test(youtubeId)) {
      player.innerHTML = '<div class="featured-video-placeholder"><i class="fas fa-circle-exclamation" aria-hidden="true"></i><span>У последнего видео не указан корректный YouTube ID.</span></div>';
      return;
    }

    const iframe = document.createElement("iframe");
    iframe.className = "featured-video-iframe";
    iframe.title = latest.title || "Последнее видео TTFBB";
    iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtubeId)}?autoplay=1&mute=1&playsinline=1&rel=0`;
    iframe.allow = "autoplay; encrypted-media; picture-in-picture; web-share";
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = "strict-origin-when-cross-origin";
    player.replaceChildren(iframe);

    if (caption) {
      caption.innerHTML = "";
      const title = document.createElement("h3");
      title.textContent = latest.title || "Последнее видео";
      caption.append(title);
      if (latest.description) {
        const description = document.createElement("p");
        description.textContent = latest.description;
        caption.append(description);
      }
    }
  } catch (error) {
    console.error("TTFBB featured video:", error);
    player.innerHTML = '<div class="featured-video-placeholder"><i class="fas fa-triangle-exclamation" aria-hidden="true"></i><span>Не удалось загрузить последнее видео.</span></div>';
  }
}
