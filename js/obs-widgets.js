(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const params = new URLSearchParams(location.search);
  const overlayRoot = $("#overlay-root");
  const studio = $("#studio");
  const pad = value => String(value).padStart(2, "0");
  const safeText = value => String(value ?? "").trim();
  const storageKeys = {
    url: "ttfbb_obs_storage_url",
    key: "ttfbb_obs_storage_key",
    bucket: "ttfbb_obs_storage_bucket"
  };

  function readStorageSettings() {
    const url = localStorage.getItem(storageKeys.url) || "";
    return {
      url: url.endsWith("/") ? url.slice(0, -1) : url,
      key: localStorage.getItem(storageKeys.key) || "",
      bucket: localStorage.getItem(storageKeys.bucket) || "stream-assets-obs"
    };
  }

  function showStorageStatus(message, ready = false) {
    const status = $("#storage-status");
    if (!status) return;
    status.textContent = message;
    status.classList.toggle("ready", ready);
  }

  function loadStorageSettings() {
    const settings = readStorageSettings();
    $("#storage-project").value = settings.url;
    $("#storage-key").value = settings.key;
    $("#storage-bucket").value = settings.bucket;
    showStorageStatus(settings.url && settings.key ? "ПОДКЛЮЧЕНО" : "НЕ ПОДКЛЮЧЕНО", !!(settings.url && settings.key));
  }

  async function uploadToStorage(file, folder) {
    const settings = readStorageSettings();
    if (!settings.url || !settings.key || !settings.bucket) {
      throw new Error("Сначала заполни URL проекта, anon key и bucket в блоке «Хранилище файлов».");
    }
    const cleanName = file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "upload";
    const objectPath = folder + "/" + Date.now() + "-" + cleanName;
    const encodedPath = objectPath.split("/").map(encodeURIComponent).join("/");
    const endpoint = settings.url + "/storage/v1/object/" + encodeURIComponent(settings.bucket) + "/" + encodedPath;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        apikey: settings.key,
        Authorization: "Bearer " + settings.key,
        "Content-Type": file.type || "application/octet-stream",
        "x-upsert": "false"
      },
      body: file
    });
    if (!response.ok) {
      let detail = "";
      try { detail = (await response.json()).message || ""; } catch {}
      throw new Error(detail || "Supabase Storage отклонил загрузку (HTTP " + response.status + "). Проверь bucket и Storage policy.");
    }
    return settings.url + "/storage/v1/object/public/" + encodeURIComponent(settings.bucket) + "/" + encodedPath;
  }

  function setUploadStatus(input, message, error = false) {
    let status = input.parentElement.querySelector(".upload-status");
    if (!status) {
      status = document.createElement("span");
      status.className = "upload-status";
      input.parentElement.appendChild(status);
    }
    status.textContent = message;
    status.classList.toggle("error", error);
  }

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
    const data = new FormData($("#config-form"));
    const get = name => safeText(data.get(name));
    if (type === "timer") {
      const hours = Math.max(0, Number(get("timerHours")) || 0);
      const minutes = Math.max(0, Math.min(59, Number(get("timerMinutes")) || 0));
      const seconds = Math.max(0, Math.min(59, Number(get("timerSeconds")) || 0));
      return { end: Date.now() + (hours * 3600 + minutes * 60 + seconds) * 1000 };
    }
    if (type === "uptime") {
      const raw = get("uptimeStart");
      const parsed = raw ? new Date(raw).getTime() : Date.now();
      return { label: get("uptimeLabel"), start: Number.isFinite(parsed) ? parsed : Date.now() };
    }
    if (type === "newyear") return { label: get("newyearLabel") };
    if (type === "goal") return {
      label: get("goalLabel"),
      current: Math.max(0, Number(get("goalCurrent") || 0)),
      target: Math.max(1, Number(get("goalTarget") || 1)),
      currency: get("goalCurrency") || "€"
    };
    if (type === "promo") return {
      code: get("promoCode"),
      description: get("promoText"),
      tag: get("promoTag")
    };
    if (type === "schedule") return {
      title:get("scheduleTitle"),items:get("scheduleItems"),lead:Math.max(1,Math.min(180,Number(get("scheduleLead"))||20)),
      noticeDuration:Math.max(3,Math.min(120,Number(get("scheduleNoticeDuration"))||12)),showCurrent:data.get("scheduleShowCurrent")==="on"
    };
    if (type === "chat") return {
      title:get("chatTitle"),limit:Math.max(2,Math.min(40,Number(get("chatLimit"))||12)),
      fontSize:Math.max(10,Math.min(30,Number(get("chatFontSize"))||15)),
      width:Math.max(220,Math.min(900,Number(get("chatWidth"))||420)),
      delay:Math.max(700,Math.min(30000,Number(get("chatDelay"))||3500)),
      bots:get("chatBots"),demoMode:data.get("chatDemoMode")==="on",
      theme:get("chatTheme"),background:get("chatBackground"),textColor:get("chatTextColor"),
      nameColor:get("chatNameColor"),panelColor:get("chatPanelColor"),opacity:get("chatOpacity"),
      radius:get("chatRadius"),gap:get("chatGap"),border:get("chatBorder"),
      showHeader:data.get("chatShowHeader")==="on",showAvatars:data.get("chatShowAvatars")==="on",
      showTime:data.get("chatShowTime")==="on",showBadges:data.get("chatShowBadges")==="on",
      animate:data.get("chatAnimate")==="on",autoScroll:data.get("chatAutoScroll")==="on",
      showPlatform:data.get("chatShowPlatform")==="on",hideCommands:data.get("chatHideCommands")==="on",
      avatarStyle:get("chatAvatarStyle"),messageStyle:get("chatMessageStyle"),
      alignment:get("chatAlignment"),avatarSize:Math.max(18,Math.min(64,Number(get("chatAvatarSize"))||32))
    };
    return {
      title: get("bannerTitle"),
      text: get("bannerText"),
      url: get("bannerUrl"),
      mediaType: get("bannerMediaType"),
      media: get("bannerMedia")
    };
  }

  function makeUrl() {
    const type = currentPanel();
    const config = readConfig(type);
    const formData = new FormData($("#config-form"));
    const fontChoice = safeText(formData.get("fontFamily")) || "Roboto Condensed";
    const fontName = fontChoice === "custom"
      ? (safeText(formData.get("customFontName")) || "TTFBB Custom")
      : fontChoice;
    const fontUrl = safeText(formData.get("fontUrl"));
    const keys = {
      timer: { end: config.end },
      uptime: { label: config.label, start: config.start },
      newyear: { label: config.label },
      goal: { label: config.label, current: config.current, target: config.target, currency: config.currency },
      promo: { code: config.code, description: config.description, tag: config.tag },
      banner: { title: config.title, text: config.text, url: config.url, mediaType: config.mediaType, media: config.media },
      schedule: { schedule: JSON.stringify(config) },
      chat: { chat: JSON.stringify(config), room: getChatRoom(), sbUrl: readStorageSettings().url, sbKey: readStorageSettings().key }
    };
    keys[type].fontFamily = fontName;
    if (fontUrl) keys[type].fontUrl = fontUrl;
    return buildWidgetUrl(type, keys[type]);
  }

  function getChatRoom() {
    let room=localStorage.getItem("ttfbb_chat_room");
    if(!room){room=crypto.randomUUID();localStorage.setItem("ttfbb_chat_room",room)}
    return room;
  }

  function showResult(url) {
    $("#result").hidden = false;
    $("#widget-url").value = url;
  }

  document.querySelectorAll(".widget-tab").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".widget-tab").forEach(item => item.classList.toggle("active", item === button));
      document.querySelectorAll(".panel").forEach(panel => panel.classList.toggle("active", panel.dataset.config === button.dataset.panel));
      const titles = {
        timer: "Таймер",
        uptime: "Время стрима",
        newyear: "До Нового года",
        goal: "Цель сбора",
        promo: "Промокод",
        banner: "Рекламный баннер",
        chat: "Чат трансляции",
        schedule: "Программа эфира"
      };
      $("#editor-title").textContent = titles[button.dataset.panel];
      $("#result").hidden = true;
    });
  });

  async function refreshCustomFontSample() {
    const name = safeText($('input[name="customFontName"]')?.value) || "TTFBB Custom";
    const url = safeText($('input[name="fontUrl"]')?.value);
    const sample = $(".custom-font-preview");
    if (!sample) return;
    sample.textContent = name;
    if (url) {
      try { const face = new FontFace(name, "url(" + JSON.stringify(new URL(url).href) + ")"); await face.load(); document.fonts.add(face); sample.style.fontFamily = JSON.stringify(name); }
      catch { sample.style.fontFamily = "inherit"; }
    }
  }
  $('input[name="customFontName"]')?.addEventListener("input", refreshCustomFontSample);
  $('input[name="fontUrl"]')?.addEventListener("change", refreshCustomFontSample);
  refreshCustomFontSample();
  document.querySelectorAll(".font-sample").forEach(button => button.addEventListener("click", () => {
    const select = $('select[name="fontFamily"]'); select.value = button.dataset.font;
    document.querySelectorAll(".font-sample").forEach(item => item.classList.toggle("selected", item === button));
  }));
  $('select[name="fontFamily"]').addEventListener("change", event => {
    document.querySelectorAll(".font-sample").forEach(item => item.classList.toggle("selected", item.dataset.font === event.target.value));
  });
  $("#chat-test-btn")?.addEventListener("click", () => window.open(makeUrl(), "_blank", "noopener"));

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

  $("#save-storage").addEventListener("click", () => {
    const url = safeText($("#storage-project").value);
    const normalizedUrl = url.endsWith("/") ? url.slice(0, -1) : url;
    const key = safeText($("#storage-key").value);
    const bucket = safeText($("#storage-bucket").value);
    try {
      const parsed = new URL(normalizedUrl);
      if ((parsed.protocol !== "https:" && parsed.protocol !== "http:") || !key || !bucket) {
        throw new Error("Проверь URL, anon key и название bucket.");
      }
      localStorage.setItem(storageKeys.url, normalizedUrl);
      localStorage.setItem(storageKeys.key, key);
      localStorage.setItem(storageKeys.bucket, bucket);
      showStorageStatus("НАСТРОЙКИ СОХРАНЕНЫ", true);
    } catch (error) {
      showStorageStatus(error.message || "ОШИБКА НАСТРОЙКИ", false);
    }
  });

  $("#banner-media-file").addEventListener("change", async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    const input = event.target;
    setUploadStatus(input, "Загрузка файла…");
    try {
      const url = await uploadToStorage(file, "banners");
      const mediaType = file.type === "image/gif" || file.name.toLowerCase().endsWith(".gif")
        ? "gif"
        : (file.type.startsWith("video/") ? "video" : "image");
      $('input[name="bannerMedia"]').value = url;
      $('select[name="bannerMediaType"]').value = mediaType;
      setUploadStatus(input, "Загружено ✓ Ссылка добавлена в поле медиа.");
    } catch (error) {
      setUploadStatus(input, error.message, true);
    }
  });

  $("#font-file").addEventListener("change", async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    const input = event.target;
    setUploadStatus(input, "Загрузка шрифта…");
    try {
      const url = await uploadToStorage(file, "fonts");
      const name = file.name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9 _-]/g, "").trim() || "TTFBB Custom";
      $('select[name="fontFamily"]').value = "custom";
      $('input[name="customFontName"]').value = name;
      $('input[name="fontUrl"]').value = url;
      refreshCustomFontSample();
      setUploadStatus(input, "Шрифт загружен ✓ Будет добавлен в ссылку виджета.");
    } catch (error) {
      setUploadStatus(input, error.message, true);
    }
  });

  function nextNewYear() {
    const now = new Date();
    return new Date(now.getFullYear() + 1, 0, 1, 0, 0, 0, 0).getTime();
  }

  function formatDuration(totalSeconds) {
    const value = Math.max(0, Math.floor(totalSeconds));
    const totalHours = Math.floor(value / 3600);
    const minutes = Math.floor((value % 3600) / 60);
    const seconds = value % 60;
    return pad(totalHours) + ":" + pad(minutes) + ":" + pad(seconds);
  }

  function mountOverlay() {
    const type = params.get("widget");
    if (!type) return;
    studio.hidden = true;
    overlayRoot.hidden = false;
    document.body.classList.add("overlay-mode");
    document.documentElement.classList.add("overlay-html");
    const p = key => safeText(params.get(key));

    async function applyOverlayFont() {
      const family = p("fontFamily") || "Roboto Condensed";
      overlayRoot.style.fontFamily = JSON.stringify(family) + ", Arial, sans-serif";
      const fontUrl = p("fontUrl");
      if (!fontUrl) return;
      try {
        const url = new URL(fontUrl);
        if (url.protocol !== "https:" && url.protocol !== "http:") return;
        const face = new FontFace(family, "url(" + JSON.stringify(url.href) + ")");
        await face.load();
        document.fonts.add(face);
      } catch (error) {
        console.warn("Не удалось загрузить шрифт виджета:", error);
      }
    }
    applyOverlayFont();

    let markup = "";
    if (type === "timer") {
      overlayRoot.innerHTML = '<div class="overlay"><div class="digits pure" id="overlay-value">00:00:00</div></div>';
      const end = Number(params.get("end")) || Date.now();
      const update = () => {
        const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
        $("#overlay-value").textContent = formatDuration(left);
      };
      update();
      setInterval(update, 250);
      return;
    }
    if (type === "uptime") {
      markup = '<div class="overlay"><div class="overlay-label"></div><div class="digits" id="overlay-value">00:00:00</div></div>';
      overlayRoot.innerHTML = markup;
      $(".overlay-label").textContent = p("label") || "В ЭФИРЕ";
      const start = Number(params.get("start")) || Date.now();
      const update = () => $("#overlay-value").textContent = formatDuration((Date.now() - start) / 1000);
      update();
      setInterval(update, 500);
      return;
    }
    if (type === "newyear") {
      overlayRoot.innerHTML = '<div class="overlay newyear"><div class="overlay-label"></div><div class="digits" id="overlay-value">00:00:00</div></div>';
      $(".overlay-label").textContent = p("label") || "ДО НОВОГО ГОДА";
      const update = () => {
        const target = nextNewYear();
        const seconds = Math.max(0, Math.ceil((target - Date.now()) / 1000));
        $("#overlay-value").textContent = formatDuration(seconds);
      };
      update();
      setInterval(update, 500);
      return;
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
      $("#goal-fill").style.width = percent + "%";
      return;
    }
    if (type === "promo") {
      overlayRoot.innerHTML = '<div class="overlay"><div class="promo-card"><div class="promo-top"><span>ПРОМОКОД</span><span class="promo-tag" id="promo-tag"></span></div><div class="promo-code" id="promo-code"></div><div class="promo-description" id="promo-description"></div></div></div>';
      $("#promo-tag").textContent = p("tag") || "АКТИВЕН";
      $("#promo-code").textContent = p("code") || "PROMO";
      $("#promo-description").textContent = p("description");
      return;
    }
    if (type === "schedule") {
      let cfg = {};
      try { cfg = JSON.parse(p("schedule") || "{}"); } catch {}
      const entries = String(cfg.items || "").split(/\r?\n/).map(line => {
        const parts = line.split("|");
        let date = "", time = "", name = "";
        if (parts.length >= 3) { date = safeText(parts.shift()); time = safeText(parts.shift()); name = safeText(parts.join("|")); }
        else { time = safeText(parts.shift()); name = safeText(parts.join("|")); }
        const match = time.match(/^(\d{1,2}):(\d{2})$/);
        if (!match || !name || (date && !/^\d{4}-\d{2}-\d{2}$/.test(date))) return null;
        const hour = Number(match[1]), minute = Number(match[2]);
        if (hour > 23 || minute > 59) return null;
        return { date, time: pad(hour) + ":" + pad(minute), name, minutes: hour * 60 + minute };
      }).filter(Boolean);
      if (!entries.length) { overlayRoot.innerHTML = '<div class="schedule-empty">Добавь расписание в настройках виджета.</div>'; return; }
      overlayRoot.innerHTML = '<section class="schedule-widget" aria-live="polite"><div class="schedule-slide"><div class="schedule-slide-kicker"></div><div class="schedule-slide-name"></div><div class="schedule-slide-time"></div></div></section>';
      const widget = $(".schedule-widget");
      const kicker = $(".schedule-slide-kicker"), nameNode = $(".schedule-slide-name"), timeNode = $(".schedule-slide-time");
      let activeKey = "", pending = null, cycleTimer = null, pair = [], pairIndex = 0, pairSignature = "";
      const renderSlide = (item, animate = true) => {
        const key = item.key;
        if (key === activeKey) return;
        activeKey = key;
        clearTimeout(pending);
        widget.classList.remove("schedule-widget-in");
        if (animate) widget.classList.add("schedule-widget-out");
        pending = setTimeout(() => {
          kicker.textContent = item.label;
          nameNode.textContent = item.name;
          timeNode.textContent = item.time || "";
          widget.classList.remove("schedule-widget-out");
          if (animate) widget.classList.add("schedule-widget-in");
        }, animate ? 280 : 0);
      };
      const update = () => {
        const now = new Date();
        const todayKey = now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());
        const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const nowMs = now.getTime(), occurrences = [];
        entries.forEach(item => {
          if (item.date) {
            const at = new Date(item.date + "T" + item.time + ":00").getTime();
            if (Number.isFinite(at)) occurrences.push({ ...item, at });
          } else {
            for (let offset = -1; offset <= 2; offset++) {
              const d = new Date(dayStart);
              d.setDate(d.getDate() + offset);
              d.setHours(Math.floor(item.minutes / 60), item.minutes % 60, 0, 0);
              occurrences.push({ ...item, at: d.getTime() });
            }
          }
        });
        occurrences.sort((a,b)=>a.at-b.at);
        const previous = occurrences.filter(item => item.at <= nowMs).pop();
        const next = occurrences.find(item => item.at > nowMs);
        const lead = Math.max(1, Math.min(180, Number(cfg.lead) || 20));
        const announceNext = next && (next.at - nowMs) / 60000 <= lead;
        const currentSlide = previous && cfg.showCurrent !== false ? {
          label:"СЕЙЧАС В ЭФИРЕ", name:previous.name, time:"",
          key:"current-" + previous.at + "-" + previous.name
        } : null;
        const nextSlide = next ? {
          label:announceNext ? "СЛЕДУЮЩЕЕ В ЭФИРЕ" : "ДАЛЕЕ ПО ПРОГРАММЕ",
          name:next.name,
          time:announceNext
            ? "— осталось " + Math.max(1, Math.ceil((next.at - nowMs) / 60000)) + " мин."
            : "Начало в " + next.time + (next.date ? " · " + pad(new Date(next.at).getDate()) + "." + pad(new Date(next.at).getMonth()+1) : ""),
          key:"next-" + next.at + "-" + next.name
        } : null;
        pair = [];
        if (currentSlide) pair.push(currentSlide);
        if (announceNext && nextSlide) pair.push(nextSlide);
        if (!pair.length && nextSlide) pair.push(nextSlide);
        if (!pair.length) pair.push({label:"ПРОГРАММА ЭФИРА",name:"Расписание на сегодня завершено",time:"",key:"finished-" + todayKey});
        const signature = pair.map(item => item.key).join("||");
        if (signature !== pairSignature) {
          pairSignature = signature;
          if (cycleTimer) clearInterval(cycleTimer);
          const activeIndex = pair.findIndex(item => item.key === activeKey);
          pairIndex = activeIndex >= 0 ? activeIndex : 0;
          renderSlide(pair[pairIndex], activeKey !== "");
          if (pair.length > 1) {
            cycleTimer = setInterval(() => {
              pairIndex = (pairIndex + 1) % pair.length;
              renderSlide(pair[pairIndex]);
            }, 20000);
          }
        } else {
          const activeIndex = pair.findIndex(item => item.key === activeKey);
          if (activeIndex >= 0) pairIndex = activeIndex;
        }
        const activeItem = pair.find(item => item.key === activeKey);
        if (activeItem && activeItem.key.startsWith("next-") && announceNext) {
          timeNode.textContent = "— осталось " + Math.max(1, Math.ceil((next.at - nowMs) / 60000)) + " мин.";
        }
      };
      update();
      setInterval(update, 1000);
      return;
    }
    if (type === "chat") {
      let cfg={};try{cfg=JSON.parse(p("chat")||"{}")}catch{}
      const root=document.createElement("section");root.className="stream-chat theme-"+(cfg.theme||"light");
      const opacity=Math.max(0,Math.min(100,Number(cfg.opacity==null?96:cfg.opacity)))/100;
      const palette=cfg.theme==="dark"?{bg:"#252a31",panel:"#1d2228",text:"#f1f3f5"}:cfg.theme==="transparent"?{bg:"#ffffff",panel:"#ffffff",text:"#252a31"}:{bg:"#ffffff",panel:"#f1f3f5",text:"#252a31"};
      root.style.setProperty("--chat-bg",cfg.background||palette.bg);root.style.setProperty("--chat-panel",cfg.panelColor||palette.panel);
      root.style.setProperty("--chat-text",cfg.textColor||palette.text);root.style.setProperty("--chat-name",cfg.nameColor||"#405d7a");
      root.style.setProperty("--chat-opacity",opacity);root.style.setProperty("--chat-radius",Math.max(0,Math.min(24,Number(cfg.radius)||5))+"px");
      root.style.setProperty("--chat-gap",Math.max(0,Math.min(20,Number(cfg.gap)||7))+"px");root.style.setProperty("--chat-border",Math.max(0,Math.min(3,Number(cfg.border)||1))+"px");
      root.style.setProperty("--chat-size",Math.max(10,Math.min(30,Number(cfg.fontSize)||15))+"px");root.style.setProperty("--chat-avatar",Math.max(18,Math.min(64,Number(cfg.avatarSize)||32))+"px");
      root.style.width=Math.max(220,Math.min(900,Number(cfg.width)||420))+"px";
      if(cfg.showHeader!==false){const head=document.createElement("header");head.className="stream-chat-head";const title=document.createElement("strong");title.textContent=cfg.title||"Чат трансляции";const live=document.createElement("small");live.textContent="LIVE";head.append(title,live);root.appendChild(head)}
      const list=document.createElement("div");list.className="stream-chat-list";root.appendChild(list);overlayRoot.appendChild(root);
      const addMessage=data=>{
        if(!data||!data.message)return;if(cfg.hideCommands&&String(data.message).startsWith("!"))return;
        const row=document.createElement("article");row.className="stream-chat-message "+(cfg.messageStyle||"classic");if(cfg.animate)row.classList.add("chat-enter");
        if(cfg.showAvatars!==false&&cfg.avatarStyle!=="none"){
          const avatar=document.createElement("div");avatar.className="chat-avatar "+(cfg.avatarStyle||"circle");avatar.style.width=(Number(cfg.avatarSize)||32)+"px";avatar.style.height=(Number(cfg.avatarSize)||32)+"px";
          if(data.avatar){const img=document.createElement("img");img.src=data.avatar;img.alt="";img.width=Number(cfg.avatarSize)||32;img.height=Number(cfg.avatarSize)||32;img.className="chat-avatar-image";avatar.appendChild(img)}
          else avatar.textContent=String(data.name||"?").slice(0,1).toUpperCase();
          row.appendChild(avatar);
        }
        const body=document.createElement("div");body.className="chat-message-body";
        const meta=document.createElement("div");meta.className="chat-message-meta";
        const name=document.createElement("b");name.textContent=data.name||"Зритель";name.style.color=data.color||cfg.nameColor||"#405d7a";meta.appendChild(name);
        if(cfg.showBadges&&Array.isArray(data.badges)){data.badges.forEach(label=>{const badge=document.createElement("i");badge.className="chat-user-badge";badge.textContent=label;meta.appendChild(badge)})}
        if(cfg.showPlatform&&data.platform){const platform=document.createElement("span");platform.className="chat-platform";platform.textContent=data.platform;meta.appendChild(platform)}
        if(cfg.showTime){const time=document.createElement("time");time.textContent=new Date(data.timestamp||Date.now()).toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"});meta.appendChild(time)}
        const message=document.createElement("p");message.textContent=data.message;body.append(meta,message);row.appendChild(body);list.appendChild(row);
        while(list.children.length>Math.max(2,Math.min(40,Number(cfg.limit)||12)))list.firstElementChild.remove();
        if(cfg.autoScroll!==false)list.scrollTop=list.scrollHeight;
      };
      const bots=String(cfg.bots||"").split(/\r?\n/).map(line=>{const x=line.split("|");return{name:x[0],message:x[1],color:x[2]||"#607d9a",platform:"TEST",badges:["BOT"]}}).filter(x=>x.name&&x.message);
      if(cfg.demoMode){let n=0;const demo=()=>{if(!bots.length)return;const b=bots[n++%bots.length];addMessage({name:b.name,message:b.message,color:b.color,platform:"TEST",badges:["BOT"],timestamp:Date.now()})};demo();setInterval(demo,Math.max(700,Number(cfg.delay)||3500))}
      const sbUrl=p("sbUrl"),sbKey=p("sbKey"),room=p("room");
      if(sbUrl&&sbKey&&room&&window.supabase&&window.supabase.createClient){
        const client=window.supabase.createClient(sbUrl,sbKey);
        const channel=client.channel("ttfbb-chat-"+room,{config:{broadcast:{self:false}}});
        channel.on("broadcast",{event:"chat-message"},event=>addMessage(event.payload)).subscribe();
      }else if(!cfg.demoMode){const msg=document.createElement("div");msg.className="chat-connection-empty";msg.textContent="Ожидание подключения источника чата…";list.appendChild(msg)}
      return;
    }
    if (type === "banner") {
      overlayRoot.innerHTML = '<div class="overlay"><div class="banner-card"><div class="banner-symbol">✦</div><div class="banner-copy"><div class="banner-top"><h3 id="banner-title"></h3></div><p id="banner-text"></p></div></div></div>';
      const bannerTitle = p("title");
      $("#banner-title").textContent = bannerTitle;
      $("#banner-title").parentElement.hidden = !bannerTitle;
      $("#banner-text").textContent = p("text");
      $("#banner-text").hidden = !p("text");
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
            anchor.href = parsed.href;
            anchor.target = "_blank";
            anchor.rel = "noopener noreferrer";
            while (card.firstChild) anchor.appendChild(card.firstChild);
            card.appendChild(anchor);
          }
        } catch {}
      }
      return;
    }
    overlayRoot.innerHTML = '<div class="error-message">Неизвестный виджет. Вернись в студию и создай новую ссылку.</div>';
  }


  const chatState={channel:null,twitch:null,youtubeTimer:null};
  function chatStatus(selector,label,ready){const el=$(selector);if(el){el.textContent=label;el.classList.toggle("ready",!!ready)}}
  function chatNote(label){const el=$("#chat-connection-note");if(el)el.textContent=label}
  function chatClient(){
    const s=readStorageSettings();
    if(!s.url||!s.key||!window.supabase||!window.supabase.createClient)throw new Error("Сначала подключи Supabase в блоке «Хранилище файлов».");
    return window.supabase.createClient(s.url,s.key);
  }
  async function ensureChatChannel(){
    if(chatState.channel)return chatState.channel;
    const channel=chatClient().channel("ttfbb-chat-"+getChatRoom(),{config:{broadcast:{self:false}}});
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error("Supabase Realtime не ответил.")),10000);
      channel.subscribe(status=>{
        if(status==="SUBSCRIBED"){clearTimeout(timer);resolve()}
        if(status==="CHANNEL_ERROR"||status==="TIMED_OUT"){clearTimeout(timer);reject(new Error("Supabase Realtime: "+status))}
      });
    });
    chatState.channel=channel;return channel;
  }
  async function sendChatToOverlay(data){
    try{const channel=await ensureChatChannel();await channel.send({type:"broadcast",event:"chat-message",payload:data})}
    catch(error){chatNote(error.message)}
  }
  function parseIrcTags(raw){
    const out={};
    raw.split(";").forEach(pair=>{
      const i=pair.indexOf("=");if(i<0)return;
      out[pair.slice(0,i)]=pair.slice(i+1).replace(/\\s/g," ").replace(/\\:/g,";").replace(/\\r/g,"\r").replace(/\\n/g,"\n").replace(/\\\\/g,"\\");
    });
    return out;
  }
  async function startTwitch(){
    const clientId=safeText($('input[name="twitchClientId"]').value);
    const channelName=safeText($('input[name="twitchChannel"]').value).replace(/^#/,"").toLowerCase();
    if(!clientId||!channelName)throw new Error("Заполни Twitch Client ID и название канала.");
    localStorage.setItem("ttfbb_twitch_client_id",clientId);
    localStorage.setItem("ttfbb_twitch_channel",channelName);
    const token=localStorage.getItem("ttfbb_twitch_token");
    if(!token){
      const state=crypto.randomUUID();sessionStorage.setItem("ttfbb_twitch_state",state);
      const auth=new URL("https://id.twitch.tv/oauth2/authorize");
      auth.searchParams.set("response_type","token");auth.searchParams.set("client_id",clientId);
      auth.searchParams.set("redirect_uri",location.origin+location.pathname);
      auth.searchParams.set("scope","user:read:chat");auth.searchParams.set("state",state);
      location.href=auth.href;return;
    }
    const headers={"Client-Id":clientId,Authorization:"Bearer "+token};
    const meResponse=await fetch("https://api.twitch.tv/helix/users",{headers:headers});
    if(!meResponse.ok){localStorage.removeItem("ttfbb_twitch_token");throw new Error("Токен Twitch недействителен. Авторизуйся заново.")}
    const me=(await meResponse.json()).data[0];
    const channelResponse=await fetch("https://api.twitch.tv/helix/users?login="+encodeURIComponent(channelName),{headers:headers});
    if(!channelResponse.ok)throw new Error("Не удалось найти Twitch-канал.");
    const broadcaster=(await channelResponse.json()).data[0];
    if(!broadcaster)throw new Error("Twitch-канал не найден.");
    await ensureChatChannel();
    chatStatus("#twitch-status","Подключается…",true);
    chatNote("Подключаем Twitch EventSub для канала "+channelName+"…");
    const openEventSub=async socketUrl=>{
      const ws=new WebSocket(socketUrl||"wss://eventsub.wss.twitch.tv/ws");
      chatState.twitch=ws;
      ws.onmessage=async message=>{
        let packet;try{packet=JSON.parse(message.data)}catch(error){return}
        const meta=packet.metadata||{},payload=packet.payload||{};
        if(meta.message_type==="session_welcome"){
          const sessionId=payload.session&&payload.session.id;
          const subscription=await fetch("https://api.twitch.tv/helix/eventsub/subscriptions",{
            method:"POST",headers:Object.assign({},headers,{"Content-Type":"application/json"}),
            body:JSON.stringify({type:"channel.chat.message",version:"1",condition:{broadcaster_user_id:broadcaster.id,user_id:me.id},transport:{method:"websocket",session_id:sessionId}})
          });
          const responseData=await subscription.json();
          if(!subscription.ok)throw new Error(responseData.message||"Twitch EventSub не принял подписку.");
          chatStatus("#twitch-status","Подключён: "+channelName,true);
          chatNote("Twitch подключён через EventSub. Студия передаёт сообщения в OBS.");
        }
        if(meta.message_type==="notification"&&payload.subscription&&payload.subscription.type==="channel.chat.message"){
          const item=payload.event||{},badges=(item.badges||[]).map(b=>b.set_id==="moderator"?"MOD":b.set_id==="broadcaster"?"ВЛАДЕЛЕЦ":b.set_id==="subscriber"?"SUB":String(b.set_id||"").toUpperCase()).filter(Boolean);
          sendChatToOverlay({name:item.chatter_user_name||item.chatter_user_login||"Зритель",message:item.message&&item.message.text||"",color:item.color||"#405d7a",avatar:item.chatter_user_profile_image_url||"",badges:badges,platform:"TWITCH",timestamp:Date.now()});
        }
        if(meta.message_type==="session_reconnect"&&payload.session&&payload.session.reconnect_url){
          ws.close();openEventSub(payload.session.reconnect_url);
        }
        if(meta.message_type==="revocation")chatNote("Twitch отозвал подписку на чат. Проверь разрешения приложения.");
      };
      ws.onerror=()=>chatStatus("#twitch-status","Ошибка соединения",false);
      ws.onclose=()=>{if(chatState.twitch===ws)chatStatus("#twitch-status","Отключён",false)};
    };
    openEventSub();
  }
  function youtubeVideoId(value){
    const raw=safeText(value);if(/^[a-zA-Z0-9_-]{11}$/.test(raw))return raw;
    try{
      const url=new URL(raw);
      if(url.hostname.indexOf("youtu.be")>=0)return url.pathname.slice(1,12);
      if(url.searchParams.get("v"))return url.searchParams.get("v");
      const match=url.pathname.match(/\/(?:live|embed)\/([a-zA-Z0-9_-]{11})/);
      return match?match[1]:"";
    }catch(error){return ""}
  }
  async function startYouTube(){
    const apiKey=safeText($('input[name="youtubeApiKey"]').value);
    const videoId=youtubeVideoId($('input[name="youtubeVideo"]').value);
    if(!apiKey||!videoId)throw new Error("Укажи YouTube API key и ссылку на эфир.");
    localStorage.setItem("ttfbb_youtube_api_key",apiKey);localStorage.setItem("ttfbb_youtube_video",videoId);
    await ensureChatChannel();
    const details=await fetch("https://youtube.googleapis.com/youtube/v3/videos?part=liveStreamingDetails&id="+encodeURIComponent(videoId)+"&key="+encodeURIComponent(apiKey));
    const detailsJson=await details.json();
    if(!details.ok)throw new Error(detailsJson.error&&detailsJson.error.message||"Ошибка YouTube API.");
    const liveChatId=detailsJson.items&&detailsJson.items[0]&&detailsJson.items[0].liveStreamingDetails&&detailsJson.items[0].liveStreamingDetails.activeLiveChatId;
    if(!liveChatId)throw new Error("У этого видео сейчас нет активного чата. Проверь активную трансляцию и настройки чата.");
    chatStatus("#youtube-status","Подключён",true);chatNote("YouTube подключён. Получаем сообщения…");
    let pageToken="";
    const poll=async()=>{
      const url=new URL("https://youtube.googleapis.com/youtube/v3/liveChat/messages");
      url.searchParams.set("part","snippet,authorDetails");url.searchParams.set("liveChatId",liveChatId);url.searchParams.set("key",apiKey);
      if(pageToken)url.searchParams.set("pageToken",pageToken);
      try{
        const response=await fetch(url),data=await response.json();
        if(!response.ok)throw new Error(data.error&&data.error.message||"Ошибка YouTube API.");
        pageToken=data.nextPageToken||pageToken;
        (data.items||[]).forEach(item=>{
          const snippet=item.snippet||{},author=item.authorDetails||{};
          if(!snippet.displayMessage)return;
          const badges=[];
          if(author.isChatOwner)badges.push("ВЛАДЕЛЕЦ");
          if(author.isChatModerator)badges.push("MOD");
          if(author.isChatSponsor)badges.push("УЧАСТНИК");
          const amount=snippet.superChatDetails&&snippet.superChatDetails.amountDisplayString;
          sendChatToOverlay({name:author.displayName||"Зритель",message:(amount?"["+amount+"] ":"")+snippet.displayMessage,color:"#405d7a",avatar:author.profileImageUrl||"",badges:badges,platform:"YOUTUBE",timestamp:Date.parse(snippet.publishedAt)||Date.now()});
        });
        chatState.youtubeTimer=setTimeout(poll,Math.max(1000,Number(data.pollingIntervalMillis)||5000));
      }catch(error){chatStatus("#youtube-status","Ошибка",false);chatNote("YouTube: "+error.message)}
    };
    poll();
  }
  function initializeChatConnections(){
    const twitchClient=$('input[name="twitchClientId"]'),twitchChannel=$('input[name="twitchChannel"]');
    const youtubeKey=$('input[name="youtubeApiKey"]'),youtubeVideo=$('input[name="youtubeVideo"]');
    if(!twitchClient||!youtubeKey)return;
    twitchClient.value=localStorage.getItem("ttfbb_twitch_client_id")||"";
    twitchChannel.value=localStorage.getItem("ttfbb_twitch_channel")||"";
    youtubeKey.value=localStorage.getItem("ttfbb_youtube_api_key")||"";
    youtubeVideo.value=localStorage.getItem("ttfbb_youtube_video")||"";
    const hash=new URLSearchParams(location.hash.slice(1));
    const accessToken=hash.get("access_token"),returnedState=hash.get("state");
    if(accessToken){
      const expected=sessionStorage.getItem("ttfbb_twitch_state");
      if(expected&&returnedState===expected){
        localStorage.setItem("ttfbb_twitch_token",accessToken);
        history.replaceState(null,"",location.pathname+location.search);
        chatNote("Twitch авторизован. Нажми «Авторизовать и подключить» ещё раз.");
      }else chatNote("Не удалось проверить OAuth state. Запусти подключение заново.");
    }
    $("#twitch-connect").addEventListener("click",()=>startTwitch().catch(error=>chatNote(error.message)));
    $("#youtube-connect").addEventListener("click",()=>startYouTube().catch(error=>chatNote(error.message)));
  }

  function initializeScheduleEditor(){
    const list=$("#schedule-items-list"),hidden=$('input[name="scheduleItems"]'),modal=$("#schedule-modal");
    if(!list||!hidden||!modal)return;
    let items=[],editingIndex=-1;
    const parse=()=>String(hidden.value||"").split(/\r?\n/).map(line=>{
      const parts=line.split("|");
      let date="",time="",name="";
      if(parts.length>=3){date=parts.shift().trim();time=parts.shift().trim();name=parts.join("|").trim();}
      else {time=(parts.shift()||"").trim();name=parts.join("|").trim();}
      return /^([01]\d|2[0-3]):[0-5]\d$/.test(time)&&name&&(!date||/^\d{4}-\d{2}-\d{2}$/.test(date))?{date,time,name}:null;
    }).filter(Boolean);
    const render=()=>{
      list.innerHTML="";
      if(!items.length){const empty=document.createElement("p");empty.className="schedule-list-empty";empty.textContent="Пока нет программ. Нажми «Добавить программу».";list.appendChild(empty);return;}
      items.forEach((item,index)=>{
        const row=document.createElement("div");row.className="schedule-item-row";
        const time=document.createElement("strong");time.className="schedule-item-time";time.textContent=item.time;
        const name=document.createElement("span");name.className="schedule-item-name";name.textContent=item.name+(item.date?" · "+item.date:" · каждый день");
        const actions=document.createElement("div");actions.className="schedule-item-actions";
        const edit=document.createElement("button");edit.type="button";edit.className="schedule-icon-btn";edit.textContent="Изменить";edit.addEventListener("click",()=>openModal(index));
        const remove=document.createElement("button");remove.type="button";remove.className="schedule-icon-btn danger";remove.textContent="Удалить";remove.addEventListener("click",()=>{items.splice(index,1);sync()});
        actions.append(edit,remove);row.append(time,name,actions);list.appendChild(row);
      });
    };
    const sync=()=>{hidden.value=items.map(item=>(item.date||"")+"|"+item.time+"|"+item.name).join("\n");render();};
    const close=()=>{modal.hidden=true;editingIndex=-1;$("#schedule-modal-error").hidden=true;};
    const openModal=index=>{
      editingIndex=Number.isInteger(index)?index:-1;
      const item=editingIndex>=0?items[editingIndex]:{date:"",time:"18:00",name:""};
      $("#schedule-modal-title").textContent=editingIndex>=0?"Изменить программу":"Добавить программу";
      $("#schedule-item-name").value=item.name;$("#schedule-item-time").value=item.time;$("#schedule-item-date").value=item.date||"";
      $("#schedule-modal-error").hidden=true;modal.hidden=false;$("#schedule-item-name").focus();
    };
    $("#schedule-add").addEventListener("click",()=>openModal(-1));
    $("#schedule-modal-close").addEventListener("click",close);
    $("#schedule-modal-cancel").addEventListener("click",close);
    modal.addEventListener("click",event=>{if(event.target===modal)close()});
    $("#schedule-modal-save").addEventListener("click",()=>{
      const name=safeText($("#schedule-item-name").value),time=$("#schedule-item-time").value,date=$("#schedule-item-date").value;
      if(!name||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)){ $("#schedule-modal-error").hidden=false;return; }
      const item={date,time,name};
      if(editingIndex>=0)items[editingIndex]=item;else items.push(item);
      items.sort((a,b)=>(a.date||"").localeCompare(b.date||"")||a.time.localeCompare(b.time));sync();close();
    });
    document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!modal.hidden)close()});
    items=parse();items.sort((a,b)=>(a.date||"").localeCompare(b.date||"")||a.time.localeCompare(b.time));sync();
  }

  initializeScheduleEditor();
  if ($("#storage-project")) loadStorageSettings();
  initializeChatConnections();
  if (params.has("widget")) mountOverlay();
})();