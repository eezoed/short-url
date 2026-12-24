"use strict";

// All UI strings and error messages (English only, plain string concatenation with no backticks)
const MESSAGES = {
  appName: "Shortener",
  created: "Created",
  copy: "Copy",
  copied: "Copied short URL",
  total: function (n) {
    return n.toLocaleString() + " total";
  },
  noLinksTitle: "No links yet",
  noLinksDesc: "Create your first short link above.",
  noResultsTitle: "No links found",
  noResultsDesc: "Try a different search term or create a new link.",
  pageInfo: function (page, pages) {
    return page + " / " + pages;
  },
  clicks: function (n) {
    return n.toLocaleString() + (n === 1 ? " click" : " clicks");
  },
  justNow: "just now",
  renameWarning: function (slug) {
    return 'After renaming, the old "' + slug + '" stops working immediately, including anywhere you already shared it.';
  },
  saved: "Link updated",
  deleteConfirm: function (slug) {
    return '"' + location.host + "/" + slug + '" will stop redirecting immediately. This cannot be undone.';
  },
  deleted: "Link deleted",
  importButton: "Start import",
  importing: "Importing…",
  importDone: function (imported, skipped) {
    return "Imported " + imported + ", skipped " + skipped + ".";
  },
  exportEmpty: "No links to export",
  exportPreparing: "Preparing export…",
  exportDone: function (count, format) {
    return "Downloaded " + count.toLocaleString() + (count === 1 ? " link" : " links") + " (." + format + ")";
  },
  errors: {
    wrong_password: "Wrong password.",
    wrongPasswordRemaining: function (n) {
      if (n > 0) {
        return "Wrong password. " + n + (n === 1 ? " try" : " tries") + " left.";
      }
      return "Wrong password. No tries left; please wait 15 minutes.";
    },
    too_many_attempts: function (minutes) {
      return "Too many attempts. Try again in " + minutes + (minutes === 1 ? " minute." : " minutes.");
    },
    not_configured: "ADMIN_PASSWORD is not set.",
    invalid_url: "Enter a full URL starting with http:// or https://.",
    invalid_slug: "Slugs may contain letters, digits, and - _ . ~, can't start with a dot, and are at most 64 characters.",
    reserved_slug: "That slug is reserved. Please pick another.",
    slug_taken: "That slug is already taken.",
    invalid_note: "Notes are limited to 500 characters.",
    invalid_duration: "Choose a valid duration: 30, 45, or 60 days.",
    not_found: "That link no longer exists.",
    network: "Could not reach the server. Please try again.",
    unknown: "Something went wrong. Please try again.",
  },
};

const PAGE_SIZE = 20;
const $ = function (id) {
  return document.getElementById(id);
};

const state = {
  query: "",
  sort: "newest",
  page: 1,
  total: 0,
  items: [],
  editing: null,
  createType: "permanent",
  editType: "permanent",
};

function errorText(code) {
  const args = Array.prototype.slice.call(arguments, 1);
  const value = MESSAGES.errors[code] !== undefined ? MESSAGES.errors[code] : MESSAGES.errors.unknown;
  return typeof value === "function" ? value.apply(null, args) : value;
}

// --- API ---

class ApiError extends Error {
  constructor(code, status, data) {
    super(code);
    this.code = code;
    this.status = status;
    this.data = data || {};
  }
}

async function api(path, options) {
  const opts = options || {};
  const controller = new AbortController();
  const timeout = setTimeout(function () {
    controller.abort();
  }, 10000);

  let response;
  try {
    response = await fetch(path, {
      method: opts.method !== undefined ? opts.method : "GET",
      headers: opts.body ? { "Content-Type": "application/json" } : undefined,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      credentials: "same-origin",
      signal: controller.signal,
    });
  } catch (err) {
    throw new ApiError("network", 0);
  } finally {
    clearTimeout(timeout);
  }

  const data = await response.json().catch(function () {
    return {};
  });

  if (response.status === 401 && data.error === "unauthorized") {
    showView("login");
    throw new ApiError("unauthorized", 401);
  }

  if (!response.ok) {
    throw new ApiError(data.error !== undefined ? data.error : "unknown", response.status, data);
  }

  return data;
}

// --- UI Helpers ---

function showView(name) {
  const views = ["loading", "not-configured", "login", "app"];
  for (let i = 0; i < views.length; i++) {
    const el = $(views[i]);
    if (el) el.hidden = views[i] !== name;
  }
  const topbar = $("topbar");
  if (topbar) topbar.hidden = name !== "app";
  const logout = $("logout");
  if (logout) logout.hidden = name !== "app";
}

function shortUrl(slug) {
  return location.origin + "/" + slug;
}

function shortHref(slug) {
  return location.origin + "/" + encodeURIComponent(slug);
}

function showError(el, error) {
  if (!el || error.code === "unauthorized") return;
  el.textContent = errorText(error.code);
  el.hidden = false;
}

let toastTimer;
function toast(message, isError) {
  const el = $("toast");
  const text = $("toast-text");
  if (!el || !text) return;
  text.textContent = message;
  el.classList.toggle("toast-error", Boolean(isError));
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () {
    el.hidden = true;
  }, 2400);
}

// Clipboard helper with fallback (avoids native prompt dialogs)
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast(MESSAGES.copied);
  } catch (err) {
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
    } catch (fallbackErr) {
      toast("Copy failed — select link manually", true);
    }
  }
}

function getHostInitial(rawUrl) {
  try {
    const host = new URL(rawUrl).hostname.replace(/^www\./, "");
    return host.charAt(0).toUpperCase() || "L";
  } catch (err) {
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
  for (let i = 0; i < units.length; i++) {
    const unit = units[i][0];
    const size = units[i][1];
    if (Math.abs(diff) >= size) return rtf.format(Math.round(diff / size), unit);
  }
  return MESSAGES.justNow;
}

function fullDate(seconds) {
  return new Date(seconds * 1000).toLocaleString("en");
}

function formatShortDate(ms) {
  return new Date(ms).toLocaleDateString("en", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatTimestampForExport(seconds) {
  if (!seconds) return "";
  const d = new Date(seconds * 1000);
  const pad = function (n) {
    return String(n).padStart(2, "0");
  };
  return (
    d.getFullYear() +
    "-" +
    pad(d.getMonth() + 1) +
    "-" +
    pad(d.getDate()) +
    " " +
    pad(d.getHours()) +
    ":" +
    pad(d.getMinutes()) +
    ":" +
    pad(d.getSeconds())
  );
}

function getExpiryInfo(expiresAt) {
  if (expiresAt === null || expiresAt === undefined) {
    return {
      status: "permanent",
      label: "Permanent",
      title: "Never expires",
      isExpired: false,
    };
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const remaining = expiresAt - nowSec;
  if (remaining <= 0) {
    return {
      status: "expired",
      label: "Expired",
      title: "Expired on " + fullDate(expiresAt),
      isExpired: true,
    };
  }
  const daysLeft = Math.ceil(remaining / 86400);
  const label = daysLeft <= 1 ? "<1d left" : daysLeft + "d left";
  return {
    status: "temporary",
    label: label,
    title: "Expires on " + fullDate(expiresAt),
    isExpired: false,
  };
}

// --- Lifetime Toggle Helpers ---

function updateCreateLifetimeUI() {
  const isTemp = state.createType === "temporary";
  $("create-type-perm")?.classList.toggle("is-active", !isTemp);
  $("create-type-temp")?.classList.toggle("is-active", isTemp);
  const wrap = $("create-duration-wrap");
  if (wrap) wrap.hidden = !isTemp;

  const hint = $("create-expiry-hint");
  if (!hint) return;
  if (!isTemp) {
    hint.textContent = "Never expires";
  } else {
    const days = Number($("create-duration").value) || 30;
    const expiryMs = Date.now() + days * 86400 * 1000;
    hint.textContent = "Expires on " + formatShortDate(expiryMs);
  }
}

function updateEditLifetimeUI() {
  const isTemp = state.editType === "temporary";
  $("edit-type-perm")?.classList.toggle("is-active", !isTemp);
  $("edit-type-temp")?.classList.toggle("is-active", isTemp);
  const wrap = $("edit-duration-wrap");
  if (wrap) wrap.hidden = !isTemp;

  const hint = $("edit-expiry-hint");
  if (!hint) return;
  if (!isTemp) {
    hint.textContent = "Never expires";
    return;
  }

  const val = $("edit-duration").value;
  if (val === "keep" && state.editing && state.editing.expires_at) {
    const info = getExpiryInfo(state.editing.expires_at);
    hint.textContent = info.isExpired
      ? "Currently expired (" + fullDate(state.editing.expires_at) + ") — choose 30, 45, or 60 days to reactivate."
      : "Keeps current expiry: " + fullDate(state.editing.expires_at);
  } else {
    const days = Number(val) || 30;
    const expiryMs = Date.now() + days * 86400 * 1000;
    hint.textContent = "Will expire on " + formatShortDate(expiryMs);
  }
}

// --- Link List & KPI Stats ---

let listRequest = 0;

async function loadLinks() {
  const requestId = ++listRequest;
  const params = new URLSearchParams({
    page: String(state.page),
    pageSize: String(PAGE_SIZE),
  });
  if (state.query) params.set("q", state.query);

  try {
    const data = await api("/api/links?" + params.toString());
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

  const pageClicks = state.items.reduce(function (sum, item) {
    return sum + item.clicks;
  }, 0);
  $("stat-clicks").textContent = pageClicks.toLocaleString();

  if (state.items.length > 0) {
    const top = state.items.reduce(function (best, cur) {
      return cur.clicks > best.clicks ? cur : best;
    });
    $("stat-top-slug").textContent = "/" + top.slug;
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
  const visibleItems = state.items.slice().sort(function (a, b) {
    if (state.sort === "clicks") return b.clicks - a.clicks;
    if (state.sort === "alpha") return a.slug.localeCompare(b.slug);
    return b.created_at - a.created_at;
  });

  visibleItems.forEach(function (link) {
    const item = template.content.firstElementChild.cloneNode(true);

    // Host monogram avatar with deterministic accent tint
    const initial = getHostInitial(link.url);
    const avatar = item.querySelector(".avatar");
    avatar.textContent = initial;
    avatar.dataset.tint = String(initial.charCodeAt(0) % 5);

    // Short domain + highlighted slug (built safely via text nodes to prevent XSS)
    const slugEl = item.querySelector(".slug");
    const hostSpan = document.createTextNode(location.host + "/");
    const slugAccent = document.createElement("span");
    slugAccent.className = "slug-accent";
    slugAccent.textContent = link.slug;
    slugEl.replaceChildren(hostSpan, slugAccent);
    slugEl.href = shortHref(link.slug);

    item.querySelector(".copy").addEventListener("click", function () {
      copy(shortUrl(link.slug));
    });

    // Expiry status badge (Permanent / Xd left / Expired)
    const expiryInfo = getExpiryInfo(link.expires_at);
    const expiryEl = item.querySelector(".expiry-badge");
    if (expiryEl) {
      expiryEl.textContent = expiryInfo.label;
      expiryEl.title = expiryInfo.title;
      expiryEl.classList.add(
        expiryInfo.status === "permanent"
          ? "is-permanent"
          : expiryInfo.isExpired
            ? "is-expired"
            : "is-temp",
      );
    }
    if (expiryInfo.isExpired) item.classList.add("is-expired");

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
    item.querySelector(".edit").addEventListener("click", function () {
      openEdit(link);
    });
    item.querySelector(".delete").addEventListener("click", function () {
      confirmDelete(link);
    });

    list.append(item);
  });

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

// --- Export All Links (CSV / TXT) ---

function csvCell(value) {
  let s = String(value === null || value === undefined ? "" : value);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function triggerDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = blobUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(function () {
    URL.revokeObjectURL(blobUrl);
  }, 1000);
}

async function fetchAllLinks() {
  const all = [];
  let page = 1;
  let total = Infinity;

  while (all.length < total && page <= 1000) {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: "100",
    });
    const data = await api("/api/links?" + params.toString());
    const items = Array.isArray(data.items) ? data.items : [];
    total = Number.isFinite(data.total) ? data.total : items.length;
    if (items.length === 0) break;

    for (let i = 0; i < items.length; i++) {
      all.push(items[i]);
    }
    page++;
  }

  return all;
}

function buildCsv(links) {
  const header = [
    "Short URL",
    "Slug",
    "Destination URL",
    "Clicks",
    "Type",
    "Expires At",
    "Created At",
    "Note",
  ].join(",");

  const rows = [header];
  for (let i = 0; i < links.length; i++) {
    const link = links[i];
    const info = getExpiryInfo(link.expires_at);
    const typeLabel =
      info.status === "permanent"
        ? "Permanent"
        : info.isExpired
          ? "Expired"
          : "Temporary";
    rows.push(
      [
        csvCell(shortUrl(link.slug)),
        csvCell(link.slug),
        csvCell(link.url),
        csvCell(link.clicks),
        csvCell(typeLabel),
        csvCell(formatTimestampForExport(link.expires_at)),
        csvCell(formatTimestampForExport(link.created_at)),
        csvCell(link.note || ""),
      ].join(","),
    );
  }

  // UTF-8 BOM ensures Excel opens non-ASCII slugs/notes cleanly
  return "\uFEFF" + rows.join("\r\n");
}

function buildTxt(links, dateStamp) {
  const lines = [
    "Short Links Export (" + dateStamp + ") - " + links.length + (links.length === 1 ? " link" : " links"),
    "============================================================",
    "",
  ];

  for (let i = 0; i < links.length; i++) {
    const link = links[i];
    const info = getExpiryInfo(link.expires_at);
    const typeText =
      info.status === "permanent"
        ? "Permanent"
        : info.isExpired
          ? "Expired (" + formatTimestampForExport(link.expires_at) + ")"
          : "Temporary (expires " + formatTimestampForExport(link.expires_at) + ")";

    lines.push(shortUrl(link.slug) + " -> " + link.url);
    const meta = [
      "Type: " + typeText,
      "Clicks: " + link.clicks,
      "Created: " + formatTimestampForExport(link.created_at),
    ];
    if (link.note) meta.push("Note: " + link.note);
    lines.push("  " + meta.join(" | "));
    lines.push("");
  }

  return lines.join("\n");
}

async function onExport(format) {
  const csvBtn = $("export-csv");
  const txtBtn = $("export-txt");
  if (csvBtn) csvBtn.disabled = true;
  if (txtBtn) txtBtn.disabled = true;
  toast(MESSAGES.exportPreparing);

  try {
    const links = await fetchAllLinks();
    if (links.length === 0) {
      toast(MESSAGES.exportEmpty, true);
      return;
    }

    const d = new Date();
    const pad = function (n) {
      return String(n).padStart(2, "0");
    };
    const dateStamp = d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());

    if (format === "csv") {
      triggerDownload(
        "short-links-" + dateStamp + ".csv",
        buildCsv(links),
        "text/csv;charset=utf-8",
      );
    } else {
      triggerDownload(
        "short-links-" + dateStamp + ".txt",
        buildTxt(links, dateStamp),
        "text/plain;charset=utf-8",
      );
    }

    toast(MESSAGES.exportDone(links.length, format));
  } catch (error) {
    if (error.code !== "unauthorized") toast(errorText(error.code), true);
  } finally {
    if (csvBtn) csvBtn.disabled = false;
    if (txtBtn) txtBtn.disabled = false;
  }
}

// --- Create ---

// Same alphabet and length as randomSlug() in src/links.ts
const SLUG_ALPHABET = "ABCDEFGHJKMNPQRSTWXYZabcdefhijkmnprstwxyz2345678";
const RANDOM_SLUG_LENGTH = 6;

function randomSlug() {
  const limit = 256 - (256 % SLUG_ALPHABET.length);
  let slug = "";
  while (slug.length < RANDOM_SLUG_LENGTH) {
    const bytes = crypto.getRandomValues(new Uint8Array(RANDOM_SLUG_LENGTH * 2));
    for (let i = 0; i < bytes.length; i++) {
      const byte = bytes[i];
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

  const expiresInDays =
    state.createType === "temporary"
      ? Number($("create-duration").value) || 30
      : null;

  try {
    let link;
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await api("/api/links", {
          method: "POST",
          body: {
            url: form.url.value,
            slug: form.slug.value,
            note: form.note.value,
            expiresInDays: expiresInDays,
          },
        });
        link = res.link;
        break;
      } catch (error) {
        // Retry automatically if a random slug collides with an existing one
        if (error.code !== "slug_taken" || !slugIsRandom || attempt >= 3) throw error;
        setRandomSlug(randomSlug());
      }
    }

    form.reset();
    setRandomSlug("");
    state.createType = "permanent";
    $("create-duration").value = "30";
    updateCreateLifetimeUI();

    const resultLink = $("result-link");
    resultLink.textContent = shortUrl(link.slug);
    resultLink.href = shortHref(link.slug);
    $("create-result").hidden = false;

    state.query = "";
    state.page = 1;
    $("search").value = "";

    toast("Created /" + link.slug);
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

  const hasExpiry = link.expires_at !== null && link.expires_at !== undefined;
  state.editType = hasExpiry ? "temporary" : "permanent";
  const keepOption = $("edit-duration-keep");
  if (keepOption) keepOption.hidden = !hasExpiry;
  $("edit-duration").value = hasExpiry ? "keep" : "30";
  updateEditLifetimeUI();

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

  const payload = {
    slug: form.slug.value,
    url: form.url.value,
    note: form.note.value,
  };

  if (state.editType === "permanent") {
    payload.expiresInDays = null;
  } else {
    const durationVal = $("edit-duration").value;
    // Omit expiresInDays when keeping the current expiration date unchanged
    if (durationVal !== "keep") {
      payload.expiresInDays = Number(durationVal);
    }
  }

  try {
    await api("/api/links/" + encodeURIComponent(state.editing.slug), {
      method: "PATCH",
      body: payload,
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
    await api("/api/links/" + encodeURIComponent(link.slug), {
      method: "DELETE",
      body: {},
    });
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
    for (let i = 0; i < result.skipped.length; i++) {
      const entry = result.skipped[i];
      lines.push("- " + entry.key + ": " + entry.reason);
    }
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
  const importCard = $("import-card");
  if (importCard) importCard.hidden = !session.legacyKv;
  await loadLinks();
}

async function onLogin(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector("button[type=submit]");
  $("login-error").hidden = true;
  button.disabled = true;

  try {
    await api("/api/login", {
      method: "POST",
      body: { password: form.password.value },
    });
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
      const minutes = Math.max(1, Math.ceil((error.data.retryAfter || 60) / 60));
      el.textContent = errorText(error.code, minutes);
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
  await api("/api/logout", { method: "POST", body: {} }).catch(function () {});
  state.items = [];
  state.total = 0;
  state.page = 1;
  state.query = "";
  const linksEl = $("links");
  if (linksEl) linksEl.replaceChildren();
  const resultEl = $("create-result");
  if (resultEl) resultEl.hidden = true;
  showView("login");
}

function bindDialogBackdropClose(dialog) {
  if (!dialog) return;
  dialog.addEventListener("click", function (event) {
    if (event.target === dialog) dialog.close();
  });
}

async function init() {
  try {
    document.title = location.host + " · " + MESSAGES.appName;
    const siteName = $("site-name");
    if (siteName) siteName.textContent = location.host;
    const loginHost = $("login-host");
    if (loginHost) loginHost.textContent = location.host;

    const prefixes = document.querySelectorAll(".prefix");
    for (let i = 0; i < prefixes.length; i++) {
      prefixes[i].textContent = location.host + "/";
      prefixes[i].title = location.origin + "/";
    }

    $("toggle-password")?.addEventListener("click", function () {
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

    // Lifetime controls (Create)
    $("create-type-perm")?.addEventListener("click", function () {
      state.createType = "permanent";
      updateCreateLifetimeUI();
    });
    $("create-type-temp")?.addEventListener("click", function () {
      state.createType = "temporary";
      updateCreateLifetimeUI();
    });
    $("create-duration")?.addEventListener("change", updateCreateLifetimeUI);
    updateCreateLifetimeUI();

    // Lifetime controls (Edit)
    $("edit-type-perm")?.addEventListener("click", function () {
      state.editType = "permanent";
      updateEditLifetimeUI();
    });
    $("edit-type-temp")?.addEventListener("click", function () {
      state.editType = "temporary";
      if ($("edit-duration").value === "keep" && (!state.editing || !state.editing.expires_at)) {
        $("edit-duration").value = "30";
      }
      updateEditLifetimeUI();
    });
    $("edit-duration")?.addEventListener("change", updateEditLifetimeUI);

    // Export buttons
    $("export-csv")?.addEventListener("click", function () {
      onExport("csv");
    });
    $("export-txt")?.addEventListener("click", function () {
      onExport("txt");
    });

    $("logout")?.addEventListener("click", onLogout);
    $("login-form")?.addEventListener("submit", onLogin);

    const createForm = $("create-form");
    createForm?.addEventListener("submit", onCreate);
    createForm?.url?.addEventListener("input", onCreateUrlInput);
    createForm?.slug?.addEventListener("input", onCreateSlugInput);

    $("reroll")?.addEventListener("click", function () {
      setRandomSlug(randomSlug());
    });

    $("edit-form")?.slug?.addEventListener("input", onEditSlugInput);
    $("result-copy")?.addEventListener("click", function () {
      const resultLink = $("result-link");
      copy(resultLink ? resultLink.textContent : "");
    });
    $("edit-form")?.addEventListener("submit", onEditSubmit);
    $("edit-cancel")?.addEventListener("click", function () {
      $("edit-dialog")?.close();
    });
    $("edit-close")?.addEventListener("click", function () {
      $("edit-dialog")?.close();
    });
    $("confirm-form")?.addEventListener("submit", onConfirmSubmit);
    $("import")?.addEventListener("click", onImport);

    $("sort")?.addEventListener("change", function (event) {
      state.sort = event.target.value;
      renderLinks();
    });

    bindDialogBackdropClose($("edit-dialog"));
    bindDialogBackdropClose($("confirm-dialog"));

    $("prev")?.addEventListener("click", function () {
      state.page--;
      loadLinks();
    });
    $("next")?.addEventListener("click", function () {
      state.page++;
      loadLinks();
    });

    let searchTimer;
    $("search")?.addEventListener("input", function (event) {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(function () {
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
