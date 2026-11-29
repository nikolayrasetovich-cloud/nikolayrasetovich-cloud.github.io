import { requireSupabase } from "./supabase.js";
import { showMessage } from "./utils.js";

const supabase = requireSupabase();
let friendsModal = null;
let activeUser = null;
let isLoading = false;

const escapeHTML = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));

function avatarMarkup(url, name) {
  const safeName = escapeHTML(name || "Пользователь");
  return url
    ? `<img class="friend-avatar" src="${escapeHTML(url)}" alt="">`
    : `<span class="friend-avatar friend-avatar-fallback">${safeName.charAt(0).toUpperCase()}</span>`;
}

function ensureModal() {
  if (friendsModal) return friendsModal;

  friendsModal = document.createElement("div");
  friendsModal.id = "friendsModal";
  friendsModal.className = "friends-modal";
  friendsModal.setAttribute("role", "dialog");
  friendsModal.setAttribute("aria-modal", "true");
  friendsModal.setAttribute("aria-labelledby", "friendsModalTitle");
  friendsModal.innerHTML = `
    <div class="friends-modal-card">
      <div class="friends-modal-header">
        <div>
          <span class="friends-modal-eyebrow">TTFBB COMPANY</span>
          <h2 id="friendsModalTitle">Друзья</h2>
          <p>Управляй списком друзей и заявками</p>
        </div>
        <button type="button" class="friends-modal-close" aria-label="Закрыть">×</button>
      </div>

      <div class="friends-tabs" role="tablist">
        <button type="button" class="friends-tab is-active" data-friends-tab="list">Мои друзья</button>
        <button type="button" class="friends-tab" data-friends-tab="requests">Заявки</button>
        <button type="button" class="friends-tab" data-friends-tab="search">Добавить</button>
      </div>

      <section class="friends-tab-panel is-active" data-friends-panel="list">
        <div class="friends-panel-heading"><h3>Мои друзья</h3><button type="button" class="friends-refresh" data-friends-refresh>Обновить</button></div>
        <div id="friendsList" class="friends-modal-list"><p class="friends-state">Загрузка...</p></div>
      </section>

      <section class="friends-tab-panel" data-friends-panel="requests" hidden>
        <div class="friends-panel-heading"><h3>Входящие заявки</h3><button type="button" class="friends-refresh" data-friends-refresh>Обновить</button></div>
        <div id="friendsRequests" class="friends-modal-list"><p class="friends-state">Загрузка...</p></div>
      </section>

      <section class="friends-tab-panel" data-friends-panel="search" hidden>
        <h3>Найти пользователя</h3>
        <form id="friendsSearchForm" class="friends-search-form">
          <input id="friendsSearchInput" type="text" maxlength="32" autocomplete="off" placeholder="Введи username" required>
          <button type="submit">Найти</button>
        </form>
        <div id="friendsSearchResult" class="friends-modal-list" aria-live="polite"></div>
      </section>
    </div>`;

  document.body.appendChild(friendsModal);
  friendsModal.querySelector(".friends-modal-close").addEventListener("click", closeFriendsModal);
  friendsModal.addEventListener("click", (event) => {
    if (event.target === friendsModal) closeFriendsModal();
  });
  friendsModal.addEventListener("click", handleModalClick);
  friendsModal.querySelector("#friendsSearchForm").addEventListener("submit", searchUsers);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && friendsModal?.classList.contains("is-open")) closeFriendsModal();
  });
  return friendsModal;
}

function closeFriendsModal() {
  if (!friendsModal) return;
  friendsModal.classList.remove("is-open");
  document.body.classList.remove("friends-modal-open");
}

function switchTab(name) {
  const modal = ensureModal();
  modal.querySelectorAll("[data-friends-tab]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.friendsTab === name);
  });
  modal.querySelectorAll("[data-friends-panel]").forEach((panel) => {
    const active = panel.dataset.friendsPanel === name;
    panel.hidden = !active;
    panel.classList.toggle("is-active", active);
  });
  if (name === "list") loadFriends();
  if (name === "requests") loadRequests();
  if (name === "search") modal.querySelector("#friendsSearchInput")?.focus();
}

async function getCurrentUser() {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error) throw error;
  if (!user) throw new Error("Войди в аккаунт, чтобы пользоваться друзьями.");
  activeUser = user;
  return user;
}

function setState(selector, message) {
  const target = friendsModal?.querySelector(selector);
  if (target) target.innerHTML = `<p class="friends-state">${escapeHTML(message)}</p>`;
}

async function loadFriends() {
  if (isLoading) return;
  isLoading = true;
  setState("#friendsList", "Загружаем друзей...");
  try {
    const user = await getCurrentUser();
    const { data: rows, error } = await supabase
      .from("friendships")
      .select("id, requester_id, addressee_id")
      .eq("status", "accepted")
      .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
      .order("updated_at", { ascending: false });
    if (error) throw error;

    const friendIds = [...new Set((rows || []).map((row) =>
      row.requester_id === user.id ? row.addressee_id : row.requester_id
    ))];
    if (!friendIds.length) {
      setState("#friendsList", "Пока нет друзей. Найди пользователя по username и отправь заявку.");
      return;
    }

    const { data: profiles, error: profilesError } = await supabase
      .from("profiles")
      .select("id, username, display_name, avatar_url")
      .in("id", friendIds);
    if (profilesError) throw profilesError;

    const target = friendsModal.querySelector("#friendsList");
    target.innerHTML = (profiles || []).map((profile) => {
      const title = profile.display_name || profile.username || "Пользователь";
      return `<article class="friend-modal-item">
        <a class="friend-profile-link" href="profile.html?id=${encodeURIComponent(profile.id)}">
          ${avatarMarkup(profile.avatar_url, title)}
          <span class="friend-modal-user"><strong>${escapeHTML(title)}</strong><small>${profile.username ? `@${escapeHTML(profile.username)}` : ""}</small></span>
        </a>
        <button type="button" class="friend-remove-button" data-remove-friend="${escapeHTML(profile.id)}">Удалить</button>
      </article>`;
    }).join("") || `<p class="friends-state">Не удалось найти профили друзей.</p>`;
  } catch (error) {
    console.error("Ошибка загрузки друзей:", error);
    setState("#friendsList", error.message || "Не удалось загрузить друзей.");
  } finally {
    isLoading = false;
  }
}

async function loadRequests() {
  setState("#friendsRequests", "Загружаем заявки...");
  try {
    await getCurrentUser();
    const { data, error } = await supabase.rpc("get_incoming_friend_requests");
    if (error) throw error;
    const requests = data || [];
    const target = friendsModal.querySelector("#friendsRequests");
    if (!requests.length) {
      target.innerHTML = `<p class="friends-state">Новых заявок пока нет.</p>`;
      return;
    }
    target.innerHTML = requests.map((request) => {
      const title = request.display_name || request.username || "Пользователь";
      return `<article class="friend-modal-item">
        <a class="friend-profile-link" href="profile.html?id=${encodeURIComponent(request.requester_id)}">
          <span class="friend-avatar friend-avatar-fallback">${escapeHTML(title).charAt(0).toUpperCase()}</span>
          <span class="friend-modal-user"><strong>${escapeHTML(title)}</strong><small>${request.username ? `@${escapeHTML(request.username)}` : ""}</small></span>
        </a>
        <div class="friend-modal-actions">
          <button type="button" data-accept-request="${escapeHTML(request.requester_id)}">Принять</button>
          <button type="button" class="friend-secondary-button" data-reject-request="${escapeHTML(request.requester_id)}">Отклонить</button>
        </div>
      </article>`;
    }).join("");
  } catch (error) {
    console.error("Ошибка загрузки заявок:", error);
    setState("#friendsRequests", error.message || "Не удалось загрузить заявки.");
  }
}

async function searchUsers(event) {
  event.preventDefault();
  const input = friendsModal.querySelector("#friendsSearchInput");
  const username = input.value.trim().replace(/^@/, "");
  const target = friendsModal.querySelector("#friendsSearchResult");
  if (!username) return;
  target.innerHTML = `<p class="friends-state">Ищем пользователя...</p>`;
  try {
    await getCurrentUser();
    const { data, error } = await supabase.rpc("find_user_by_username", { search_username: username });
    if (error) throw error;
    const found = data?.[0];
    if (!found) {
      target.innerHTML = `<p class="friends-state">Пользователь с таким username не найден.</p>`;
      return;
    }
    const title = found.display_name || found.username || "Пользователь";
    target.innerHTML = `<article class="friend-modal-item">
      <div class="friend-profile-link">
        <span class="friend-avatar friend-avatar-fallback">${escapeHTML(title).charAt(0).toUpperCase()}</span>
        <span class="friend-modal-user"><strong>${escapeHTML(title)}</strong><small>@${escapeHTML(found.username || "")}</small></span>
      </div>
      <button type="button" data-send-request="${escapeHTML(found.username)}">Добавить</button>
    </article>`;
  } catch (error) {
    console.error("Ошибка поиска пользователя:", error);
    target.innerHTML = `<p class="friends-state">${escapeHTML(error.message || "Не удалось выполнить поиск.")}</p>`;
  }
}

async function handleModalClick(event) {
  const tab = event.target.closest("[data-friends-tab]");
  if (tab) {
    switchTab(tab.dataset.friendsTab);
    return;
  }
  if (event.target.closest("[data-friends-refresh]")) {
    const active = friendsModal.querySelector("[data-friends-tab].is-active")?.dataset.friendsTab;
    if (active === "requests") await loadRequests(); else await loadFriends();
    return;
  }
  const send = event.target.closest("[data-send-request]");
  const accept = event.target.closest("[data-accept-request]");
  const reject = event.target.closest("[data-reject-request]");
  const remove = event.target.closest("[data-remove-friend]");
  try {
    if (send) {
      send.disabled = true;
      const { error } = await supabase.rpc("send_friend_request", { target_username: send.dataset.sendRequest });
      if (error) throw error;
      showMessage("Заявка в друзья отправлена.", "success");
      send.textContent = "Отправлено";
    } else if (accept || reject) {
      const button = accept || reject;
      button.disabled = true;
      const { error } = await supabase.rpc("respond_friend_request", {
        requester_user_id: button.dataset.acceptRequest || button.dataset.rejectRequest,
        accept_request: Boolean(accept)
      });
      if (error) throw error;
      showMessage(accept ? "Заявка принята." : "Заявка отклонена.", "success");
      await loadRequests();
      if (accept) await loadFriends();
    } else if (remove) {
      if (!window.confirm("Удалить пользователя из друзей?")) return;
      remove.disabled = true;
      const { error } = await supabase.rpc("remove_friend", { friend_user_id: remove.dataset.removeFriend });
      if (error) throw error;
      showMessage("Пользователь удалён из друзей.", "success");
      await loadFriends();
    }
  } catch (error) {
    console.error("Ошибка операции с друзьями:", error);
    showMessage(error.message || "Не удалось выполнить действие.", "error");
    if (send) { send.disabled = false; }
    if (accept || reject) { (accept || reject).disabled = false; }
    if (remove) remove.disabled = false;
  }
}

async function openFriendsModal() {
  const modal = ensureModal();
  document.querySelector("#notificationPanel")?.remove();
  document.querySelector("#ttfbbProfileDropdown")?.remove();
  modal.classList.add("is-open");
  document.body.classList.add("friends-modal-open");
  switchTab("list");
}

function bindFriendsButton() {
  const button = document.querySelector("#friendsToolbarButton");
  if (!button || button.dataset.friendsBound === "true") return;
  button.dataset.friendsBound = "true";
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    openFriendsModal().catch((error) => {
      console.error("Не удалось открыть список друзей:", error);
      showMessage(error.message || "Не удалось открыть друзей.", "error");
    });
  });
}

document.addEventListener("DOMContentLoaded", () => {
  bindFriendsButton();
  const authArea = document.querySelector("#authArea");
  if (authArea) {
    new MutationObserver(bindFriendsButton).observe(authArea, { childList: true, subtree: true });
  }
});
