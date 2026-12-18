/* Where2Open — application shell.
 *
 * Everything product-specific lives in js/core (data + logic) and js/ui (screens). This file is only the
 * shell around them: navigation, dialogs, sign-in/out, the assistant chat, settings, and the one
 * render pass that refreshes the chrome. (The earlier 8-sample-site prototype code was removed in Phase G.)
 *
 * Functions below are deliberately global: other scripts and inline handlers call them by name
 * (showToast, switchView, renderAll, logActivity, openPhase1Confirm, setChatMode, ...).
 */

const state = {
  view: "overview",
  isLoggedIn: false,
  userEmail: "",
  userName: "",
  settingsTab: "account",
  activity: [],
  chatHistory: [],
  chatMode: "owner"
};

// ==================== helpers ====================
// Persistence goes through the per-user storage adapter (js/core/storage.js): every key except the
// session identity is namespaced to the signed-in user.
function storeGet(key, fallback) { return US.storage.get(key, fallback); }
function storeSet(key, value) { US.storage.set(key, value); }
function storeRemove(key) { US.storage.remove(key); }
function htmlEscape(str) { return US.util.esc(str); }

function showToast(msg) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

function timeAgo(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  if (!isFinite(diff)) return "";
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return mins + "m ago";
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return hrs + "h ago";
  const days = Math.floor(hrs / 24);
  if (days < 30) return days + "d ago";
  return new Date(iso).toLocaleDateString();
}

// ==================== confirm dialog ====================
let phase1ConfirmHandler = null;
function openPhase1Confirm(title, message, onConfirm) {
  const modal = document.getElementById("phase1ConfirmModal");
  const titleEl = document.getElementById("phase1ConfirmTitle");
  const bodyEl = document.getElementById("phase1ConfirmMessage");
  if (!modal) { if (typeof onConfirm === "function") onConfirm(); return; }
  if (titleEl) titleEl.textContent = title;
  if (bodyEl) bodyEl.textContent = message;
  phase1ConfirmHandler = onConfirm;
  modal.classList.remove("hidden");
}
function closePhase1Confirm() {
  phase1ConfirmHandler = null;
  const m = document.getElementById("phase1ConfirmModal");
  if (m) m.classList.add("hidden");
}
function closeOnboarding() {
  const m = document.getElementById("onboardingModal");
  if (m) m.classList.add("hidden");
}
{
  const cancel = document.getElementById("phase1ConfirmCancel");
  const ok = document.getElementById("phase1ConfirmOk");
  if (cancel) cancel.addEventListener("click", closePhase1Confirm);
  if (ok) ok.addEventListener("click", () => {
    const handler = phase1ConfirmHandler;
    closePhase1Confirm();
    if (typeof handler === "function") handler();
  });
}

// ==================== activity feed ====================
function loadActivity() {
  try { const v = JSON.parse(storeGet("urbanActivity", "[]")); return Array.isArray(v) ? v : []; } catch (e) { return []; }
}
function logActivity(type, text) {
  state.activity.unshift({ kind: type, text: text, at: new Date().toISOString() });
  state.activity = state.activity.slice(0, 30);
  storeSet("urbanActivity", JSON.stringify(state.activity));
}
function renderRecentActivity() {
  const el = document.getElementById("recentActivityList");
  if (!el) return;
  if (!state.activity.length) {
    el.innerHTML = '<p class="ex-muted">Nothing yet. Save a site, log a visit or change a business and it will show up here.</p>';
    return;
  }
  const icons = { save: "★", compare: "⇄", profile: "⚙", chat: "💬", report: "⎙" };
  el.innerHTML = state.activity.slice(0, 6).map((a) => `
    <div class="act-row"><span class="act-ico" aria-hidden="true">${icons[a.kind] || "•"}</span><span class="act-text">${htmlEscape(a.text)}</span><span class="act-when">${timeAgo(a.at)}</span></div>`).join("");
}

// ==================== top bar context + counts + compare dock ====================
function updateTopContext() {
  const pill = document.getElementById("topContextSummary");
  const biz = US.business.get(US.business.getActiveId());
  const type = biz ? US.types.get(biz.typeId) : null;
  if (pill) {
    pill.textContent = biz
      ? `${biz.name} · ${type ? type.label : "Business"} · ${US.business.describeBudget(biz.budget)}`
      : "No business yet · create one to personalise everything";
  }
  const cmpBadge = document.getElementById("navCompareCount");
  const savedBadge = document.getElementById("navSavedCount");
  if (cmpBadge) cmpBadge.textContent = biz ? US.sites.getCompare(biz.id).length : 0;
  if (savedBadge) savedBadge.textContent = biz ? US.sites.list(biz.id).length : 0;

  const dock = document.getElementById("compareDock");
  const chips = document.getElementById("compareDockChips");
  if (!dock || !chips) return;
  const ids = biz ? US.sites.getCompare(biz.id) : [];
  if (ids.length > 0 && state.view !== "compare") {
    dock.classList.add("visible");
    chips.innerHTML = ids.map((id) => {
      const s = US.sites.get(id);
      return s ? `<span class="dock-chip">${htmlEscape(s.name)} <button type="button" onclick="removeFromDock('${s.id}')" title="Remove" aria-label="Remove ${htmlEscape(s.name)} from comparison">×</button></span>` : "";
    }).join("");
  } else {
    dock.classList.remove("visible");
  }
}
function removeFromDock(id) { US.sites.toggleCompare(id); renderAll(); if (US.ui.explore) US.ui.explore.refresh(); }

// ==================== navigation ====================
const VIEW_LABELS = {
  overview: "Dashboard", explore: "Explore & Map", compare: "Compare Sites", saved: "Saved sites", copilot: "Assistant",
  analytics: "Analytics", settings: "Settings", businesses: "My Businesses", business: "Business workspace",
  ideas: "Ideas & Gaps", listings: "Community listings", plans: "Plans & billing", admin: "Admin console"
};
const VIEWS = new Set(Object.keys(VIEW_LABELS));

function switchView(viewName, options) {
  const normalized = VIEWS.has(viewName) ? viewName : "overview";
  const settings = options || {};
  state.view = normalized;
  storeSet("urbanView", normalized);

  document.querySelectorAll(".app-view").forEach((view) => view.classList.add("hidden"));
  // Leaving for another view dismisses the full-screen welcome overlay (z-index 101), which would trap clicks.
  const welcome = document.getElementById("welcomeScreen");
  if (welcome) welcome.classList.add("hidden");
  const target = document.getElementById(normalized === "businesses" ? "businessesScreen" : "view-" + normalized);
  if (target) target.classList.remove("hidden");

  document.querySelectorAll(".nav-item[data-nav]").forEach((item) => {
    const active = item.dataset.nav === normalized;
    item.classList.toggle("active", active);
    if (active) item.setAttribute("aria-current", "page"); else item.removeAttribute("aria-current");
  });
  updateTopContext();
  try { document.dispatchEvent(new CustomEvent("us:view", { detail: { view: normalized } })); } catch (e) { /* old browser */ }
  if (!settings.historyOnly) { try { history.pushState({ view: normalized }, "", "#view-" + normalized); } catch (e) { /* file:// quirks */ } }

  const announcer = document.getElementById("viewAnnouncer");
  if (announcer) announcer.textContent = "Opened " + (VIEW_LABELS[normalized] || normalized);
  const sidebar = document.getElementById("sidebar");
  if (sidebar && sidebar.classList.contains("open")) toggleSidebar();
  if (!settings.skipFocus) {
    window.requestAnimationFrame(() => {
      const heading = target && target.querySelector("h1, h2");
      if (heading) {
        if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
        heading.focus({ preventScroll: true });
        target.scrollIntoView({ block: "start", behavior: "smooth" });
      }
    });
  }
}
window.switchView = switchView;

// One delegated handler: buttons created later by the screens work too.
document.addEventListener("click", (event) => {
  const el = event.target.closest ? event.target.closest("[data-nav]") : null;
  if (!el) return;
  if (el.tagName === "A") event.preventDefault();
  switchView(el.dataset.nav);
});
function viewFromHash() { const m = String(location.hash).match(/^#(?:view-|)([a-z-]+)$/); return m && VIEWS.has(m[1]) ? m[1] : null; }
window.addEventListener("popstate", () => switchView(viewFromHash() || storeGet("urbanView", "overview"), { historyOnly: true }));
window.addEventListener("hashchange", () => { const v = viewFromHash(); if (v) switchView(v, { historyOnly: true }); });

// ==================== sidebar, search, dialogs (accessibility) ====================
function toggleSidebar() {
  const sidebar = document.getElementById("sidebar");
  if (!sidebar) return;
  const open = sidebar.classList.toggle("open");
  document.querySelectorAll("#mobileMenuBtn").forEach((btn) => btn.setAttribute("aria-expanded", String(open)));
  if (open) { const first = sidebar.querySelector(".nav-item"); if (first) first.focus(); }
}
{
  const menu = document.getElementById("mobileMenuBtn");
  if (menu) menu.addEventListener("click", toggleSidebar);
  const toggle = document.getElementById("searchToggleBtn"), input = document.getElementById("globalSearchInput");
  if (toggle) toggle.addEventListener("click", () => {
    const wrap = document.getElementById("topSearch");
    const expanded = wrap ? wrap.classList.toggle("expanded") : false;
    toggle.setAttribute("aria-expanded", String(expanded));
    if (expanded && input) input.focus();
  });
  // The top search finds places and opens them in Explore.
  if (input) input.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || !input.value.trim()) return;
    e.preventDefault();
    if (US.ui.explore) US.ui.explore.search(input.value.trim());
    input.value = "";
  });
  const pill = document.getElementById("activeContextPill");
  if (pill) pill.addEventListener("click", () => {
    const id = US.business.getActiveId();
    if (id) US.ui.businesses.openWorkspace(id, "brief"); else openWizard();
  });
}

// Every dialog gets role=dialog, closes on Escape and backdrop click, and traps Tab focus.
const MODAL_DISMISS = {
  authModal: "closeAuth", signUpModal: "closeAuth", onboardingModal: "closeOnboarding",
  usModal: "closeUsModal", phase1ConfirmModal: "closePhase1Confirm"
};
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
function openModalElement() {
  const ids = Object.keys(MODAL_DISMISS);
  for (let i = ids.length - 1; i >= 0; i--) { const el = document.getElementById(ids[i]); if (el && !el.classList.contains("hidden")) return el; }
  return null;
}
function dismissModal(id) {
  const fn = MODAL_DISMISS[id];
  if (fn && typeof window[fn] === "function") window[fn](); else { const el = document.getElementById(id); if (el) el.classList.add("hidden"); }
}
Object.keys(MODAL_DISMISS).forEach((id) => {
  const el = document.getElementById(id);
  if (!el) return;
  if (!el.getAttribute("role")) el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.addEventListener("mousedown", (e) => { if (e.target === el) dismissModal(el.id); });   // backdrop only, never the card
});
document.addEventListener("keydown", (e) => {
  const modal = openModalElement();
  if (!modal) {
    if (e.key === "Escape") { const sb = document.getElementById("sidebar"); if (sb && sb.classList.contains("open")) toggleSidebar(); }
    return;
  }
  if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); dismissModal(modal.id); return; }
  if (e.key === "Tab") {
    const nodes = Array.from(modal.querySelectorAll(FOCUSABLE)).filter((n) => n.offsetParent !== null || n === document.activeElement);
    if (!nodes.length) return;
    const first = nodes[0], last = nodes[nodes.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    else if (!modal.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
  }
});

// ==================== assistant chat ====================
function getChatMode() { return state.chatMode === "preowner" ? "preowner" : "owner"; }
function persistChat() { storeSet("urbanChat", JSON.stringify({ mode: state.chatMode, history: state.chatHistory })); }
function chatContext() {
  return { business: US.business.get(US.business.getActiveId()), selectedSiteId: US.ui.explore ? US.ui.explore.currentSiteId() : null, mode: getChatMode() === "preowner" ? "ideas" : "owner" };
}
function chatHistoryHTML(log) {
  return log.map((m) => `
    <div class="chat-message ${m.role === "user" ? "user" : ""}">
      <div class="chat-bubble">
        ${htmlEscape(m.text).replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>")}
        ${m.chips ? `<div class="chat-evidence">${m.chips.map((c) => `<span class="evidence-chip">${htmlEscape(c)}</span>`).join("")}</div>` : ""}
      </div>
    </div>`).join("");
}
function syncChatModeControls() {
  const mode = getChatMode();
  document.querySelectorAll(".chat-mode-toggle").forEach((b) => { b.textContent = mode === "preowner" ? "Mode: Ideas (no business needed)" : "Mode: Business owner"; });
  document.querySelectorAll(".chat-sug-owner").forEach((el) => el.classList.toggle("hidden", mode === "preowner"));
  document.querySelectorAll(".chat-sug-preowner").forEach((el) => el.classList.toggle("hidden", mode !== "preowner"));
}
function renderChat() {
  if (!state.chatHistory.length) {
    const ctx = chatContext(), w = US.advisor.welcome(ctx.mode, ctx);
    state.chatHistory.push({ role: "ai", text: w.text, chips: w.chips });
  }
  const biz = US.business.get(US.business.getActiveId());
  const badge = document.getElementById("chatContextBadge");
  if (badge) badge.textContent = getChatMode() === "preowner" ? "Focus: ideas, no business needed" : `Focus: ${biz ? biz.name : "no business yet"}`;
  const body = document.getElementById("chatMessages");
  if (body) { body.innerHTML = chatHistoryHTML(state.chatHistory); body.scrollTop = body.scrollHeight; }
  syncChatModeControls();
}
function sendUserMessage(text) {
  const trimmed = String(text || "").trim();
  if (!trimmed) return;
  state.chatHistory.push({ role: "user", text: trimmed });
  const reply = US.advisor.reply(trimmed, chatContext());
  state.chatHistory.push({ role: "ai", text: reply.text, chips: reply.chips });
  persistChat();
  renderChat();
}
function setChatMode(mode) {
  state.chatMode = mode === "preowner" ? "preowner" : "owner";
  state.chatHistory = [];
  persistChat();
  renderChat();
  showToast(state.chatMode === "preowner" ? "Assistant: ideas mode, no business needed" : "Assistant: business-owner mode");
}
function resetChat() { state.chatHistory = []; persistChat(); renderChat(); showToast("Conversation reset"); }
{
  const send = document.getElementById("sendChatBtn"), input = document.getElementById("chatInput");
  if (send && input) send.addEventListener("click", () => { sendUserMessage(input.value); input.value = ""; });
  if (input) input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendUserMessage(input.value); input.value = ""; } });
  document.querySelectorAll(".chat-sug-owner button, .chat-sug-preowner button").forEach((b) => b.addEventListener("click", () => sendUserMessage(b.dataset.prompt)));
  const reset = document.getElementById("resetChatBtn");
  if (reset) reset.addEventListener("click", resetChat);
  const toggle = document.getElementById("chatModeToggle");
  if (toggle) toggle.addEventListener("click", () => setChatMode(getChatMode() === "owner" ? "preowner" : "owner"));
}

// ==================== settings ====================
function renderSettings() {
  const emailEl = document.getElementById("settingsEmail"), nameEl = document.getElementById("settingsName");
  if (emailEl) emailEl.value = state.userEmail || "";
  if (nameEl && document.activeElement !== nameEl) nameEl.value = state.userName || "";
  document.querySelectorAll("#settingsTabs .choice").forEach((b) => b.classList.toggle("active", b.dataset.stab === state.settingsTab));
  ["account", "plan", "data"].forEach((t) => { const el = document.getElementById("settings-" + t); if (el) el.classList.toggle("hidden", state.settingsTab !== t); });
  const list = document.getElementById("settingsBusinessList");
  if (list) {
    const businesses = US.business.list(), activeId = US.business.getActiveId();
    list.innerHTML = !businesses.length ? '<p class="ex-muted">No business profiles yet.</p>' : businesses.map((b) => {
      const t = US.types.get(b.typeId);
      return `<div class="set-biz"><div><strong>${htmlEscape(b.name)}</strong><div class="ex-muted">${htmlEscape(t ? t.label : "")} · ${htmlEscape(US.business.describeBudget(b.budget))}${b.id === activeId ? " · Active" : ""}</div></div>
        <div class="biz-actions"><button type="button" class="btn btn-soft btn-sm" data-biz-action="open" data-id="${htmlEscape(b.id)}">Open</button><button type="button" class="btn btn-sm danger" data-biz-action="remove" data-id="${htmlEscape(b.id)}">Remove</button></div></div>`;
    }).join("");
  }
}
{
  document.querySelectorAll("#settingsTabs .choice").forEach((b) => b.addEventListener("click", () => { state.settingsTab = b.dataset.stab; renderSettings(); }));
  const save = document.getElementById("saveAccountBtn");
  if (save) save.addEventListener("click", () => {
    const name = (document.getElementById("settingsName").value || "").trim();
    if (name.length < 2) { showToast("Enter a display name (at least 2 characters)."); return; }
    state.userName = name; storeSet("userName", name);
    updateAccountActionLabel(); logActivity("profile", "Updated account display name"); renderAll(); showToast("Account details saved");
  });
  const out = document.getElementById("settingsSignOutBtn");
  if (out) out.addEventListener("click", () => signOut());
  const add = document.getElementById("settingsAddBusinessBtn");
  if (add) add.addEventListener("click", () => openWizard());
}

// ==================== sign in / sign up / out ====================
const authModal = document.getElementById("authModal"), signUpModal = document.getElementById("signUpModal");
const signOutBtn = document.getElementById("signOutBtn");
const signInSubmit = document.getElementById("signInSubmit"), signUpSubmit = document.getElementById("signUpSubmit");
const authEmail = document.getElementById("authEmail"), authPassword = document.getElementById("authPassword");

function openSignIn() {
  if (signUpModal) signUpModal.classList.add("hidden");
  if (authModal) authModal.classList.remove("hidden");
  setTimeout(() => { if (authEmail) authEmail.focus(); }, 60);
}
function openSignUp() {
  const typed = authEmail ? authEmail.value.trim() : "", up = document.getElementById("signUpEmail");
  if (up && typed && !up.value) up.value = typed;
  if (authModal) authModal.classList.add("hidden");
  if (signUpModal) signUpModal.classList.remove("hidden");
}
function closeAuth() {
  if (authModal) authModal.classList.add("hidden");
  if (signUpModal) signUpModal.classList.add("hidden");
}
function updateAccountActionLabel() {
  if (!signOutBtn) return;
  const label = state.isLoggedIn ? "Sign out" : "Sign in";
  signOutBtn.setAttribute("aria-label", label);
  signOutBtn.title = label;
  const nameEl = document.querySelector(".user-chip .user-name"), roleEl = document.querySelector(".user-chip .user-role");
  if (state.isLoggedIn) {
    signOutBtn.textContent = String(state.userName || state.userEmail).trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join("") || "U";
    if (nameEl) nameEl.textContent = state.userName || state.userEmail;
    if (roleEl) roleEl.textContent = US.plans.current().plan.name + " plan";
    if (US.ui.admin) US.ui.admin.syncNav();
  } else {
    signOutBtn.textContent = "?";
    if (nameEl) nameEl.textContent = "Not signed in";
    if (roleEl) roleEl.textContent = "Sign in to save your work";
  }
}
function showWelcome(message) {
  closeAuth();
  updateAccountActionLabel();
  const welcome = document.getElementById("welcomeScreen");
  if (welcome) welcome.classList.remove("hidden");
  showToast(message);
  renderAll();
}
// Identity changes reload the page so in-memory state is rebuilt from this user's namespace only.
function signOut() {
  storeRemove("userEmail");
  storeRemove("userName");
  US.flash.set("toast", "Signed out successfully.");
  location.reload();
}
function enterSession(result, welcomeText) {
  storeSet("userEmail", result.email);
  storeSet("userName", result.name);
  US.storage.accounts.touch(result.email);
  US.flash.set("welcome", welcomeText);
  location.reload();
}
const AUTH_FIELDS_IN = { email: "authEmail", password: "authPassword" };
const AUTH_FIELDS_UP = { name: "signUpName", email: "signUpEmail", password: "signUpPassword", confirm: "signUpConfirm" };
let authBusy = false;
function setAuthError(boxId, message, fields, focusId) {
  const box = document.getElementById(boxId);
  if (box) { box.textContent = message || ""; box.hidden = !message; }
  Object.keys(fields).forEach((k) => { const input = document.getElementById(fields[k]); if (input) input.setAttribute("aria-invalid", "false"); });
  if (message && focusId) { const bad = document.getElementById(focusId); if (bad) { bad.setAttribute("aria-invalid", "true"); bad.focus(); } }
}
async function submitSignIn() {
  if (authBusy) return;
  authBusy = true; signInSubmit.disabled = true;
  setAuthError("signInError", "", AUTH_FIELDS_IN);
  try {
    const r = await US.auth.login({ email: authEmail.value, password: authPassword.value });
    if (!r.ok) { setAuthError("signInError", r.error, AUTH_FIELDS_IN, AUTH_FIELDS_IN[r.field] || "authEmail"); return; }
    enterSession(r, "Welcome back, " + r.name + "!");
  } catch (e) { setAuthError("signInError", "Something went wrong signing in. Please try again.", AUTH_FIELDS_IN); }
  finally { authBusy = false; signInSubmit.disabled = false; }
}
async function submitSignUp() {
  if (authBusy) return;
  authBusy = true; signUpSubmit.disabled = true;
  setAuthError("signUpError", "", AUTH_FIELDS_UP);
  try {
    const g = (id) => document.getElementById(id).value;
    const r = await US.auth.register({ name: g("signUpName"), email: g("signUpEmail"), password: g("signUpPassword"), confirm: g("signUpConfirm") });
    if (!r.ok) { setAuthError("signUpError", r.error, AUTH_FIELDS_UP, AUTH_FIELDS_UP[r.field] || "signUpEmail"); return; }
    enterSession(r, "Account created. Welcome, " + r.name + "!");
  } catch (e) { setAuthError("signUpError", "Something went wrong creating the account. Please try again.", AUTH_FIELDS_UP); }
  finally { authBusy = false; signUpSubmit.disabled = false; }
}
{
  const bind = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener("click", fn); };
  bind("authClose", closeAuth); bind("signUpClose", closeAuth);
  bind("showSignUp", (e) => { e.preventDefault(); openSignUp(); });
  bind("showSignIn", (e) => { e.preventDefault(); openSignIn(); });
  bind("forgotPasswordLink", (e) => { e.preventDefault(); showToast("Password reset needs an email service, which this prototype does not have. Create a new account with a different email if you are locked out."); });
  if (signInSubmit) signInSubmit.addEventListener("click", submitSignIn);
  if (signUpSubmit) signUpSubmit.addEventListener("click", submitSignUp);
  if (signOutBtn) signOutBtn.addEventListener("click", () => { if (state.isLoggedIn) signOut(); else openSignIn(); });
  [["authEmail", "signInSubmit"], ["authPassword", "signInSubmit"], ["signUpName", "signUpSubmit"], ["signUpEmail", "signUpSubmit"], ["signUpPassword", "signUpSubmit"], ["signUpConfirm", "signUpSubmit"]].forEach(([input, submit]) => {
    const i = document.getElementById(input), s = document.getElementById(submit);
    if (i && s) i.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); s.click(); } });
  });
  // welcome screen + entry points to the business wizard
  bind("getStartedBtn", () => openWizard());
  bind("welcomeExploreBtn", () => switchView("explore"));
  ["gsStep1", "gsStep2", "gsStep3"].forEach((id, i) => bind(id, () => { document.getElementById("welcomeScreen").classList.add("hidden"); if (i === 0) openWizard(); else switchView(i === 1 ? "explore" : "saved"); }));
  bind("openWizardSidebarBtn", () => openWizard());
  bind("openWizardHeaderBtn", () => openWizard());
}

// ==================== one render pass ====================
function renderAll() {
  updateTopContext();
  if (US.ui.businesses) US.ui.businesses.render();
  if (US.ui.sites) US.ui.sites.renderDash();
  if (US.ui.manage) US.ui.manage.renderDue();
  if (US.ui.area) US.ui.area.renderDash();
  renderRecentActivity();
  renderChat();
  renderSettings();
}

// ==================== startup ====================
{
  US.business.migrateLegacy();
  state.activity = loadActivity();
  try {
    const chat = JSON.parse(storeGet("urbanChat", "null"));
    if (chat && Array.isArray(chat.history) && chat.history.length) { state.chatHistory = chat.history; state.chatMode = chat.mode === "preowner" ? "preowner" : "owner"; }
  } catch (e) { /* ignore a corrupt transcript */ }

  const email = storeGet("userEmail", null);
  if (email) {
    state.isLoggedIn = true; state.userEmail = email; state.userName = storeGet("userName", null) || email.split("@")[0];
    if (authModal) authModal.classList.add("hidden");
  }
  updateAccountActionLabel();
  switchView(viewFromHash() || storeGet("urbanView", "overview"), { historyOnly: true, skipFocus: true });
  renderAll();

  const flashWelcome = US.flash.take("welcome"), flashToast = US.flash.take("toast");
  if (state.isLoggedIn) {
    if (flashWelcome) showWelcome(flashWelcome); else if (flashToast) showToast(flashToast);
  } else {
    openSignIn();
    if (flashToast) showToast(flashToast);
  }
}
