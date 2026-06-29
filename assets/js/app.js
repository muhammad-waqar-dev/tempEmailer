/* ============================================================
   TempMail — app.js
   Disposable email logic powered by the Mail.tm REST API.
   Docs: https://docs.mail.tm/
   ============================================================ */

"use strict";

/* ----------------------- Config ----------------------- */
const API = "https://api.mail.tm";
const SESSION_KEY = "tempmail_session";
const THEME_KEY = "tempmail_theme";
const LIFETIME_MS = 10 * 60 * 1000; // address lifetime: 10 minutes
const POLL_INTERVAL = 8000;         // inbox poll: 8s (Mail.tm allows ~8 req/s)

/* ----------------------- State ------------------------ */
let session = null;        // { address, password, token, accountId, expiresAt }
let pollTimer = null;
let countdownTimer = null;
let knownIds = new Set();  // message ids we've already rendered
let messages = [];         // current inbox list (summaries)
let busy = false;          // guards regenerate/create

/* --------------------- DOM helpers -------------------- */
const $ = (sel) => document.querySelector(sel);
const el = {};

document.addEventListener("DOMContentLoaded", () => {
  // Cache elements that exist on the main page
  el.address = $("#emailAddress");
  el.status = $("#statusText");
  el.statusDot = $("#statusDot");
  el.copyBtn = $("#copyBtn");
  el.newBtn = $("#newBtn");
  el.refreshBtn = $("#refreshBtn");
  el.timeLeft = $("#timeLeft");
  el.progress = $("#progressBar");
  el.progressWrap = $("#progress");
  el.inboxCount = $("#inboxCount");
  el.inboxList = $("#inboxList");
  el.inboxSpin = $("#inboxSpin");
  el.otpBanner = $("#otpBanner");
  el.otpCode = $("#otpCode");
  el.otpCopy = $("#otpCopyBtn");
  el.modal = $("#modal");
  el.toast = $("#toast");

  initTheme();
  initNav();

  // Only boot the mail app if the generator exists on this page (index.html)
  if (el.address) {
    bindAppEvents();
    boot();
  }
});

/* --------------------- Theme toggle ------------------- */
function initTheme() {
  const saved = localStorage.getItem(THEME_KEY) || "dark";
  document.documentElement.setAttribute("data-theme", saved);
  const btn = $("#themeToggle");
  if (btn) {
    setThemeIcon(saved);
    btn.addEventListener("click", () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem(THEME_KEY, next);
      setThemeIcon(next);
    });
  }
}
function setThemeIcon(theme) {
  const btn = $("#themeToggle");
  if (btn) btn.textContent = theme === "dark" ? "☀️" : "🌙";
}

/* --------------------- Mobile nav --------------------- */
function initNav() {
  const toggle = $("#navToggle");
  const nav = $("#mainNav");
  if (toggle && nav) {
    toggle.addEventListener("click", () => nav.classList.toggle("open"));
  }
}

/* --------------------- Event wiring ------------------- */
function bindAppEvents() {
  el.copyBtn.addEventListener("click", () => {
    if (session?.address) copyText(session.address, "Email address copied!");
  });
  el.newBtn.addEventListener("click", () => regenerate());
  el.refreshBtn.addEventListener("click", () => pollMessages(true));
  el.otpCopy.addEventListener("click", () => {
    const code = el.otpCode.textContent.trim();
    if (code) copyText(code, "Code copied!");
  });

  // Modal close handlers
  el.modal.addEventListener("click", (e) => {
    if (e.target === el.modal || e.target.closest("[data-close]")) closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeModal();
  });

  // Pause polling while tab is hidden, resume on focus
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      stopPolling();
    } else if (session) {
      startPolling();
      pollMessages();
    }
  });
}

/* ----------------------- Boot ------------------------- */
async function boot() {
  setStatus("Initializing… Mail.tm API", "warn");
  const restored = restoreSession();
  if (restored && session.expiresAt > Date.now()) {
    onSessionReady(true);
  } else {
    clearSession();
    await createSession();
  }
}

/* --------------- Session create / restore ------------- */
async function createSession() {
  if (busy) return;
  busy = true;
  setBusyUI(true);
  setStatus("Creating your inbox…", "warn");
  el.address.textContent = "Generating address…";
  el.address.classList.add("loading");

  try {
    const domain = await getActiveDomain();
    const address = `${randomString(10)}@${domain}`;
    const password = randomString(14);

    await apiPost("/accounts", { address, password }); // 201 on success
    const tokenRes = await apiPost("/token", { address, password });

    session = {
      address,
      password,
      token: tokenRes.token,
      accountId: tokenRes.id,
      expiresAt: Date.now() + LIFETIME_MS,
    };
    saveSession();
    knownIds = new Set();
    messages = [];
    onSessionReady(false);
  } catch (err) {
    console.error(err);
    setStatus("Could not create inbox — retrying in 4s…", "err");
    el.address.textContent = "Error — retrying…";
    setTimeout(() => { busy = false; createSession(); }, 4000);
    return;
  }
  busy = false;
  setBusyUI(false);
}

function onSessionReady(restored) {
  el.address.textContent = session.address;
  el.address.classList.remove("loading");
  setStatus(restored ? "Inbox restored — listening for mail" : "Live — listening for mail", "live");
  renderInbox(messages);
  startCountdown();
  startPolling();
  pollMessages();
}

async function regenerate() {
  if (busy) return;
  hideOtp();
  // Best-effort: delete the old account so it doesn't linger
  if (session?.accountId && session?.token) {
    apiDelete(`/accounts/${session.accountId}`).catch(() => {});
  }
  stopPolling();
  stopCountdown();
  clearSession();
  showInboxLoading("Generating a fresh inbox…");
  await createSession();
  toast("New email address generated");
}

/* ----------------------- Polling ---------------------- */
function startPolling() {
  stopPolling();
  pollTimer = setInterval(() => pollMessages(), POLL_INTERVAL);
}
function stopPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
}

async function pollMessages(manual = false) {
  if (!session) return;
  if (manual) showSpin(true);
  try {
    const data = await apiGet("/messages?page=1");
    const list = (data["hydra:member"] || []).map((m) => ({
      id: m.id,
      from: m.from,
      subject: m.subject || "(no subject)",
      intro: m.intro || "",
      seen: m.seen,
      createdAt: m.createdAt,
    }));

    // Detect brand-new messages for OTP surfacing + toast
    const fresh = list.filter((m) => !knownIds.has(m.id));
    list.forEach((m) => knownIds.add(m.id));

    messages = list;
    renderInbox(list);

    if (fresh.length) {
      toast(`📬 ${fresh.length} new email${fresh.length > 1 ? "s" : ""}`);
      // Try to surface an OTP from the newest message
      tryShowOtpFor(fresh[0].id, fresh[0].subject + " " + fresh[0].intro);
    }
    setStatus("Live — listening for mail", "live");
  } catch (err) {
    console.error(err);
    setStatus("Connection issue — retrying…", "err");
  } finally {
    if (manual) showSpin(false);
  }
}

/* ------------------- Inbox rendering ------------------ */
function showInboxLoading(text) {
  el.inboxCount.textContent = "…";
  el.inboxList.innerHTML = `
    <li class="empty-state">
      <div class="spin spin-lg"></div>
      <div style="margin-top:14px">${escapeHtml(text || "Loading…")}</div>
    </li>`;
}

function renderInbox(list) {
  el.inboxCount.textContent = list.length;
  if (!list.length) {
    el.inboxList.innerHTML = `
      <li class="empty-state">
        <div class="big">📭</div>
        <div>Your inbox is empty</div>
        <div class="hint">Waiting for incoming emails… they appear here automatically.</div>
      </li>`;
    return;
  }

  el.inboxList.innerHTML = list
    .map((m) => {
      const name = (m.from?.name || m.from?.address || "?").trim();
      const initial = name.charAt(0).toUpperCase();
      return `
        <li class="msg-item ${m.seen ? "" : "unseen"}" data-id="${escapeAttr(m.id)}">
          <div class="avatar">${escapeHtml(initial)}</div>
          <div class="meta">
            <div class="from">${escapeHtml(name)}</div>
            <div class="subject">${escapeHtml(m.subject)}</div>
          </div>
          <div class="time">${timeAgo(m.createdAt)}</div>
        </li>`;
    })
    .join("");

  el.inboxList.querySelectorAll(".msg-item").forEach((li) => {
    li.addEventListener("click", () => openMessage(li.dataset.id));
  });
}

/* ------------------- Message viewer ------------------- */
async function openMessage(id) {
  try {
    const m = await apiGet(`/messages/${id}`);
    knownIds.add(id);
    const html = Array.isArray(m.html) ? m.html.join("") : "";
    const bodyHtml = html || `<pre style="white-space:pre-wrap;font-family:inherit;padding:18px">${escapeHtml(m.text || "(empty message)")}</pre>`;

    // Surface OTP from the full body
    tryShowOtpFromText((m.text || "") + " " + (m.subject || ""));

    const fromName = m.from?.name || m.from?.address || "Unknown";
    const attachmentsHtml = renderAttachments(m);

    $("#modalSubject").textContent = m.subject || "(no subject)";
    $("#modalFrom").innerHTML = `From <strong>${escapeHtml(fromName)}</strong> &lt;${escapeHtml(m.from?.address || "")}&gt; · ${formatDate(m.createdAt)}`;
    $("#modalAttachments").innerHTML = attachmentsHtml;

    // Render untrusted email HTML inside a sandboxed iframe (no scripts/same-origin)
    const frame = $("#modalFrame");
    frame.setAttribute("sandbox", "");
    frame.srcdoc = `<!doctype html><html><head><meta charset="utf-8">
      <base target="_blank">
      <style>body{font-family:Segoe UI,system-ui,Arial,sans-serif;color:#16203a;margin:18px;line-height:1.5} img{max-width:100%}</style>
      </head><body>${bodyHtml}</body></html>`;

    openModal();
    // Mark as seen locally
    const li = el.inboxList.querySelector(`[data-id="${cssEscape(id)}"]`);
    if (li) li.classList.remove("unseen");
  } catch (err) {
    console.error(err);
    toast("Could not open message");
  }
}

function renderAttachments(m) {
  const atts = m.attachments || [];
  if (!atts.length) return "";
  const items = atts
    .map((a) => {
      // downloadUrl is relative to API host; append token for auth
      const url = `${API}${a.downloadUrl}?token=${encodeURIComponent(session.token)}`;
      const size = a.size ? ` (${formatBytes(a.size)})` : "";
      return `<a href="${url}" target="_blank" rel="noopener">📎 ${escapeHtml(a.filename || "attachment")}${size}</a>`;
    })
    .join("");
  return `<h4>Attachments</h4>${items}`;
}

function openModal() { el.modal.classList.add("show"); }
function closeModal() {
  el.modal.classList.remove("show");
  const frame = $("#modalFrame");
  if (frame) frame.srcdoc = "";
}

/* --------------------- OTP detection ------------------ */
function tryShowOtpFor(id, fallbackText) {
  // Use the summary text first; full body is scanned on open
  tryShowOtpFromText(fallbackText);
}

function tryShowOtpFromText(text) {
  const code = detectOtp(text || "");
  if (code) {
    el.otpCode.textContent = code;
    el.otpBanner.classList.add("show");
  }
}
function hideOtp() { el.otpBanner.classList.remove("show"); }

function detectOtp(text) {
  if (!text) return null;
  // 1) Look for a code near a keyword (most reliable)
  const keyed = text.match(/(?:code|otp|pin|password|verification|verify|confirm)[^0-9]{0,24}(\d[\d\s-]{3,8}\d|\d{4,8})/i);
  if (keyed) {
    const digits = keyed[1].replace(/[\s-]/g, "");
    if (digits.length >= 4 && digits.length <= 8) return digits;
  }
  // 2) Fallback: a standalone 4–8 digit group
  const bare = text.match(/\b(\d{4,8})\b/);
  if (bare) return bare[1];
  return null;
}

/* --------------------- Countdown ---------------------- */
function startCountdown() {
  stopCountdown();
  updateCountdown();
  countdownTimer = setInterval(updateCountdown, 1000);
}
function stopCountdown() {
  if (countdownTimer) clearInterval(countdownTimer);
  countdownTimer = null;
}
function updateCountdown() {
  if (!session) return;
  const remaining = session.expiresAt - Date.now();
  if (remaining <= 0) {
    el.timeLeft.textContent = "00:00";
    el.progress.style.width = "0%";
    stopCountdown();
    toast("⏱ Address expired — generating a new one");
    regenerate();
    return;
  }
  const total = Math.floor(remaining / 1000);
  const mm = String(Math.floor(total / 60)).padStart(2, "0");
  const ss = String(total % 60).padStart(2, "0");
  el.timeLeft.textContent = `${mm}:${ss}`;
  const pct = Math.max(0, Math.min(100, (remaining / LIFETIME_MS) * 100));
  el.progress.style.width = pct + "%";
  el.progressWrap.classList.toggle("low", pct < 25);
}

/* ----------------------- API layer -------------------- */
async function getActiveDomain() {
  const data = await fetch(`${API}/domains?page=1`).then(handle);
  const domains = (data["hydra:member"] || []).filter((d) => d.isActive);
  if (!domains.length) throw new Error("No active Mail.tm domains available");
  return domains[0].domain;
}

function apiGet(path) {
  return fetch(`${API}${path}`, { headers: authHeaders() }).then(handle);
}
function apiPost(path, body) {
  return fetch(`${API}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(body),
  }).then(handle);
}
function apiDelete(path) {
  return fetch(`${API}${path}`, { method: "DELETE", headers: authHeaders() }).then((r) => {
    if (!r.ok && r.status !== 404) throw new Error("DELETE failed " + r.status);
    return true;
  });
}
function authHeaders() {
  return session?.token ? { Authorization: `Bearer ${session.token}` } : {};
}
async function handle(res) {
  if (res.status === 429) {
    // rate limited — small wait keeps us under the QoS ceiling
    await sleep(1200);
    throw new Error("Rate limited (429)");
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (res.status === 204) return null;
  return res.json();
}

/* --------------------- Persistence -------------------- */
function saveSession() { localStorage.setItem(SESSION_KEY, JSON.stringify(session)); }
function restoreSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return false;
    session = JSON.parse(raw);
    return !!(session && session.token && session.address);
  } catch { return false; }
}
function clearSession() {
  session = null;
  localStorage.removeItem(SESSION_KEY);
}

/* ------------------------ UI utils -------------------- */
function setStatus(text, kind) {
  if (el.status) el.status.textContent = text;
  if (el.statusDot) {
    el.statusDot.className = "dot" + (kind === "live" ? " live" : kind === "err" ? " err" : "");
  }
}
function setBusyUI(isBusy) {
  if (el.newBtn) el.newBtn.disabled = isBusy;
  if (el.refreshBtn) el.refreshBtn.disabled = isBusy;
}
function showSpin(on) { if (el.inboxSpin) el.inboxSpin.style.display = on ? "inline-block" : "none"; }

async function copyText(text, msg) {
  try {
    await navigator.clipboard.writeText(text);
    toast(msg || "Copied!");
  } catch {
    // Fallback for non-secure contexts
    const ta = document.createElement("textarea");
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); toast(msg || "Copied!"); } catch { toast("Copy failed"); }
    document.body.removeChild(ta);
  }
}

let toastTimer = null;
function toast(message) {
  if (!el.toast) return;
  el.toast.textContent = message;
  el.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove("show"), 2600);
}

/* ------------------------ Helpers --------------------- */
function randomString(len) {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  const arr = new Uint32Array(len);
  crypto.getRandomValues(arr);
  let out = "";
  for (let i = 0; i < len; i++) out += chars[arr[i] % chars.length];
  return out;
}
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

function timeAgo(iso) {
  const d = new Date(iso).getTime();
  const s = Math.floor((Date.now() - d) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return Math.floor(s / 60) + "m ago";
  if (s < 86400) return Math.floor(s / 3600) + "h ago";
  return Math.floor(s / 86400) + "d ago";
}
function formatDate(iso) {
  try { return new Date(iso).toLocaleString(); } catch { return iso; }
}
function formatBytes(b) {
  if (b < 1024) return b + " B";
  if (b < 1024 * 1024) return (b / 1024).toFixed(1) + " KB";
  return (b / 1024 / 1024).toFixed(1) + " MB";
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function escapeAttr(s) { return escapeHtml(s); }
function cssEscape(s) { return String(s).replace(/["\\]/g, "\\$&"); }
