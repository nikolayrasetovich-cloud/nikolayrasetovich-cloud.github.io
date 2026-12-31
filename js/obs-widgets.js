(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const params = new URLSearchParams(location.search);
  const overlayRoot = $("#overlay-root");
  const studio = $("#studio");
  const pad = value => String(value).padStart(2, "0");
  const safeText = value => String(value ?? "").trim();

  function buildWidgetUrl(type, values) {
    const url = new URL("obs-widgets.html", location.href);
    url.search = "";
    url.searchParams.set("widget", type);
    Object.entries(values).forEach(([key, value]) => {
      if (value !== "" && value !== null && value !== undefined) url.searchParams.set(key, String(value));
    });
    return url.href;
  }

  function currentPanel() {
    return $(".widget-tab.active")?.dataset.panel || "timer";
  }

  function readConfig(type) {
    const form = $("#config-form");
    const data = new FormData(form);
    const get = name => safeText(data.get(name));
    if (type === "timer") {
      const years = Math.max(0, Number(get("timerYears")) || 0);
      const weeks = Math.max(0, Number(get("timerWeeks")) || 0);
      const days = Math.max(0, Number(get("timerDays")) || 0);
      const hours = Math.max(0, Math.min(23, Number(get("timerHours")) || 0));
      const minutes = Math.max(0, Math.min(59, Number(get("timerMinutes")) || 0));
      const seconds = Math.max(0, Math.min(59, Number(get("timerSeconds")) || 0));
      const total = years * 365 * 86400 + weeks * 7 * 86400 + days * 86400 + hours * 3600 + minutes * 60 + seconds;
      return { end: Date.now() + total * 1000 };
    }
    if (type === "uptime") {
      const raw = get("uptimeStart");
      const parsed = raw ? new Date(raw).getTime() : Date.now();
      return { label: get("uptimeLabel"), start: Number.isFinite(parsed) ? parsed : Date.now() };
    }
    if (type === "newyear") return { label: get("newyearLabel") };
    if (type === "goal") return {
      label: get("goalLabel"), current: Math.max(0, Number(get("goalCurrent") || 0)),
      target: Math.max(1, Number(get("goalTarget") || 1)), currency: get("goalCurrency") || "€"
    };
    if (type === "promo") return { code: get("promoCode"), description: get("promoText"), tag: get("promoTag") };
    return { title: get("bannerTitle"), text: get("bannerText"), url: get("bannerUrl"), mediaType: get("bannerMediaType"), media: get("bannerMedia") };
  }

  function makeUrl() {
    const type = currentPanel();
    const config = readConfig(type);
    const keys = {
      timer: { end: config.end },
      uptime: { label: config.label, start: config.start },
      newyear: { label: config.label },
      goal: { label: config.label, current: config.current, target: config.target, currency: config.currency },
      promo: { code: config.code, description: config.description, tag: config.tag },
      banner: { title: config.title, text: config.text, url: config.url, mediaType: config.mediaType, media: config.media }
    };
    return buildWidgetUrl(type, keys[type]);
  }

  function showResult(url) {
    $("#result").hidden = false;
    $("#widget-url").value = url;
  }

  document.querySelectorAll(".widget-tab").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".widget-tab").forEach(item => item.classList.toggle("active", item === button));
      document.querySelectorAll(".panel").forEach(panel => panel.classList.toggle("active", panel.dataset.config === button.dataset.panel));
      const titles = {timer:"Таймер",uptime:"Время стрима",newyear:"До Нового года",goal:"Цель сбора",promo:"Промокод",banner:"Рекламный баннер"};
      $("#editor-title").textContent = titles[button.dataset.panel];
      $("#result").hidden = true;
    });
  });

  $("#config-form").addEventListener("submit", event => {
    event.preventDefault();
    showResult(makeUrl());
  });
  $("#preview-btn").addEventListener("click", () => window.open(makeUrl(), "_blank", "noopener"));
  $("#copy-btn").addEventListener("click", async () => {
    const input = $("#widget-url");
    try {
      await navigator.clipboard.writeText(input.value);
      $("#copy-btn").textContent = "СКОПИРОВАНО ✓";
    } catch {
      input.select();
      document.execCommand("copy");
      $("#copy-btn").textContent = "СКОПИРОВАНО ✓";
    }
    setTimeout(() => { $("#copy-btn").textContent = "КОПИРОВАТЬ"; }, 1800);
  });

  function nextNewYear() {
    const now = new Date();
    return new Date(now.getFullYear() + 1, 0, 1, 0, 0, 0, 0).getTime();
  }

  function formatDuration(totalSeconds, withDays = false) {
    const value = Math.max(0, Math.floor(totalSeconds));
    const daysTotal = Math.floor(value / 86400);
    const hours = Math.floor((value % 86400) / 3600);
    const minutes = Math.floor((value % 3600) / 60);
    const seconds = value % 60;
    if (withDays) {
      const totalHours = Math.floor(value / 3600);
      return pad(totalHours) + ":" + pad(minutes) + ":" + pad(seconds);
    }
    const years = Math.floor(daysTotal / 365);
    const afterYears = daysTotal % 365;
    const weeks = Math.floor(afterYears / 7);
    const days = afterYears % 7;
    const units = [];
    if (years > 0) units.push(years + "г");
    if (weeks > 0) units.push(weeks + "н");
    if (days > 0) units.push(days + "д");
    units.push(pad(hours) + ":" + pad(minutes) + ":" + pad(seconds));
    return units.join(" ");
  }

  function mountOverlay() {
    const type = params.get("widget");
    if (!type) return;
    studio.hidden = true;
    overlayRoot.hidden = false;
    document.body.classList.add("overlay-mode");
    document.documentElement.classList.add("overlay-html");
    const p = key => safeText(params.get(key));
    let markup = "";
    if (type === "timer") {
      overlayRoot.innerHTML = '<div class="overlay"><div class="digits pure" id="overlay-value">00:00</div></div>';
      const end = Number(params.get("end")) || Date.now();
      const update = () => {
        const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
        $("#overlay-value").textContent = formatDuration(left);
      };
      update(); setInterval(update, 250); return;
    }
    if (type === "uptime") {
      markup = '<div class="overlay"><div class="overlay-label"></div><div class="digits" id="overlay-value">00:00:00</div></div>';
      overlayRoot.innerHTML = markup;
      $(".overlay-label").textContent = p("label") || "В ЭФИРЕ";
      const start = Number(params.get("start")) || Date.now();
      const update = () => $("#overlay-value").textContent = formatDuration((Date.now() - start) / 1000, true);
      update(); setInterval(update, 500); return;
    }
    if (type === "newyear") {
      overlayRoot.innerHTML = '<div class="overlay newyear"><div class="overlay-label"></div><div class="digits" id="overlay-value">00д 00:00:00</div></div>';
      $(".overlay-label").textContent = p("label") || "ДО НОВОГО ГОДА";
      const update = () => {
        let target = nextNewYear();
        if (target <= Date.now()) target = new Date(new Date().getFullYear() + 1, 0, 1).getTime();
        const seconds = Math.max(0, Math.ceil((target - Date.now()) / 1000));
        const days = Math.floor(seconds / 86400);
        const rest = seconds % 86400;
        $("#overlay-value").textContent = days + "д " + pad(Math.floor(rest / 3600)) + ":" + pad(Math.floor((rest % 3600) / 60)) + ":" + pad(rest % 60);
      };
      update(); setInterval(update, 500); return;
    }
    if (type === "goal") {
      const current = Math.max(0, Number(params.get("current")) || 0);
      const target = Math.max(1, Number(params.get("target")) || 1);
      const percent = Math.min(100, Math.round(current / target * 100));
      const currency = p("currency") || "€";
      overlayRoot.innerHTML = '<div class="overlay"><div class="goal-card"><div class="goal-top"><span id="goal-label"></span><span id="goal-percent"></span></div><div class="goal-amount" id="goal-amount"></div><div class="goal-track"><div class="goal-fill" id="goal-fill"></div></div></div></div>';
      $("#goal-label").textContent = p("label") || "ЦЕЛЬ СБОРА";
      $("#goal-percent").textContent = percent + "%";
      $("#goal-amount").textContent = current.toLocaleString("ru-RU") + " / " + target.toLocaleString("ru-RU") + " " + currency;
      $("#goal-fill").style.width = percent + "%"; return;
    }
    if (type === "promo") {
      overlayRoot.innerHTML = '<div class="overlay"><div class="promo-card"><div class="promo-top"><span>ПРОМОКОД</span><span class="promo-tag" id="promo-tag"></span></div><div class="promo-code" id="promo-code"></div><div class="promo-description" id="promo-description"></div></div></div>';
      $("#promo-tag").textContent = p("tag") || "АКТИВЕН";
      $("#promo-code").textContent = p("code") || "PROMO";
      $("#promo-description").textContent = p("description"); return;
    }
    if (type === "banner") {
      overlayRoot.innerHTML = '<div class="overlay"><div class="banner-card"><div class="banner-symbol">✦</div><div class="banner-copy"><div class="banner-top"><h3 id="banner-title"></h3></div><p id="banner-text"></p></div></div></div>';
      $("#banner-title").textContent = p("title") || "ПАРТНЁР ЭФИРА";
      $("#banner-text").textContent = p("text");
      const card = $(".banner-card");
      const mediaUrl = p("media");
      const mediaType = p("mediaType");
      if (mediaUrl && ["image", "gif", "video"].includes(mediaType)) {
        try {
          const mediaAddress = new URL(mediaUrl);
          if (mediaAddress.protocol === "https:" || mediaAddress.protocol === "http:") {
            let mediaElement;
            if (mediaType === "video") {
              mediaElement = document.createElement("video");
              mediaElement.src = mediaAddress.href;
              mediaElement.autoplay = true;
              mediaElement.muted = true;
              mediaElement.loop = true;
              mediaElement.playsInline = true;
              mediaElement.setAttribute("aria-label", "Рекламное видео");
              mediaElement.addEventListener("canplay", () => mediaElement.play().catch(() => {}));
            } else {
              mediaElement = document.createElement("img");
              mediaElement.src = mediaAddress.href;
              mediaElement.alt = "Рекламное изображение";
            }
            mediaElement.className = "banner-media";
            card.insertBefore(mediaElement, card.firstChild);
          }
        } catch {}
      }
      const link = p("url");
      if (link) {
        try {
          const parsed = new URL(link);
          if (parsed.protocol === "https:" || parsed.protocol === "http:") {
            const anchor = document.createElement("a");
            anchor.href = parsed.href; anchor.target = "_blank"; anchor.rel = "noopener noreferrer";
            while (card.firstChild) anchor.appendChild(card.firstChild);
            card.appendChild(anchor);
          }
        } catch {}
      }
      return;
    }
    overlayRoot.innerHTML = '<div class="error-message">Неизвестный виджет. Вернись в студию и создай новую ссылку.</div>';
  }

  if (params.has("widget")) mountOverlay();
})();