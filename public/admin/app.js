"use strict";

// All UI strings and error messages (English only)
const MESSAGES = {
appName: "Shortener",
created: "Created",
copy: "Copy",
copied: "Copied short URL",
total: (n) => ${n.toLocaleString()} total,
noLinksTitle: "No links yet",
noLinksDesc: "Create your first short link above.",
noResultsTitle: "No links found",
noResultsDesc: "Try a different search term or create a new link.",
pageInfo: (page, pages) => ${page} / ${pages},
clicks: (n) => ${n.toLocaleString()} ${n === 1 ? "click" : "clicks"},
justNow: "just now",
renameWarning: (slug) =>
After renaming, the old "${slug}" stops working immediately, including anywhere you already shared it.,
saved: "Link updated",
deleteConfirm: (slug) =>
"${location.host}/${slug}" will stop redirecting immediately. This cannot be undone.,
deleted: "Link deleted",
importButton: "Start import",
importing: "Importing…",
importDone: (imported, skipped) => Imported ${imported}, skipped ${skipped}.,
errors: {
wrong_password: "Wrong password.",
wrongPasswordRemaining: (n) =>
n > 0
? Wrong password. ${n} ${n === 1 ? "try" : "tries"} left.
: "Wrong password. No tries left; please wait 15 minutes.",
too_many_attempts: (minutes) =>
Too many attempts. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.,
not_configured: "ADMIN_PASSWORD is not set.",
invalid_url: "Enter a full URL starting with http:// or https://.",
invalid_slug:
"Slugs may contain letters, digits, and - _ . ~, can't start with a dot, and are at most 64 characters.",
reserved_slug: "That slug is reserved. Please pick another.",
slug_taken: "That slug is already taken.",
invalid_note: "Notes are limited to 500 characters.",
not_found: "That link no longer exists.",
network: "Could not reach the server. Please try again.",
unknown: "Something went wrong. Please try again.",
},
};

const PAGE_SIZE = 20;
const $ = (id) => document.getElementById(id);

const state = {
query: "",
sort: "newest",
page: 1,
total: 0,
items: [],
editing: null,
};

function errorText(code, ...args) {
const value = MESSAGES.errors[code] ?? MESSAGES.errors.unknown;
return typeof value === "function" ? value(...args) : value;
}

// --- API ---

class ApiError extends Error {
constructor(code, status, data = {}) {
super(code);
this.code = code;
this.status = status;
this.data = data;
}
}

async function api(path, options = {}) {
const controller = new AbortController();
const timeout = setTimeout(() => controller.abort(), 10000);
let response;
try {
response = await fetch(path, {
method: options.method ?? "GET",
headers: options.body ? { "Content-Type": "application/json" } : undefined,
body: options.body ? JSON.stringify(options.body) : undefined,
credentials: "same-origin",
signal: controller.signal,
});
} catch {
throw new ApiError("network", 0);
} finally {
clearTimeout(timeout);
}
const data = await response.json().catch(() => ({}));
if (response.status === 401 && data.error === "unauthorized") {
showView("login");
throw new ApiError("unauthorized", 401);
}
if (!response.ok) throw new ApiError(data.error ?? "unknown", response.status, data);
return data;
}

// --- UI Helpers ---

function showView(name) {
for (const id of ["loading", "not-configured", "login", "app"]) {
const el = $(id);
if (el) el.hidden = id !== name;
}
const topbar = $("topbar");
if (topbar) topbar.hidden = name !== "app";
const logout = $("logout");
if (logout) logout.hidden = name !== "app";
}

function shortUrl(slug) {
return ${location.origin}/${slug};
}

function shortHref(slug) {
return ${location.origin}/${encodeURIComponent(slug)};
}

function showError(el, error) {
if (!el || error.code === "unauthorized") return;
el.textContent = errorText(error.code);
el.hidden = false;
}

let toastTimer;
function toast(message, isError = false) {
const el = $("toast");
const text = $("toast-text");
if (!el || !text) return;
text.textContent = message;
el.classList.toggle("toast-error", isError);
el.hidden = false;
clearTimeout(toastTimer);
toastTimer = setTimeout(() => {
el.hidden = true;
}, 2400);
}

// Clipboard helper with fallback (avoids native prompt dialogs)
async function copy(text) {
try {
await navigator.clipboard.writeText(text);
toast(MESSAGES.copied);
} catch {
try {
const helper = document.createElement("textarea");
helper.value = text;
helper.setAttribute("readonly", "");
helper.style.position = "fixed";
helper.style.opacity = "0";
document.body.appendChild(helper);
helper.select();
const ok = document.execCommand("copy");
document.body.removeChild(helper);
if (ok) toast(MESSAGES.copied);
else toast("Copy failed — select link manually", true);
} catch {
toast("Copy failed — select link manually", true);
}
}
}

function getHostInitial(rawUrl) {
try {
const host = new URL(rawUrl).hostname.replace(/^www./, "");
return host.charAt(0).toUpperCase() || "L";
} catch {
return "L";
}
}

function formatDate(seconds) {
const date = new Date(seconds * 1000);
const diff = (date.getTime() - Date.now()) / 1000;
const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const units = [
["year", 31536000],
["month", 2592000],
["week", 604800],
["day", 86400],
["hour", 3600],
["minute", 60],
];
for (const [unit, size] of units) {
if (Math.abs(diff) >= size) return rtf.format(Math.round(diff / size), unit);
}
return MESSAGES.justNow;
}

function fullDate(seconds) {
return new Date(seconds * 1000).toLocaleString("en");
}

// --- Link List & KPI Stats ---

let listRequest = 0;

async function loadLinks() {
const requestId = ++listRequest;
const params = new URLSearchParams({ page: String(state.page), pageSize: String(PAGE_SIZE) });
if (state.query) params.set("q", state.query);
try {
const data = await api(/api/links?${params});
// Ignore stale responses if the user typed a newer search query
if (requestId !== listRequest) return;
state.items = data.items;
state.total = data.total;
const pages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
if (state.page > pages) {
state.page = pages;
return loadLinks();
}
renderLinks();
} catch (error) {
if (error.code !== "unauthorized") toast(errorText(error.code), true);
}
}

function renderStats(pages) {
$("stat-total-label").textContent = state.query ? "Matching links" : "Total links";
$("stat-total").textContent = state.total.toLocaleString();

// /api/links returns one page at a time; clarify label when multiple pages exist
const isMultiPage = pages > 1;
$("stat-clicks-label").textContent = isMultiPage ? "Clicks (this page)" : "Total clicks";
$("stat-top-label").textContent = isMultiPage ? "Top link (this page)" : "Top link";

const pageClicks = state.items.reduce((sum, item) => sum + item.clicks, 0);
$("stat-clicks").textContent = pageClicks.toLocaleString();

if (state.items.length > 0) {
const top = state.items.reduce((best, cur) => (cur.clicks > best.clicks ? cur : best));
$("stat-top-slug").textContent = /${top.slug};
$("stat-top-count").textContent = MESSAGES.clicks(top.clicks);
} else {
$("stat-top-slug").textContent = "—";
$("stat-top-count").textContent = "";
}
}

function renderLinks() {
const list = $("links");
const template = $("link-template");
list.replaceChildren();

// Sort the currently loaded page client-side (no backend API change needed)
const visibleItems = [...state.items].sort((a, b) => {
if (state.sort === "clicks") return b.clicks - a.clicks;
if (state.sort === "alpha") return a.slug.localeCompare(b.slug);
return b.created_at - a.created_at;
});

for (const link of visibleItems) {
const item = template.content.firstElementChild.cloneNode(true);

// Host monogram avatar with deterministic accent tint
const initial = getHostInitial(link.url);
const avatar = item.querySelector(".avatar");
avatar.textContent = initial;
avatar.dataset.tint = String(initial.charCodeAt(0) % 5);

// Short domain + highlighted slug (built safely via text nodes to prevent XSS)
const slugEl = item.querySelector(".slug");
const hostSpan = document.createTextNode(`${location.host}/`);
const slugAccent = document.createElement("span");
slugAccent.className = "slug-accent";
slugAccent.textContent = link.slug;
slugEl.replaceChildren(hostSpan, slugAccent);
slugEl.href = shortHref(link.slug);

item.querySelector(".copy").addEventListener("click", () => copy(shortUrl(link.slug)));

const target = item.querySelector(".target");
target.textContent = link.url;
target.href = link.url;
target.title = link.url;

item.querySelector(".note").textContent = link.note;
item.querySelector(".clicks").textContent = MESSAGES.clicks(link.clicks);

const date = item.querySelector(".date");
date.textContent = formatDate(link.created_at);
date.title = fullDate(link.created_at);

item.querySelector(".visit").href = shortHref(link.slug);
item.querySelector(".edit").addEventListener("click", () => openEdit(link));
item.querySelector(".delete").addEventListener("click", () => confirmDelete(link));

list.append(item);


}

const pages = Math.max(1, Math.ceil(state.total / PAGE_SIZE));
renderStats(pages);

$("total").textContent = MESSAGES.total(state.total);
$("empty").hidden = visibleItems.length > 0;
$("empty-title").textContent = state.query ? MESSAGES.noResultsTitle : MESSAGES.noLinksTitle;
$("empty-desc").textContent = state.query ? MESSAGES.noResultsDesc : MESSAGES.noLinksDesc;

$("pager").hidden = pages <= 1;
$("page-info").textContent = MESSAGES.pageInfo(state.page, pages);
$("prev").disabled = state.page <= 1;
$("next").disabled = state.page >= pages;
}

// --- Create ---

// Same alphabet and length as randomSlug() in src/links.ts
const SLUG_ALPHABET = "ABCDEFGHJKMNPQRSTWXYZabcdefhijkmnprstwxyz2345678";
const RANDOM_SLUG_LENGTH = 6;

function randomSlug() {
const limit = 256 - (256 % SLUG_ALPHABET.length);
let slug = "";
while (slug.length < RANDOM_SLUG_LENGTH) {
for (const byte of crypto.getRandomValues(new Uint8Array(RANDOM_SLUG_LENGTH * 2))) {
if (byte < limit && slug.length < RANDOM_SLUG_LENGTH) {
slug += SLUG_ALPHABET[byte % SLUG_ALPHABET.length];
}
}
}
return slug;
}

let slugIsRandom = false;

function setRandomSlug(slug) {
$("create-form").slug.value = slug;
slugIsRandom = slug !== "";
$("slug-hint").hidden = !slugIsRandom;
}

function onCreateUrlInput(event) {
const hasUrl = event.target.value.trim() !== "";
const slugField = $("create-form").slug;
if (hasUrl && slugField.value === "") setRandomSlug(randomSlug());
else if (!hasUrl && slugIsRandom) setRandomSlug("");
}

function onCreateSlugInput() {
slugIsRandom = false;
$("slug-hint").hidden = true;
}

async function onCreate(event) {
event.preventDefault();
const form = event.currentTarget;
const button = form.querySelector("button[type=submit]");
$("create-error").hidden = true;
button.disabled = true;
try {
let link;
for (let attempt = 0; ; attempt++) {
try {
({ link } = await api("/api/links", {
method: "POST",
body: { url: form.url.value, slug: form.slug.value, note: form.note.value },
}));
break;
} catch (error) {
// Retry automatically if a random slug collides with an existing one
if (error.code !== "slug_taken" || !slugIsRandom || attempt >= 3) throw error;
setRandomSlug(randomSlug());
}
}
form.reset();
setRandomSlug("");
const resultLink = $("result-link");
resultLink.textContent = shortUrl(link.slug);
resultLink.href = shortHref(link.slug);
$("create-result").hidden = false;
state.query = "";
state.page = 1;
$("search").value = "";
toast(Created /${link.slug});
await loadLinks();
} catch (error) {
showError($("create-error"), error);
} finally {
button.disabled = false;
}
}

// --- Edit ---

function openEdit(link) {
state.editing = link;
const form = $("edit-form");
form.slug.value = link.slug;
form.url.value = link.url;
form.note.value = link.note;
$("rename-warning").hidden = true;
$("edit-error").hidden = true;
$("edit-dialog").showModal();
}

function onEditSlugInput(event) {
const warning = $("rename-warning");
warning.textContent = MESSAGES.renameWarning(state.editing.slug);
warning.hidden = event.target.value.trim() === state.editing.slug;
}

async function onEditSubmit(event) {
event.preventDefault();
const form = event.currentTarget;
const button = form.querySelector("button[type=submit]");
$("edit-error").hidden = true;
button.disabled = true;
try {
await api(/api/links/${encodeURIComponent(state.editing.slug)}, {
method: "PATCH",
body: { slug: form.slug.value, url: form.url.value, note: form.note.value },
});
$("edit-dialog").close();
toast(MESSAGES.saved);
await loadLinks();
} catch (error) {
showError($("edit-error"), error);
} finally {
button.disabled = false;
}
}

// --- Delete ---

let pendingDelete = null;

function confirmDelete(link) {
pendingDelete = link;
$("confirm-text").textContent = MESSAGES.deleteConfirm(link.slug);
$("confirm-dialog").showModal();
}

async function onConfirmSubmit(event) {
const link = pendingDelete;
pendingDelete = null;
if (!link || event.submitter?.value !== "confirm") return;
try {
await api(/api/links/${encodeURIComponent(link.slug)}, { method: "DELETE", body: {} });
toast(MESSAGES.deleted);
await loadLinks();
} catch (error) {
if (error.code !== "unauthorized") toast(errorText(error.code), true);
}
}

// --- Legacy KV Import ---

async function onImport() {
const button = $("import");
const output = $("import-result");
button.disabled = true;
button.textContent = MESSAGES.importing;
try {
const result = await api("/api/import-kv", { method: "POST", body: {} });
const lines = [MESSAGES.importDone(result.imported, result.skipped.length)];
for (const { key, reason } of result.skipped) lines.push(- ${key}: ${reason});
output.textContent = lines.join("\n");
output.hidden = false;
await loadLinks();
} catch (error) {
if (error.code !== "unauthorized") toast(errorText(error.code), true);
} finally {
button.disabled = false;
button.textContent = MESSAGES.importButton;
}
}

// --- Session & Initialization ---

async function enterApp(session) {
showView("app");
$("import-card").hidden = !session.legacyKv;
await loadLinks();
}

async function onLogin(event) {
event.preventDefault();
const form = event.currentTarget;
const button = form.querySelector("button[type=submit]");
$("login-error").hidden = true;
button.disabled = true;
try {
await api("/api/login", { method: "POST", body: { password: form.password.value } });
form.reset();
const pwdInput = $("login-password");
if (pwdInput) pwdInput.type = "password";
const eye = $("icon-eye");
const eyeOff = $("icon-eye-off");
const toggle = $("toggle-password");
if (eye) eye.hidden = false;
if (eyeOff) eyeOff.hidden = true;
if (toggle) {
toggle.setAttribute("aria-label", "Show password");
toggle.title = "Show password";
}
await enterApp(await api("/api/session"));
} catch (error) {
const el = $("login-error");
if (error.code === "too_many_attempts") {
el.textContent = errorText(error.code, Math.ceil(error.data.retryAfter / 60));
el.hidden = false;
} else if (error.code === "wrong_password" && Number.isInteger(error.data.remaining)) {
el.textContent = errorText("wrongPasswordRemaining", error.data.remaining);
el.hidden = false;
} else {
showError(el, error);
}
} finally {
button.disabled = false;
}
}

async function onLogout() {
await api("/api/logout", { method: "POST", body: {} }).catch(() => {});
state.items = [];
$("links").replaceChildren();
$("create-result").hidden = true;
showView("login");
}

function bindDialogBackdropClose(dialog) {
if (!dialog) return;
dialog.addEventListener("click", (event) => {
if (event.target === dialog) dialog.close();
});
}

async function init() {
try {
document.title = ${location.host} · ${MESSAGES.appName};
const siteName = $("site-name");
if (siteName) siteName.textContent = location.host;
const loginHost = $("login-host");
if (loginHost) loginHost.textContent = location.host;

for (const el of document.querySelectorAll(".prefix")) {
  el.textContent = `${location.host}/`;
  el.title = `${location.origin}/`;
}

$("toggle-password")?.addEventListener("click", () => {
  const input = $("login-password");
  if (!input) return;
  const showing = input.type === "password";
  input.type = showing ? "text" : "password";
  const eye = $("icon-eye");
  const eyeOff = $("icon-eye-off");
  if (eye) eye.hidden = showing;
  if (eyeOff) eyeOff.hidden = !showing;
  const label = showing ? "Hide password" : "Show password";
  const toggle = $("toggle-password");
  if (toggle) {
    toggle.setAttribute("aria-label", label);
    toggle.title = label;
  }
});

$("logout")?.addEventListener("click", onLogout);
$("login-form")?.addEventListener("submit", onLogin);
const createForm = $("create-form");
createForm?.addEventListener("submit", onCreate);
createForm?.url?.addEventListener("input", onCreateUrlInput);
createForm?.slug?.addEventListener("input", onCreateSlugInput);
$("reroll")?.addEventListener("click", () => setRandomSlug(randomSlug()));
$("edit-form")?.slug?.addEventListener("input", onEditSlugInput);
$("result-copy")?.addEventListener("click", () => copy($("result-link")?.textContent || ""));
$("edit-form")?.addEventListener("submit", onEditSubmit);
$("edit-cancel")?.addEventListener("click", () => $("edit-dialog")?.close());
$("edit-close")?.addEventListener("click", () => $("edit-dialog")?.close());
$("confirm-form")?.addEventListener("submit", onConfirmSubmit);
$("import")?.addEventListener("click", onImport);

$("sort")?.addEventListener("change", (event) => {
  state.sort = event.target.value;
  renderLinks();
});

bindDialogBackdropClose($("edit-dialog"));
bindDialogBackdropClose($("confirm-dialog"));

$("prev")?.addEventListener("click", () => {
  state.page--;
  loadLinks();
});
$("next")?.addEventListener("click", () => {
  state.page++;
  loadLinks();
});

let searchTimer;
$("search")?.addEventListener("input", (event) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.query = event.target.value.trim();
    state.page = 1;
    loadLinks();
  }, 250);
});


} catch (err) {
console.error("Admin init error:", err);
}

try {
const session = await api("/api/session");
if (session.configured === false) showView("not-configured");
else if (session.authenticated) await enterApp(session);
else showView("login");
} catch (err) {
console.error("Session check failed:", err);
showView("login");
if (err && err.code === "network") {
const loginErr = $("login-error");
if (loginErr) {
loginErr.textContent = MESSAGES.errors.network;
loginErr.hidden = false;
}
}
}
}

init();
