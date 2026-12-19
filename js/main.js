"use strict";

// Лабораторная №4: данные берутся из Flask + SQLite, а не из localStorage.
const API_BASE = String(window.TASKFLOW_API_BASE || "").trim().replace(/\/$/, "");
let tasks = [];
let loading = false;
let toastTimer;
const pages = document.querySelectorAll(".page");
const burger = document.querySelector(".burger");
const mobileMenu = document.getElementById("mobile-menu");
const modal = document.getElementById("task-modal");
const modalForm = document.getElementById("modal-form");
const loadingState = document.getElementById("loading-state");
const loadError = document.getElementById("load-error");
const toast = document.getElementById("toast");
let previousFocus = null;

async function api(path, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(`${API_BASE}${path}`, { ...options, signal: controller.signal });
    if (!response.ok) {
      let message = `Ошибка сервера: HTTP ${response.status}`;
      try {
        const data = await response.json();
        if (data.error) message = data.error;
      } catch { /* тело ошибки может быть не JSON */ }
      throw new Error(message);
    }
    return response.status === 204 ? null : await response.json();
  } catch (error) {
    if (error.name === "AbortError") throw new Error("Сервер долго не отвечает. Проверьте соединение.");
    if (error instanceof TypeError) throw new Error("Нет связи с сервером. Проверьте Flask, адрес API и CORS.");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function notify(message, type = "success") {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.dataset.type = type;
  toast.hidden = false;
  toastTimer = setTimeout(() => { toast.hidden = true; }, 5000);
}

function setLoading(value) {
  loading = value;
  loadingState.hidden = !value;
  document.querySelectorAll("#quick-form button, #open-modal, #modal-form button[type=submit]").forEach(btn => { btn.disabled = value; });
}

function card(task) {
  const article = document.createElement("article");
  article.className = "task-card";
  const visual = document.createElement("div");
  visual.className = "task-visual";
  visual.textContent = "TASK";
  const title = document.createElement("h3");
  title.textContent = task.title;
  const desc = document.createElement("p");
  desc.textContent = task.description || "Новая задача";
  const deadline = document.createElement("strong");
  deadline.className = "deadline";
  deadline.textContent = task.deadline || "Без срока";
  article.append(visual, title, desc, deadline);
  return article;
}

function renderTasks() {
  document.getElementById("home-cards").replaceChildren(...tasks.slice(0, 3).map(card));
  document.getElementById("all-cards").replaceChildren(...tasks.map(card));
  if (tasks.length === 0 && !loading && loadError.hidden) {
    const empty = document.createElement("p");
    empty.textContent = "Пока нет задач. Создайте первую.";
    document.getElementById("all-cards").append(empty);
  }
}

async function loadTasks() {
  loadError.hidden = true;
  setLoading(true);
  try {
    const data = await api("/api/tasks");
    if (!Array.isArray(data)) throw new Error("Сервер вернул неверный формат данных.");
    tasks = data;
    renderTasks();
  } catch (error) {
    tasks = [];
    renderTasks();
    document.getElementById("load-error-text").textContent = error.message;
    loadError.hidden = false;
    notify(error.message, "error");
  } finally {
    setLoading(false);
    if (loadError.hidden) renderTasks();
  }
}

async function createTask(data, button) {
  button.disabled = true;
  try {
    const created = await api("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...data, status: "new" })
    });
    tasks.push(created);
    renderTasks();
    notify(`Задача «${created.title}» сохранена в базе данных.`);
    return true;
  } catch (error) {
    notify(`Не удалось сохранить задачу: ${error.message}`, "error");
    return false;
  } finally {
    button.disabled = false;
  }
}

function closeMenu() {
  mobileMenu.hidden = true;
  burger.setAttribute("aria-expanded", "false");
  burger.setAttribute("aria-label", "Открыть меню");
}
function route() {
  const id = ["home", "tasks", "about"].includes(location.hash.slice(1)) ? location.hash.slice(1) : "home";
  pages.forEach(page => { page.hidden = page.id !== id; });
  document.querySelectorAll("[data-route]").forEach(link => link.classList.toggle("active", link.dataset.route === id));
  closeMenu();
  closeModal();
  window.scrollTo(0, 0);
}
function validTitle(input, message) {
  const value = input.value.trim();
  if (value.length < 3) { message.textContent = "Название должно содержать минимум 3 символа."; input.focus(); return null; }
  if (value.length > 80) { message.textContent = "Название слишком длинное."; input.focus(); return null; }
  message.textContent = "";
  return value;
}
function openModal() {
  previousFocus = document.activeElement;
  modal.hidden = false;
  document.getElementById("task-title").focus();
}
function closeModal() {
  if (!modal.hidden) {
    modal.hidden = true;
    if (previousFocus && previousFocus.isConnected) previousFocus.focus();
  }
}

burger.addEventListener("click", () => {
  const open = mobileMenu.hidden;
  mobileMenu.hidden = !open;
  burger.setAttribute("aria-expanded", String(open));
  burger.setAttribute("aria-label", open ? "Закрыть меню" : "Открыть меню");
});
document.querySelector(".menu-close").addEventListener("click", closeMenu);
window.addEventListener("hashchange", route);
document.getElementById("retry-load").addEventListener("click", loadTasks);

document.getElementById("quick-form").addEventListener("submit", async event => {
  event.preventDefault();
  const input = document.getElementById("quick-title");
  const value = validTitle(input, document.getElementById("quick-message"));
  if (!value) return;
  const button = event.currentTarget.querySelector("button");
  const saved = await createTask({ title: value, description: "Новая задача", deadline: "Сегодня" }, button);
  if (saved) {
    input.value = "";
    location.hash = "tasks";
    route();
  }
});
document.getElementById("open-modal").addEventListener("click", openModal);
document.getElementById("close-modal").addEventListener("click", closeModal);
modal.addEventListener("click", event => { if (event.target === modal) closeModal(); });
document.addEventListener("keydown", event => {
  if (event.key === "Escape") { closeModal(); closeMenu(); }
  if (event.key === "Tab" && !modal.hidden) {
    const focusable = [...modal.querySelectorAll("button,input,select,textarea")].filter(el => !el.disabled);
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
});
modalForm.addEventListener("submit", async event => {
  event.preventDefault();
  const input = document.getElementById("task-title");
  const value = validTitle(input, document.getElementById("modal-message"));
  if (!value) return;
  const button = event.currentTarget.querySelector("button[type=submit]");
  const saved = await createTask({
    title: value,
    description: document.getElementById("task-description").value.trim() || "Новая задача",
    deadline: document.getElementById("task-deadline").value
  }, button);
  if (saved) { modalForm.reset(); closeModal(); }
});

route();
loadTasks();
