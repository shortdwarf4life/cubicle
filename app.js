import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";
import { LANGS, pickLang, text } from "./strings.js?v=10";

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const $ = (id) => document.getElementById(id);
const view = $("view");
const HOME = location.origin + location.pathname;
const COLORS = { yellow: "var(--n-yellow)", pink: "var(--n-pink)", green: "var(--n-yellow)", blue: "var(--n-blue)", orange: "var(--n-orange)" };
// The colour of a note is how urgent it is, most urgent first. Older green notes count as normal
const URGENCY = { pink: "urgent", orange: "soon", yellow: "normal", blue: "low" };
const urgency = (n) => URGENCY[n.color] || "normal";
const rank = (n) => Object.values(URGENCY).indexOf(urgency(n));
const S = { me: null, profiles: {}, groups: [], members: [], notes: [], memos: {} };
const ui = { view: "desk", groupId: null, memberId: null, kind: "note", color: "yellow" };

/* ---------- helpers ---------- */
let lang = pickLang();
const t = (key, v) => text(lang, key, v);
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} },
};
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const tilt = (id) => { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) | 0; return ((Math.abs(h) % 9) - 4) * 0.7; };
const rel = (n, unit) => new Intl.RelativeTimeFormat(lang, { numeric: "auto", style: "short" }).format(n, unit);
function ago(ts) {
  const m = Math.round((new Date(ts) - Date.now()) / 60000);
  if (m > -60) return rel(Math.min(m, 0), "minute");
  return m > -1440 ? rel(Math.round(m / 60), "hour") : rel(Math.round(m / 1440), "day");
}
function daysLeft(d) { const n = new Date(); n.setHours(0, 0, 0, 0); return Math.round((new Date(d + "T00:00:00") - n) / 86400000); }
function dueText(d) {
  if (!d) return "";
  const n = daysLeft(d);
  if (n < 0) return t("late");
  return t("due", { x: n < 2 ? rel(n, "day") : new Date(d + "T00:00:00").toLocaleDateString(lang, n < 7 ? { weekday: "short" } : { month: "short", day: "numeric" }) });
}
let toastT;
function toast(msg) { const el = $("toast"); el.textContent = msg; el.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("show"), 2800); }
function fail(error) { console.error("Cubicle:", error); toast(t("err")); }
// Notes that still need attention, and the three answers a person can give
const isOpen = (n) => n.status === "open" || n.status === "doing";
const STATUS = { doing: "doing", done: "doneB", declined: "declined" };
const urgTag = (n) => (n.from_user === n.to_user && urgency(n) === "normal" ? "" : `<span class="urg urg-${urgency(n)}">${t(urgency(n))}</span>`);
const wasEdited = (n) => n.edited_at && n.from_user !== n.to_user;
const editTag = (n) => (wasEdited(n) ? `<span class="edited">${t("edited")}</span>` : "");
const statusTag = (n) => (STATUS[n.status] ? `<span class="st st-${n.status}">${t(STATUS[n.status])}</span>` : "");
const level = (n) => (n <= 2 ? "free" : n <= 5 ? "busy" : "buried");
const chip = (n) => `<span class="chip ${level(n)}"><i></i>${t(level(n))} &middot; ${t("toDo", { n })}</span>`;
const profile = (id) => S.profiles[id]?.name ?? t("someone");
const nameOf = (id) => (id === S.me?.id ? t("you") : profile(id));
const groupOf = (id) => S.groups.find((g) => g.id === id);
const membersOf = (gid) => S.members.filter((m) => m.group_id === gid);
const matesOf = (gid) => membersOf(gid).filter((m) => m.user_id !== S.me.id);
const hasMates = () => S.groups.some((g) => matesOf(g.id).length);

// Risky buttons ask for a second tap
function armed(btn) {
  if (btn.dataset.armed) return true;
  const label = btn.textContent;
  btn.dataset.armed = "1"; btn.textContent = t("again"); btn.classList.add("danger");
  setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = label; btn.classList.remove("danger"); } }, 3500);
  return false;
}

/* ---------- invites ---------- */
const codeInUrl = new URLSearchParams(location.search).get("join");
if (codeInUrl) {
  if (/^[a-z0-9]{6}$/i.test(codeInUrl)) store.set("cubicle-invite", codeInUrl.toUpperCase());
  history.replaceState(null, "", location.pathname + location.hash);
}
let invite = store.get("cubicle-invite") || (codeInUrl && /^[a-z0-9]{6}$/i.test(codeInUrl) ? codeInUrl.toUpperCase() : null);
function clearInvite() { invite = null; store.set("cubicle-invite", null); }

async function joinGroup(code) {
  const { data, error } = await sb.rpc("join_group", { p_code: code });
  if (error) { if (String(error.message).includes("No group")) { clearInvite(); render(); return toast(t("badCode")); } return fail(error); }
  clearInvite(); toast(t("joined", { x: data.name })); await loadAll(); openGroup(data.id);
}
async function shareInvite(g) {
  const url = HOME + "?join=" + g.invite_code, msg = t("invText", { x: g.name });
  if (navigator.share && matchMedia("(pointer:coarse)").matches) {
    try { await navigator.share({ text: msg, url }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  try { await navigator.clipboard.writeText(msg + " " + url); toast(t("copied")); } catch { toast(url); }
}

/* ---------- data ---------- */
async function loadAll() {
  const [p, g, m, n, memo] = await Promise.all([
    sb.from("profiles").select("id,name"),
    sb.from("groups").select("id,name,invite_code,created_by"),
    sb.from("group_members").select("group_id,user_id,role"),
    sb.from("notes").select("*").order("created_at", { ascending: false }).limit(800),
    sb.from("note_memos").select("note_id,body"),
  ]);
  const error = p.error || g.error || m.error || n.error || memo.error;
  if (error) return fail(error);
  S.profiles = Object.fromEntries(p.data.map((x) => [x.id, x]));
  announce(n.data);
  S.groups = g.data; S.members = m.data; S.notes = n.data;
  S.memos = Object.fromEntries(memo.data.map((x) => [x.note_id, x.body]));
  if (memoDraft) S.memos[memoDraft.id] = memoDraft.body;
  render();
}
let reloadT;
const reload = () => { clearTimeout(reloadT); reloadT = setTimeout(loadAll, 400); };
document.addEventListener("visibilitychange", () => { if (!document.hidden && S.me) reload(); });

/* ---------- pages ---------- */
function paint(html) {
  // Keep what someone is typing when a new note arrives
  const kept = [...view.querySelectorAll("input")].map((i) => [i.id, i.value]), focus = document.activeElement?.id;
  view.innerHTML = html;
  for (const [id, v] of kept) if ($(id)) $(id).value = v;
  if (kept.some(([id]) => id === focus)) $(focus)?.focus();
}
function render() { draw(); syncDesktop(); }
function draw() {
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-t]").forEach((e) => { e.textContent = t(e.dataset.t); });
  if (!S.me) return;
  $("tab-desk").setAttribute("aria-current", ui.view === "desk" ? "page" : "false");
  if (ui.view === "group" && groupOf(ui.groupId)) return renderGroup(groupOf(ui.groupId));
  if (ui.view === "member" && groupOf(ui.groupId)) return renderDesk(ui.memberId, ui.groupId);
  if (ui.view === "desk") return renderDesk(S.me.id, null);
  if (ui.view === "groups") return renderGroups();
  ui.view = "desk"; renderDesk(S.me.id, null);
}
function go(v, groupId = null, memberId = null) { Object.assign(ui, { view: v, groupId, memberId }); render(); window.scrollTo(0, 0); }
const openGroup = (id) => go("group", id);
const openGroups = () => (S.groups.length === 1 ? openGroup(S.groups[0].id) : go("groups"));

function renderSignedOut() {
  $("nav").hidden = true; $("signout").hidden = true;
  view.innerHTML = `<section class="hero"><h1>${t("heroH")}</h1><p>${invite ? `<b>${t("heroInv")}</b>` : t("heroP")}</p>
    <div class="note" style="background:var(--n-yellow);transform:rotate(-3deg)"><span>${t("heroNote")}</span><span class="from">${t("from", { x: "Priya" })}</span></div>
    <button class="google" type="button" data-act="signin">${t("signin")}</button></section>`;
}
function inviteCard() {
  return invite ? `<section class="card invite"><h3>${t("invH")}</h3><p>${t("invP")}</p><div class="row start"><button type="button" class="btn primary" data-act="accept">${t("join")}</button><button type="button" class="btn" data-act="decline">${t("no")}</button></div></section>` : "";
}
function welcome() {
  if (invite || store.get("cubicle-welcome") === "off") return "";
  const steps = [
    ["w1", hasMates(), "invite"],
    ["w2", S.notes.some((n) => n.from_user === S.me.id && n.to_user !== S.me.id), "compose"],
    ["w3", S.notes.some((n) => n.to_user === S.me.id && n.status !== "open"), null],
  ];
  if (steps.every((s) => s[1])) return "";
  const next = steps.findIndex((s) => !s[1]);
  return `<section class="card welcome"><h3>${t("w0")}</h3><ol>${steps.map(([k, ok, act], i) => `<li class="${ok ? "ok" : i === next ? "next" : ""}"><span>${t(k)}${i === next && !act ? `<small>${t("w3h")}</small>` : ""}</span>${i === next && act ? `<button type="button" class="btn primary" data-act="${act}">${t("start")}</button>` : ""}</li>`).join("")}</ol>
    <button type="button" class="link" data-act="hide-welcome">${t("hide")}</button></section>`;
}
const quote = (n) => (n.reply_to_text ? `<span class="quote">${esc(t("re", { x: nameOf(n.reply_to_from) }))}: &ldquo;${esc(n.reply_to_text)}&rdquo;</span>` : "");
const memoLine = (n) => (S.memos[n.id] ? `<span class="memo">${t("memo")}: ${esc(S.memos[n.id])}</span>` : "");
const byline = (n) => (n.from_user === n.to_user ? t("mine") : esc(t("from", { x: nameOf(n.from_user) })));
const noteCard = (n) => `<button type="button" class="note" data-open="${n.id}" style="background:${COLORS[n.color] || COLORS.yellow};transform:rotate(${tilt(n.id)}deg)"><span><span class="tags">${urgTag(n)}${statusTag(n)}${editTag(n)}</span>${quote(n)}${esc(n.body)}${memoLine(n)}</span>
  <span class="from">${n.due ? `<span class="due-tag">${dueText(n.due)}</span> &middot; ` : ""}${byline(n)}</span></button>`;
const docCard = (n) => `<button type="button" class="doc" data-open="${n.id}" style="border-left:9px solid ${COLORS[n.color]}"><span class="title">${esc(n.title)}</span><span class="due">${dueText(n.due)}</span><span class="meta">${urgTag(n)} ${statusTag(n)} ${editTag(n)} ${byline(n)} &middot; ${ago(n.created_at)}</span>${memoLine(n)}</button>`;
// Most urgent first. Inside each urgency, freshly edited notes come first, then the nearest due date
const byDue = (a, b) => rank(a) - rank(b) || new Date(b.edited_at || 0) - new Date(a.edited_at || 0) || (a.due || "9999").localeCompare(b.due || "9999") || new Date(b.created_at) - new Date(a.created_at);

// The groups you are in, shown on your desk so each one is a single tap away
function groupRow() {
  const tiles = S.groups.map((g) => {
    const n = S.notes.filter((x) => x.group_id === g.id && x.to_user === S.me.id && isOpen(x)).length;
    return `<button type="button" class="g-tile" data-group="${g.id}"><b>${esc(g.name)}</b><span>${t("people", { n: membersOf(g.id).length })}</span>${n ? `<em aria-label="${t("toDo", { n })}">${n}</em>` : ""}</button>`;
  }).join("");
  return `<section class="my-groups" aria-label="${t("myG")}"><h2>${t("myG")}</h2><div class="g-row">${tiles}<button type="button" class="g-tile g-new" data-act="groups"><b>+</b><span>${t("mkjn")}</span></button></div></section>`;
}
function renderDesk(uid, gid) {
  const mine = uid === S.me.id;
  const notes = S.notes.filter((n) => n.to_user === uid && (!gid || n.group_id === gid));
  const open = notes.filter(isOpen).sort(byDue);
  const quick = open.filter((n) => n.kind === "note"), big = open.filter((n) => n.kind === "doc");
  const done = notes.filter((n) => !isOpen(n)).sort((a, b) => new Date(b.done_at || 0) - new Date(a.done_at || 0)).slice(0, 30);
  const late = open.filter((n) => n.due && daysLeft(n.due) < 0).length;
  const who = esc(profile(uid));
  paint(`${mine ? inviteCard() + welcome() : `<button class="back" type="button" data-act="back-group">&larr; ${t("back")}</button>`}
    <div class="plate"><h1 class="nameplate">${mine ? t("desk") : t("deskOf", { x: who })}</h1><div class="load">${chip(open.length)}${late ? `<span class="chip buried"><i></i>${t("overdue", { n: late })}</span>` : ""}</div></div>
    ${mine ? groupRow() + `<form class="inline quick" id="quick"><input type="text" id="q-text" maxlength="200" placeholder="${t("addPh")}" aria-label="${t("addPh")}"><button class="btn primary" type="submit">${t("add")}</button></form>`
      : `<div class="row start pad"><button type="button" class="btn primary" data-act="send-here">${t("sendTo", { x: who })}</button></div>`}
    <section class="wall"><div class="notes">${quick.map(noteCard).join("") || `<p class="empty">${mine ? (big.length ? "" : t("clear")) : t("clearO")}</p>`}</div></section>
    <section class="desk">${big.length ? `<h3>${t("tray")}</h3><div class="tray">${big.map(docCard).join("")}</div>` : ""}</section>
    ${mine ? `<details class="drawer"><summary><span>${t("finished")}</span><span>${done.length}</span></summary><ul class="filed">${done.map((n) => `<li><button type="button" data-open="${n.id}"><span>${esc(n.title || n.body)}</span>${statusTag(n)}</button></li>`).join("") || `<li class="nil">${t("none")}</li>`}</ul></details>` : ""}`);
}
function renderGroups() {
  paint(`${inviteCard()}<button class="back" type="button" data-act="home">&larr; ${t("desk")}</button><h1 class="section-h">${t("mkjn")}</h1><p class="sub">${t("grpP")}</p>
    <section class="card"><h3>${t("mkH")}</h3><form class="inline" id="new-group"><input type="text" id="g-name" maxlength="60" placeholder="${t("mkPh")}" aria-label="${t("mkH")}"><button class="btn primary" type="submit">${t("create")}</button></form></section>
    <section class="card"><h3>${t("jnH")}</h3><form class="inline" id="join-group"><input type="text" id="g-code" maxlength="6" placeholder="${t("jnPh")}" aria-label="${t("jnH")}" autocapitalize="characters" autocomplete="off"><button class="btn" type="submit">${t("join")}</button></form></section>`);
}
function renderGroup(g) {
  const mem = membersOf(g.id).sort((a, b) => (a.user_id === S.me.id) - (b.user_id === S.me.id));
  const feed = S.notes.filter((n) => n.group_id === g.id).slice(0, 12);
  paint(`<button class="back" type="button" data-act="home">&larr; ${t("desk")}</button><h1 class="section-h">${esc(g.name)}</h1>
    <p class="sub">${mem.length > 1 ? t("tapDesk") : t("alone")}</p>
    <div class="floor">${mem.map((m) => { const n = S.notes.filter((x) => x.group_id === g.id && x.to_user === m.user_id && isOpen(x)).length;
      return `<button type="button" class="cube" data-member="${m.user_id}"><span class="who">${esc(nameOf(m.user_id))}</span><span class="pile" aria-hidden="true">${`<span class="sheet"></span>`.repeat(Math.min(n, 9))}</span>${chip(n)}</button>`; }).join("")}</div>
    <section class="card"><button type="button" class="btn primary wide" data-act="share">${t("invite")}</button><p class="codeline">${t("orCode")} <span class="code">${esc(g.invite_code)}</span></p></section>
    <h2 class="section-h gap">${t("recent")}</h2><div class="feed">${feed.map((n) => `<button type="button" class="feed-item" data-open="${n.id}"><span class="mini" style="background:${COLORS[n.color]}"></span><span><b>${esc(nameOf(n.from_user))} &rarr; ${esc(nameOf(n.to_user))}</b><span class="t">${esc(n.title || n.body)}</span><span class="m">${ago(n.created_at)}</span>${urgTag(n)} ${statusTag(n)} ${editTag(n)}</span></button>`).join("") || `<p class="sub flat">${t("noNotes")}</p>`}</div>
    <div class="foot"><span>${t("seen")}</span><button type="button" data-act="leave">${t("leave")}</button></div>`);
}

/* ---------- private memo on a note (saved in its own table that only you can read) ---------- */
let memoDraft = null, memoT;
function typeMemo(id, value) {
  memoDraft = { id, body: value.trim() }; $("memo-state").textContent = "";
  clearTimeout(memoT); memoT = setTimeout(saveMemo, 800);
}
async function saveMemo() {
  clearTimeout(memoT);
  const d = memoDraft; if (!d) return;
  const { error } = d.body
    ? await sb.from("note_memos").upsert({ note_id: d.id, user_id: S.me.id, body: d.body })
    : await sb.from("note_memos").delete().eq("note_id", d.id).eq("user_id", S.me.id);
  if (error) return fail(error);
  if (memoDraft === d) memoDraft = null;
  S.memos[d.id] = d.body; render();
  if ($("memo-state") && $("detail-body").dataset.id === d.id && !memoDraft) $("memo-state").textContent = t("saved");
}
document.addEventListener("visibilitychange", () => { if (document.hidden) saveMemo(); });

/* ---------- desktop app: install, alerts, and a small window that stays on top ---------- */
let pip = null, seen = null;
addEventListener("appinstalled", () => { window.cubicleInstall = null; toast(t("installed")); });
// Use the browser's own install box when it offers one, otherwise show the steps
async function install() {
  const offer = window.cubicleInstall;
  if (offer) { window.cubicleInstall = null; await offer.prompt(); return; }
  const ua = navigator.userAgent, touch = navigator.maxTouchPoints > 1;
  const how = /iPhone|iPad/.test(ua) || (/Macintosh/.test(ua) && touch) ? "howIos" : /Android/.test(ua) ? "howAndroid" : /Edg\//.test(ua) ? "howEdge"
    : /Chrome\//.test(ua) ? "howChrome" : /Safari\//.test(ua) && /Macintosh/.test(ua) ? "howSafari" : "howOther";
  $("detail-body").dataset.id = "";
  $("detail-body").innerHTML = `<h2>${t("install")}</h2><p><b>${t("haveH")}</b><br>${t("haveP")}</p><p><b>${t("newH")}</b><br>${t(how)}</p><div class="row"><button type="button" class="btn" data-d="close">${t("close")}</button></div>`;
  $("detail").classList.add("open"); $("detail-body").querySelector("button").focus();
}
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch((e) => console.error("Cubicle:", e));
const canPop = "documentPictureInPicture" in window;
const canAlert = "Notification" in window && "serviceWorker" in navigator;

// In its own window the app starts small, like a widget, and can be shrunk again from the menu
const inApp = matchMedia("(display-mode: standalone)").matches && matchMedia("(pointer: fine)").matches;
document.documentElement.classList.toggle("app-win", inApp);
if (inApp) document.querySelector('meta[name="theme-color"]').content = "#50616b";
function fitWindow(again) {
  if (!inApp || (!again && store.get("cubicle-sized"))) return;
  store.set("cubicle-sized", "1");
  try { window.resizeTo(360, 520); } catch (e) { console.error("Cubicle:", e); }
}
fitWindow(false);

const actions = () => {
  const b = [
    !matchMedia("(display-mode: standalone)").matches && !navigator.standalone && ["install", "install"],
    canPop && !pip && ["pop", "pop"],
    inApp && ["shrink", "shrink"],
    canAlert && Notification.permission === "default" && ["alerts", "alerts"],
  ].filter(Boolean);
  return b.map(([act, k]) => `<button type="button" class="btn" data-act="${act}">${t(k)}</button>`).join("");
};
const myOpen = () => S.notes.filter((n) => n.to_user === S.me?.id && isOpen(n)).sort(byDue);

// Tell the person about notes from teammates that were not there last time
function announce(notes) {
  const mine = notes.filter((n) => n.to_user === S.me.id && n.from_user !== S.me.id);
  // A note counts as news when it is new, or when the sender changed it
  const fresh = seen ? mine.filter((n) => isOpen(n) && (!seen.has(n.id) || seen.get(n.id) !== (n.edited_at || ""))) : [];
  const known = seen || new Map();
  seen = new Map([...known, ...mine.map((n) => [n.id, n.edited_at || ""])]);
  if (!fresh.length || !canAlert || Notification.permission !== "granted" || document.hasFocus()) return;
  navigator.serviceWorker.ready.then((r) => fresh.slice(0, 3).forEach((n) => r.showNotification((urgency(n) === "urgent" ? t("urgent") + ": " : "") + t(known.has(n.id) ? "chgNote" : "newNote", { x: profile(n.from_user) }), { body: n.title || n.body, icon: "icon-192.png", tag: n.id, renotify: true }))).catch(() => {});
}
function syncDesktop() {
  if (!S.me) return;
  const n = myOpen().length;
  $("menu-acts").innerHTML = actions();
  document.title = n ? `(${n}) Cubicle` : "Cubicle";
  (n ? navigator.setAppBadge?.(n) : navigator.clearAppBadge?.())?.catch(() => {});
  drawPip();
}
async function popOut() {
  try { pip = await window.documentPictureInPicture.requestWindow({ width: 320, height: 420 }); } catch (e) { return fail(e); }
  const d = pip.document;
  document.querySelectorAll('link[rel="stylesheet"]').forEach((l) => { const c = d.createElement("link"); c.rel = "stylesheet"; c.href = l.href; d.head.append(c); });
  d.body.className = "mini-win";
  d.body.innerHTML = `<form class="inline" id="p-form"><input type="text" id="p-text" maxlength="200"><button class="btn primary" type="submit"></button></form><div id="p-list"></div><p id="p-msg" role="status"></p>`;
  const say = (m) => { d.getElementById("p-msg").textContent = m; };
  d.getElementById("p-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const i = d.getElementById("p-text"), body = i.value.trim(); if (!body) return;
    const { error } = await sb.from("notes").insert({ to_user: S.me.id, from_user: S.me.id, body, color: "yellow" });
    say(error ? t("err") : ""); if (!error) { i.value = ""; loadAll(); }
  });
  d.getElementById("p-list").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-s]"); if (!b) return;
    const n = S.notes.find((x) => x.id === b.dataset.id); if (!n) return;
    const status = b.dataset.s === n.status ? "open" : b.dataset.s;
    b.disabled = true;
    const { error } = await sb.from("notes").update({ status, done_at: status === "done" || status === "declined" ? new Date().toISOString() : null }).eq("id", n.id);
    b.disabled = false; say(error ? t("err") : ""); if (!error) loadAll();
  });
  pip.addEventListener("pagehide", () => { pip = null; render(); });
  render();
}
function drawPip() {
  if (!pip) return;
  const d = pip.document, open = myOpen();
  d.documentElement.lang = lang; d.title = "Cubicle";
  d.getElementById("p-text").placeholder = t("addPh"); d.getElementById("p-text").setAttribute("aria-label", t("addPh"));
  d.querySelector("#p-form button").textContent = t("add");
  d.getElementById("p-list").innerHTML = open.map((n) => `<article style="background:${COLORS[n.color]}">${urgTag(n)} ${editTag(n)}<b>${esc(n.title || n.body)}</b><small>${byline(n)}${n.due ? " &middot; " + dueText(n.due) : ""}</small>${memoLine(n)}
    <div class="answers">${Object.keys(STATUS).map((k) => `<button type="button" class="btn a-${k}" data-id="${n.id}" data-s="${k}" aria-pressed="${n.status === k}">${t(STATUS[k])}</button>`).join("")}</div></article>`).join("") || `<p class="sub">${t("clear")}</p>`;
}

/* ---------- one note ---------- */
function openDetail(id) {
  $("toast").classList.remove("show");
  const n = S.notes.find((x) => x.id === id); if (!n) return;
  const toMe = n.to_user === S.me.id, fromMe = n.from_user === S.me.id;
  $("detail-body").innerHTML = `${n.kind === "note" ? `<div class="big-note" id="paper" style="background:${COLORS[n.color]}">${quote(n)}${esc(n.body)}<span class="stamp" id="stamp">${t("doneB")}</span></div>`
    : `<div class="big-doc" id="paper" style="border-left:12px solid ${COLORS[n.color]}"><h2>${esc(n.title)}</h2><div class="memo-body">${quote(n)}${esc(n.body)}</div><span class="stamp" id="stamp">${t("doneB")}</span></div>`}
    <p class="detail-meta">${urgTag(n)} ${byline(n)} &middot; ${ago(n.created_at)}${wasEdited(n) ? ` &middot; <b>${t("edited")}</b> ${ago(n.edited_at)}` : ""}${n.due ? " &middot; " + dueText(n.due) : ""}</p>
    ${toMe ? `<div class="answers" role="group" aria-label="${t("ask")}">${Object.keys(STATUS).map((k) => `<button type="button" class="btn a-${k}" data-s="${k}" aria-pressed="${n.status === k}">${t(STATUS[k])}</button>`).join("")}</div>` : n.status !== "open" ? `<p>${statusTag(n)}</p>` : ""}
    ${toMe ? `<div class="field memo-box"><label for="memo">${t("memoL")} <span id="memo-state" role="status"></span></label><textarea id="memo" maxlength="1000" placeholder="${t("memoPh")}">${esc(S.memos[n.id])}</textarea><small>${t("memoH")}</small></div>` : ""}
    <div class="row">${toMe || fromMe ? `<button type="button" class="btn" data-d="del">${t("del")}</button>` : ""}${fromMe && isOpen(n) ? `<button type="button" class="btn" data-d="edit">${t("edit")}</button>` : ""}<button type="button" class="btn" data-d="close">${t("close")}</button></div>`;
  $("detail-body").dataset.id = id; $("detail").classList.add("open"); $("detail-body").querySelector("button").focus();
  if ($("memo")) $("memo").oninput = (e) => typeMemo(id, e.target.value);
}
const closeAll = () => { saveMemo(); $("detail").classList.remove("open"); $("compose").classList.remove("open"); };
$("detail-body").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-d],[data-s]"); if (!b) return;
  const id = $("detail-body").dataset.id, n = S.notes.find((x) => x.id === id), act = b.dataset.d, pick = b.dataset.s;
  if (act === "close" || !n) return closeAll();
  if (act === "edit") { closeAll(); return openCompose({ edit: n }); }
  if (act === "del" && !armed(b)) return;
  if (act === "del") { clearTimeout(memoT); memoDraft = null; } else await saveMemo();
  b.disabled = true;
  // Tapping the answer that is already chosen clears it
  const status = pick === n.status ? "open" : pick;
  const closed = status === "done" || status === "declined";
  const q = pick ? sb.from("notes").update({ status, done_at: closed ? new Date().toISOString() : null }) : sb.from("notes").delete();
  const { error } = await q.eq("id", id);
  if (error) { b.disabled = false; return fail(error); }
  if (status === "done") $("stamp").classList.add("go"); else if (!pick) $("paper").classList.add("crumple");
  setTimeout(() => { closeAll(); toast(t(!pick ? "deleted" : { open: "cleared", doing: "marked", done: "filed", declined: "passed" }[status])); loadAll(); }, pick && status !== "done" ? 150 : 550);
});

/* ---------- send a note ---------- */
$("swatches").innerHTML = Object.entries(URGENCY).map(([c, k]) => `<button type="button" class="sw" data-c="${c}" data-t="${k}" style="background:${COLORS[c]}"></button>`).join("");
function setKind(k) {
  ui.kind = k;
  $("k-note").setAttribute("aria-pressed", k === "note"); $("k-doc").setAttribute("aria-pressed", k === "doc");
  $("f-title").hidden = k !== "doc"; $("c-text").maxLength = k === "doc" ? 1000 : 200;
}
function setColor(c) { ui.color = c; document.querySelectorAll(".sw").forEach((b) => b.setAttribute("aria-pressed", b.dataset.c === c)); }
$("k-note").onclick = () => setKind("note"); $("k-doc").onclick = () => setKind("doc");
$("swatches").onclick = (e) => { const b = e.target.closest(".sw"); if (b) setColor(b.dataset.c); };
function openCompose({ to, group, edit } = {}) {
  $("c-to").innerHTML = S.groups.filter((g) => matesOf(g.id).length).map((g) => `<optgroup label="${esc(g.name)}">${matesOf(g.id).map((m) => `<option value="${g.id}|${m.user_id}">${esc(profile(m.user_id))}</option>`).join("")}</optgroup>`).join("") + `<option value="self|">${t("meOnly")}</option>`;
  if (to && group) $("c-to").value = `${group}|${to}`;
  $("c-text").value = $("c-title").value = $("c-due").value = "";
  setKind(edit?.kind || "note"); setColor(edit ? (URGENCY[edit.color] ? edit.color : "yellow") : "yellow");
  ui.editing = edit || null;
  if (edit) { $("c-text").value = edit.body; $("c-title").value = edit.title || ""; $("c-due").value = edit.due || ""; }
  $("f-to").hidden = $("f-kind").hidden = !!edit;
  $("compose-h").dataset.t = edit ? "editH" : "send"; $("c-send").dataset.t = edit ? "save" : "sendB";
  for (const id of ["compose-h", "c-send"]) $(id).textContent = t($(id).dataset.t);
  $("compose").classList.add("open"); $("c-text").focus();
}
$("c-cancel").onclick = closeAll;
$("compose-form").onsubmit = async (e) => {
  e.preventDefault();
  const body = $("c-text").value.trim(), title = $("c-title").value.trim(), doc = ui.kind === "doc";
  if (doc && !title) { $("c-title").focus(); return toast(t("needT")); }
  if (!body) { $("c-text").focus(); return toast(t("write")); }
  if (ui.editing) {
    const o = ui.editing, due = $("c-due").value || null;
    if (body === o.body && (!doc || title === o.title) && ui.color === o.color && due === (o.due || null)) return closeAll();
    $("c-send").disabled = true;
    const { error } = await sb.rpc("edit_note", { p_id: o.id, p_body: body, p_title: doc ? title : null, p_color: ui.color, p_due: due });
    $("c-send").disabled = false;
    if (error) { if (String(error.message).includes("Cannot edit")) { closeAll(); toast(t("tooLate")); return loadAll(); } return fail(error); }
    closeAll(); toast(t("changed")); return loadAll();
  }
  const [gid, uid] = $("c-to").value.split("|"), self = gid === "self";
  $("c-send").disabled = true;
  const { error } = await sb.from("notes").insert({
    to_user: self ? S.me.id : uid, from_user: S.me.id, group_id: self ? null : gid, kind: ui.kind, color: ui.color, body,
    title: doc ? title : null, due: $("c-due").value || null,
  });
  $("c-send").disabled = false;
  if (error) return fail(error);
  closeAll(); toast(self ? t("added") : t("sent", { x: profile(uid) })); loadAll();
};

/* ---------- clicks ---------- */
view.addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = e.target.querySelector("input"), v = input.value.trim(), btn = e.target.querySelector("button");
  if (!v) return input.focus();
  btn.disabled = true;
  try {
    if (e.target.id === "quick") {
      const { error } = await sb.from("notes").insert({ to_user: S.me.id, from_user: S.me.id, body: v, color: "yellow" });
      if (error) return fail(error);
      input.value = ""; toast(t("added")); await loadAll();
    } else if (e.target.id === "new-group") {
      const { data, error } = await sb.rpc("create_group", { p_name: v });
      if (error) return fail(error);
      input.value = ""; toast(t("made")); await loadAll(); openGroup(data.id);
    } else if (e.target.id === "join-group") await joinGroup(v.toUpperCase());
  } finally { btn.disabled = false; }
});
const onClick = async (e) => {
  const el = e.target.closest("[data-open],[data-group],[data-member],[data-act]"); if (!el) return;
  const d = el.dataset;
  if (d.open) return openDetail(d.open);
  if (d.group) return openGroup(d.group);
  if (d.member) return d.member === S.me.id ? go("desk") : go("member", ui.groupId, d.member);
  const acts = {
    signin: () => sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: HOME } }),
    accept: () => joinGroup(invite),
    decline: () => { clearInvite(); render(); },
    invite: openGroups,
    compose: () => openCompose(),
    "hide-welcome": () => { store.set("cubicle-welcome", "off"); render(); },
    groups: () => go("groups"),
    home: () => go("desk"),
    "back-group": () => openGroup(ui.groupId),
    "send-here": () => openCompose({ to: ui.memberId, group: ui.groupId }),
    install,
    pop: popOut,
    shrink: () => fitWindow(true),
    alerts: async () => { const ok = (await Notification.requestPermission()) === "granted"; toast(t(ok ? "alertsOn" : "alertsNo")); render(); },
    share: () => shareInvite(groupOf(ui.groupId)),
    leave: async () => {
      if (!armed(el)) return;
      const { error } = await sb.from("group_members").delete().eq("group_id", ui.groupId).eq("user_id", S.me.id);
      if (error) return fail(error);
      toast(t("left")); ui.view = "desk"; loadAll();
    },
  };
  $("menu").open = false;
  acts[d.act]?.();
};
view.addEventListener("click", onClick);
$("menu-acts").addEventListener("click", onClick);
document.addEventListener("click", (e) => { if (!$("menu").contains(e.target)) $("menu").open = false; });
$("tab-desk").onclick = () => go("desk");
$("open-compose").onclick = () => openCompose(ui.view === "member" ? { to: ui.memberId, group: ui.groupId } : {});
$("signout").onclick = async () => { await saveMemo(); pip?.close(); navigator.clearAppBadge?.().catch(() => {}); await sb.auth.signOut(); location.reload(); };
for (const id of ["compose", "detail"]) $(id).addEventListener("click", (e) => { if (e.target === $(id)) closeAll(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { closeAll(); $("menu").open = false; } });
$("lang").innerHTML = Object.entries(LANGS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
$("lang").value = lang;
$("lang").onchange = () => { lang = $("lang").value; store.set("cubicle-lang", lang); render(); if (!S.me) renderSignedOut(); };

/* ---------- start ---------- */
let started = false;
async function start(session) {
  if (!session) { S.me = null; started = false; render(); return renderSignedOut(); }
  if (started) return;
  started = true;
  const u = session.user;
  const { data } = await sb.from("profiles").select("id,name").eq("id", u.id).maybeSingle();
  S.me = data || { id: u.id, name: u.user_metadata?.full_name || "" };
  $("nav").hidden = false; $("signout").hidden = false;
  await loadAll();
  sb.channel("cubicle-live")
    .on("postgres_changes", { event: "*", schema: "public", table: "notes" }, reload)
    .on("postgres_changes", { event: "*", schema: "public", table: "group_members" }, reload)
    .subscribe();
}
sb.auth.onAuthStateChange((event, session) => { if (event === "SIGNED_OUT") start(null); else if (session) setTimeout(() => start(session), 0); });
sb.auth.getSession().then(({ data }) => start(data.session));
