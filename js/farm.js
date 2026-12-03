import { supabase, requireSupabase } from "./supabase.js";
import { protectPage, getCurrentUser } from "./auth.js";

const $ = (selector) => document.querySelector(selector);
const state = { user: null, data: null, leaderboard: [], selectedPlot: null, busy: false, tick: null };
const notice = $("#farmNotice");

function message(text, type = "") {
  notice.textContent = text;
  notice.className = "notice" + (type ? " " + type : "");
}
function number(value) { return (Number(value) || 0).toLocaleString("ru-RU"); }
function timeLeft(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return seconds >= 60 ? Math.floor(seconds / 60) + " мин " + (seconds % 60) + " сек" : seconds + " сек";
}
function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
}

async function rpc(name, args = {}) {
  const { data, error } = await requireSupabase().rpc(name, args);
  if (error) throw error;
  if (data?.success === false) throw new Error(data.message || "Операция не выполнена.");
  return data;
}

async function loadFarm() {
  const [data, leaderboard] = await Promise.all([rpc("farm_get_state"), rpc("farm_get_leaderboard")]);
  state.data = data;
  state.leaderboard = leaderboard.players || [];
  render();
}

function render() {
  const data = state.data;
  if (!data) return;
  $("#farmCoins").textContent = number(data.coins);
  const plots = data.plots || [];
  const inventory = data.inventory || [];
  const growing = plots.filter(p => p.crop_id && new Date(p.ready_at).getTime() > Date.now()).length;
  const ready = plots.filter(p => p.crop_id && new Date(p.ready_at).getTime() <= Date.now()).length;
  $("#plotCount").textContent = plots.filter(p => p.is_unlocked).length + " / " + plots.length;
  $("#growingCount").textContent = growing;
  $("#readyCount").textContent = ready;
  $("#harvestCount").textContent = number(inventory.reduce((sum, item) => sum + Number(item.harvest || 0), 0));
  $("#expandPrice").textContent = number(data.next_plot_price) + " ◈";
  $("#expandButton").disabled = !data.next_plot_index || state.busy;

  $("#farmPlots").innerHTML = plots.map(plot => {
    const base = '<span class="plot-number">#' + plot.plot_index + '</span>';
    if (!plot.is_unlocked) return '<article class="plot-card locked">' + base + '<div class="crop-emoji">🔒</div><strong class="crop-name">Закрыто</strong><span class="plot-status">Расширь ферму</span></article>';
    if (!plot.crop_id) return '<button class="plot-card empty" data-plant="' + plot.plot_index + '" type="button">' + base + '<span class="empty-plus">＋</span><strong class="empty-label">Посадить</strong></button>';
    const crop = escapeHTML(plot.crop_name);
    const emoji = escapeHTML(plot.emoji);
    const remaining = new Date(plot.ready_at).getTime() - Date.now();
    const progress = Math.max(0, Math.min(100, 100 - remaining / (Number(plot.growth_seconds) * 10)));
    if (remaining <= 0) return '<article class="plot-card">' + base + '<div class="crop-emoji">' + emoji + '</div><strong class="crop-name">' + crop + '</strong><span class="plot-status">Урожай созрел!</span><button class="harvest-button" data-harvest="' + plot.plot_index + '" type="button">🧺 Собрать</button></article>';
    return '<article class="plot-card">' + base + '<div class="crop-emoji">' + emoji + '</div><strong class="crop-name">' + crop + '</strong><span class="plot-status">Растёт · ' + timeLeft(remaining) + '</span><div class="growth-track"><span style="width:' + progress + '%"></span></div></article>';
  }).join("");

  $("#seedShop").innerHTML = inventory.map(item => '<div class="shop-item"><span class="item-emoji">' + escapeHTML(item.emoji) + '</span><div class="item-info"><strong>' + escapeHTML(item.crop_name) + '</strong><small>' + number(item.seed_price) + ' ◈ за семя · рост ' + Math.round(item.growth_seconds / 60) + ' мин</small></div><div class="item-action"><span class="item-price">×' + number(item.seeds) + '</span><button class="buy-button" data-buy="' + item.crop_id + '" type="button">Купить</button></div></div>').join("");

  $("#farmInventory").innerHTML = inventory.map(item => '<div class="inventory-item"><span class="item-emoji">' + escapeHTML(item.emoji) + '</span><div class="item-info"><strong>' + escapeHTML(item.crop_name) + '</strong><small>Семена: ' + number(item.seeds) + ' · Урожай: ' + number(item.harvest) + '</small></div><span class="item-price">+' + number(item.sell_price) + ' ◈ / шт.</span><button class="sell-one-button" data-sell="' + item.crop_id + '" type="button" ' + (Number(item.harvest) < 1 || state.busy ? "disabled" : "") + '>Продать 1</button></div>').join("");
  $("#farmLeaderboard").innerHTML = state.leaderboard.length ? state.leaderboard.map((player, index) => '<div class="leaderboard-row' + (player.user_id === state.user?.id ? ' is-you' : '') + '"><span class="leaderboard-place">' + (index + 1) + '</span><span class="leaderboard-name">' + escapeHTML(player.display_name || "Фермер") + (player.user_id === state.user?.id ? ' <em>Вы</em>' : '') + '</span><strong class="leaderboard-score">' + number(player.total_harvested) + ' 🌾</strong></div>').join("") : '<div class="inventory-empty">Пока никто не собрал урожай. Стань первым!</div>';
  document.querySelectorAll("[data-buy]").forEach(button => button.disabled = state.busy);
  document.querySelectorAll("[data-plant]").forEach(button => button.disabled = state.busy);
  document.querySelectorAll("[data-harvest]").forEach(button => button.disabled = state.busy);
}

function openPlantDialog(plotIndex) {
  state.selectedPlot = plotIndex;
  $("#plantDialogCopy").textContent = "Грядка №" + plotIndex + " · выбери культуру из имеющихся семян.";
  $("#plantChoices").innerHTML = state.data.inventory.map(item => {
    const disabled = Number(item.seeds) < 1;
    return '<button class="plant-choice" data-plant-crop="' + item.crop_id + '" type="button" ' + (disabled ? "disabled" : "") + '><span class="item-emoji">' + escapeHTML(item.emoji) + '</span><span><strong>' + escapeHTML(item.crop_name) + '</strong><small>В наличии: ' + number(item.seeds) + ' семян · ' + Math.round(item.growth_seconds / 60) + ' мин</small></span><em>' + (disabled ? "Нет семян" : "Посадить →") + '</em></button>';
  }).join("");
  $("#plantDialog").showModal();
}

async function perform(button, action, successText) {
  if (state.busy) return;
  state.busy = true;
  render();
  try {
    await action();
    await loadFarm();
    message(successText, "success");
  } catch (error) {
    console.error("Farm action failed:", error);
    message(error.message || "Не удалось выполнить действие.", "error");
  } finally {
    state.busy = false;
    render();
  }
}

document.addEventListener("click", event => {
  const plant = event.target.closest("[data-plant]");
  const harvest = event.target.closest("[data-harvest]");
  const buy = event.target.closest("[data-buy]");
  const crop = event.target.closest("[data-plant-crop]");
  const sell = event.target.closest("[data-sell]");
  if (plant) openPlantDialog(Number(plant.dataset.plant));
  if (harvest) perform(harvest, () => rpc("farm_harvest", { p_plot_index: Number(harvest.dataset.harvest) }), "Урожай собран и помещён в амбар!");
  if (buy) perform(buy, () => rpc("farm_buy_seeds", { p_crop_id: Number(buy.dataset.buy), p_quantity: 1 }), "Семена куплены!");
  if (sell) perform(sell, () => rpc("farm_sell_crop", { p_crop_id: Number(sell.dataset.sell) }), "Одна единица урожая продана!");
  if (crop) {
    const plotIndex = state.selectedPlot;
    const cropId = Number(crop.dataset.plantCrop);
    $("#plantDialog").close();
    perform(crop, () => rpc("farm_plant", { p_plot_index: plotIndex, p_crop_id: cropId }), "Семена посажены! Возвращайся за урожаем позже.");
  }
});

$("#expandButton").addEventListener("click", () => perform($("#expandButton"), () => rpc("farm_expand_plot"), "Новый участок открыт!"));

async function init() {
  try {
    requireSupabase();
    const allowed = await protectPage();
    if (!allowed) return;
    state.user = await getCurrentUser();
    if (!state.user) throw new Error("Войди в аккаунт, чтобы открыть ферму.");
    await rpc("farm_initialize");
    await loadFarm();
    message("Ферма готова. Посади первые семена!", "success");
    state.tick = window.setInterval(render, 1000);
  } catch (error) {
    console.error("Farm init failed:", error);
    message(error.message || "Не удалось подключить ферму. Проверь SQL-миграцию.", "error");
    $("#farmPlots").innerHTML = '<div class="loading-card">Не удалось загрузить ферму. Проверь, что SQL-скрипт farm.sql выполнен в Supabase.</div>';
  }
}

init();
