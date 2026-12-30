import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
const COLORS = { yellow: "var(--n-yellow)", pink: "var(--n-pink)", green: "var(--n-green)", blue: "var(--n-blue)", orange: "var(--n-orange)" };
const GMAIL_ON = false; // turn on once the Gmail server code is set up
const TOKEN_KEY = "cubicle-gmail-token";

const $ = (id) => document.getElementById(id);
const view = $("view");

/* ---------------- helpers ---------------- */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function hash(s) { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h); }
const tilt = (id) => ((hash(id) % 9) - 4) * 0.9;
function todayStr() { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); }
function ago(ts) {
  const m = Math.round((Date.now() - new Date(ts).getTime()) / 60000);
  if (m < 1) return "just now"; if (m < 60) return m + "m ago";
  const h = Math.round(m / 60); if (h < 24) return h + "h ago"; return Math.round(h / 24) + "d ago";
}
function dueText(d) {
  if (!d) return "";
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const due = new Date(d + "T00:00:00");
  const diff = Math.round((due - t) / 86400000);
  if (diff < 0) return "Overdue"; if (diff === 0) return "Due today"; if (diff === 1) return "Due tomorrow";
  if (diff < 7) return "Due " + due.toLocaleDateString(undefined, { weekday: "short" });
  return "Due " + due.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
let toastT;
function toast(msg) { const el = $("toast"); el.textContent = msg; el.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("show"), 2200); }
function loadLevel(c) { return c <= 2 ? ["free", "Free"] : c <= 5 ? ["busy", "Busy"] : ["buried", "Buried"]; }

/* ---------------- not set up yet ---------------- */
if (SUPABASE_URL.includes("YOUR-PROJECT") || SUPABASE_ANON_KEY.includes("YOUR-ANON")) {
  view.innerHTML = `<div class="setup"><b>Almost there.</b><p>Open <code>web/config.js</code> and paste in your Supabase project URL and anon key. The README walks you through it.</p></div>`;
  throw new Error("Cubicle: config.js not filled in");
}

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

/* ---------------- state ---------------- */
const S = { me: null, profiles: {}, groups: [], members: [], notes: [] };
const ui = { view: "desk", groupId: null, memberId: null, kind: "note", color: "yellow", replyTo: null };

const nameOf = (id) => (id === S.me?.id ? "You" : S.profiles[id]?.name ?? "Someone");
const groupOf = (id) => S.groups.find((g) => g.id === id);
const membersOf = (gid) => S.members.filter((m) => m.group_id === gid);

/* ---------------- Gmail token ---------------- */
function saveToken(session) {
  if (!GMAIL_ON) return;
  if (session?.provider_token) {
    try { localStorage.setItem(TOKEN_KEY, JSON.stringify({ t: session.provider_token, exp: Date.now() + 55 * 60000 })); } catch {}
  }
}
function getToken() {
  try { const v = JSON.parse(localStorage.getItem(TOKEN_KEY)); return v && v.exp > Date.now() ? v.t : null; } catch { return null; }
}
function clearToken() { try { localStorage.removeItem(TOKEN_KEY); } catch {} }

/* ---------------- auth ---------------- */
function signIn(withGmail) {
  const opts = { redirectTo: location.origin + location.pathname };
  if (withGmail) { opts.scopes = GMAIL_SCOPE; opts.queryParams = { prompt: "consent" }; }
  sb.auth.signInWithOAuth({ provider: "google", options: opts });
}

function renderSignedOut() {
  $("nav").hidden = true; $("signout").hidden = true;
  view.innerHTML = `
    <section class="hero">
      <h1>Your desk, minus the paper stack.</h1>
      <p>Teammates stick notes on your desk. Big tasks land in your inbox tray.</p>
      <div class="note" style="background:var(--n-yellow);transform:rotate(-3deg)"><span>Can you cover the 6am session Friday?</span><span class="from">from Priya</span></div>
      <button class="google" type="button" id="signin">Sign in with Google</button>
    </section>`;
  $("signin").onclick = () => signIn(false);
}

/* ---------------- data ---------------- */
async function loadAll() {
  const [p, g, m, n] = await Promise.all([
    sb.from("profiles").select("id,name"),
    sb.from("groups").select("id,name,invite_code,created_by"),
    sb.from("group_members").select("group_id,user_id,role"),
    sb.from("notes").select("*").order("created_at", { ascending: false }).limit(800),
  ]);
  const err = p.error || g.error || m.error || n.error;
  if (err) { toast("Couldn't load: " + err.message); return; }
  S.profiles = Object.fromEntries(p.data.map((x) => [x.id, x]));
  S.groups = g.data; S.members = m.data; S.notes = n.data;
  render();
}
let reloadT;
function scheduleReload() { clearTimeout(reloadT); reloadT = setTimeout(loadAll, 400); }

function subscribe() {
  sb.channel("cubicle-live")
    .on("postgres_changes", { event: "*", schema: "public", table: "notes" }, scheduleReload)
    .on("postgres_changes", { event: "*", schema: "public", table: "group_members" }, scheduleReload)
    .subscribe();
}

/* ---------------- render ---------------- */
function setTabs() {
  $("tab-desk").setAttribute("aria-current", ui.view === "desk" ? "page" : "false");
  $("tab-groups").setAttribute("aria-current", ui.view !== "desk" ? "page" : "false");
}
function render() {
  if (!S.me) return;
  setTabs();
  if (ui.view === "desk") renderDesk(S.me.id, null);
  else if (ui.view === "groups") renderGroups();
  else if (ui.view === "group") renderGroup();
  else if (ui.view === "member") renderDesk(ui.memberId, ui.groupId);
}

function noteCard(n) {
  return `<button type="button" class="note" data-open="${n.id}" style="background:${COLORS[n.color] || COLORS.yellow};transform:rotate(${tilt(n.id)}deg)">
    <span>${n.source ? `<span class="src">From email: ${esc(n.source)}</span>` : ""}${n.reply_to_text ? `<span class="quote">Replying to ${esc(nameOf(n.reply_to_from))}: &ldquo;${esc(n.reply_to_text)}&rdquo;</span>` : ""}${esc(n.body)}</span>
    <span class="from">${n.due ? `<span class="due-tag">${dueText(n.due)}</span> &middot; ` : ""}${n.from_user === n.to_user ? (n.source ? "from your inbox" : "your note") : "from " + esc(nameOf(n.from_user))}${n.group_id && groupOf(n.group_id) ? " &middot; " + esc(groupOf(n.group_id).name) : ""}</span>
  </button>`;
}
function docCard(n) {
  return `<button type="button" class="doc" data-open="${n.id}"><span class="title">${esc(n.title || "Document")}</span><span class="due">${dueText(n.due)}</span>
    <span class="meta">from ${esc(nameOf(n.from_user))} &middot; ${ago(n.created_at)}</span></button>`;
}
function sortOpen(a, b) { const ad = a.due || "9999", bd = b.due || "9999"; return ad === bd ? new Date(b.created_at) - new Date(a.created_at) : ad.localeCompare(bd); }

function renderDesk(uid, gid) {
  const mine = uid === S.me.id;
  let mineNotes = S.notes.filter((n) => n.to_user === uid && (!gid || n.group_id === gid));
  const open = mineNotes.filter((n) => n.status === "open").sort(sortOpen);
  const stickies = open.filter((n) => n.kind === "note");
  const docs = open.filter((n) => n.kind === "doc");
  const done = mineNotes.filter((n) => n.status === "done").sort((a, b) => new Date(b.done_at || 0) - new Date(a.done_at || 0)).slice(0, 30);
  const lvl = loadLevel(open.length);
  const today = todayStr();
  const overdue = open.filter((n) => n.due && n.due < today).length;
  const name = mine ? "My desk" : (S.profiles[uid]?.name ?? "Desk") + "’s desk";

  let h = "";
  if (!mine) h += `<button class="back" type="button" data-act="back-group">&larr; Back to ${esc(groupOf(gid)?.name ?? "group")}</button>`;
  h += `<div class="plate"><div class="nameplate">${esc(name)}</div><div class="load">
    <span class="chip ${lvl[0]}"><i></i>${lvl[1]}</span><span class="chip">${stickies.length} notes</span><span class="chip">${docs.length} docs</span>
    ${overdue ? `<span class="chip buried"><i></i>${overdue} overdue</span>` : ""}</div></div>`;
  h += `<section class="wall" aria-label="Sticky notes"><p class="wall-label">${mine ? "STUCK ON YOUR WALL" : "STUCK ON THIS WALL"}</p><div class="notes">`;
  h += stickies.length ? stickies.map(noteCard).join("") : `<p class="empty">${mine ? "Wall is clear. Quick add a to-do below." : "Nothing stuck here right now."}</p>`;
  h += `</div></section><section class="desk" aria-label="Inbox tray"><h3>INBOX TRAY</h3><div class="tray">`;
  h += docs.length ? docs.map(docCard).join("") : `<p class="tray-empty">No documents waiting.</p>`;
  h += `</div></section>`;

  if (mine) {
    h += `<form class="inline" id="quick" style="margin:14px 16px 0"><input type="text" id="q-text" maxlength="200" placeholder="Quick add a to-do for yourself…" aria-label="New to-do"><button class="btn primary" type="submit">Stick</button></form>`;
    const tok = getToken();
    if (GMAIL_ON) h += `<section class="card"><h3>Gmail to stickers</h3>
      <div class="status ${tok ? "on" : ""}"><i></i><span id="g-status">${tok ? "Gmail connected." : "Connect Gmail to turn emails into stickers."}</span></div>
      <p>Claude reads your new inbox emails and makes a sticky note for each task. Ads, newsletters and alerts are skipped. Each email is read once.</p>
      ${tok ? `<div class="field"><label for="range">Look back</label><select id="range"><option value="1">Last day</option><option value="3" selected>Last 3 days</option><option value="7">Last week</option></select></div>
        <div class="row"><button type="button" class="btn primary" id="check">Check inbox</button></div>`
        : `<div class="row"><button type="button" class="btn primary" id="connect">Connect Gmail</button></div>`}
    </section>`;
    h += `<details class="drawer"><summary><span>Filed drawer</span><span>${done.length} done</span></summary><ul class="filed">
      ${done.length ? done.map((n) => `<li><span>${esc(n.kind === "doc" ? n.title : n.body)}</span><span class="stamp-s">DONE</span></li>`).join("") : "<li>Nothing filed yet.</li>"}</ul></details>`;
  } else {
    h += `<div class="row" style="margin:16px 16px 0;justify-content:flex-start"><button type="button" class="btn primary" data-act="drop-here">Drop a note on ${esc(S.profiles[uid]?.name ?? "their")}’s desk</button></div>`;
  }
  view.innerHTML = h;

  if (mine) {
    $("quick").onsubmit = async (e) => {
      e.preventDefault();
      const t = $("q-text").value.trim(); if (!t) return;
      const { error } = await sb.from("notes").insert({ to_user: S.me.id, from_user: S.me.id, body: t, color: "yellow" });
      if (error) return toast("Couldn't save: " + error.message);
      $("q-text").value = ""; toast("Stuck on your wall"); loadAll();
    };
    if ($("connect")) $("connect").onclick = () => signIn(true);
    if ($("check")) $("check").onclick = checkInbox;
  }
}

function renderGroups() {
  let h = `<h2 class="section-h">Groups</h2><p class="sub">A group is your office floor. Everyone in it can drop notes on each other’s desks.</p><div class="list">`;
  if (!S.groups.length) h += `<p class="sub" style="margin:0 0 12px">You’re not in a group yet. Make one and share the code, or join with a code someone sent you.</p>`;
  for (const g of S.groups) {
    const count = membersOf(g.id).length;
    const myOpen = S.notes.filter((n) => n.group_id === g.id && n.to_user === S.me.id && n.status === "open").length;
    h += `<button type="button" class="group-row" data-group="${g.id}"><div><b>${esc(g.name)}</b><br><span>${count} ${count === 1 ? "person" : "people"}</span></div><span class="chip">${myOpen} for you</span></button>`;
  }
  h += `</div>
    <section class="card"><h3>Make a group</h3><form class="inline" id="new-group"><input type="text" id="g-name" maxlength="60" placeholder="e.g. Design team" aria-label="Group name"><button class="btn primary" type="submit">Create</button></form></section>
    <section class="card"><h3>Join a group</h3><form class="inline" id="join-group"><input type="text" id="g-code" maxlength="6" placeholder="6-letter code" aria-label="Invite code" style="text-transform:uppercase"><button class="btn primary" type="submit">Join</button></form></section>`;
  view.innerHTML = h;

  $("new-group").onsubmit = async (e) => {
    e.preventDefault(); const name = $("g-name").value.trim(); if (!name) return;
    const { data, error } = await sb.rpc("create_group", { p_name: name });
    if (error) return toast("Couldn't create: " + error.message);
    toast("Group made. Share the code!"); await loadAll(); openGroup(data.id);
  };
  $("join-group").onsubmit = async (e) => {
    e.preventDefault(); const code = $("g-code").value.trim(); if (code.length < 6) return toast("Codes are 6 characters");
    const { data, error } = await sb.rpc("join_group", { p_code: code });
    if (error) return toast(error.message.includes("No group") ? "No group has that code" : "Couldn't join: " + error.message);
    toast("You joined " + data.name); await loadAll(); openGroup(data.id);
  };
}
function openGroup(id) { ui.view = "group"; ui.groupId = id; render(); window.scrollTo(0, 0); }

function renderGroup() {
  const g = groupOf(ui.groupId);
  if (!g) { ui.view = "groups"; return render(); }
  const mem = membersOf(g.id);
  let h = `<button class="back" type="button" data-act="groups">&larr; All groups</button>
    <h2 class="section-h">${esc(g.name)}</h2>
    <p class="sub">Invite code: <span class="code">${esc(g.invite_code)}</span> <button type="button" class="btn" data-act="copy" style="margin-left:8px;padding:6px 10px">Copy</button></p>
    <div class="floor">`;
  for (const m of mem) {
    const open = S.notes.filter((n) => n.group_id === g.id && n.to_user === m.user_id && n.status === "open").length;
    const lvl = loadLevel(open);
    let sheets = ""; for (let i = 0; i < Math.min(open, 10); i++) sheets += `<span class="sheet" style="width:${70 + ((i * 13) % 25)}%;margin-left:${(i * 7) % 10}%"></span>`;
    h += `<button type="button" class="cube" data-member="${m.user_id}"><span class="who">${esc(m.user_id === S.me.id ? "You" : S.profiles[m.user_id]?.name ?? "Member")}</span>
      <span class="role">${m.role === "owner" ? "Started the group" : "Member"}</span><span class="pile" aria-hidden="true">${sheets}</span>
      <span class="chip ${lvl[0]}"><i></i>${lvl[1]} &middot; ${open} open</span></button>`;
  }
  h += `</div><h2 class="section-h" style="margin-top:22px">Just dropped</h2><div class="feed">`;
  const feed = S.notes.filter((n) => n.group_id === g.id).slice(0, 12);
  if (!feed.length) h += `<p class="sub" style="margin:0">No notes yet. Tap a desk to drop the first one.</p>`;
  for (const n of feed) {
    const mini = n.kind === "doc" ? `<div class="mini docmini"><b style="color:var(--ink)">${esc(n.title)}</b><br>${esc(n.body.slice(0, 40))}</div>`
      : `<div class="mini" style="background:${COLORS[n.color]};transform:rotate(${tilt(n.id)}deg)">${esc(n.body)}</div>`;
    h += `<button type="button" class="feed-item" data-member="${n.to_user}">${mini}<div><div class="t"><b>${esc(nameOf(n.from_user))}</b> ${n.kind === "doc" ? "put a document in" : "stuck a note on"} <b>${n.to_user === S.me.id ? "your" : esc(nameOf(n.to_user)) + "’s"}</b> desk</div>
      <div class="m">${ago(n.created_at)}${n.status === "done" ? " &middot; done" : ""}</div></div></button>`;
  }
  h += `</div><div class="foot"><span>Notes in a group can be seen by everyone in it.</span><button type="button" data-act="leave">Leave group</button></div>`;
  view.innerHTML = h;
}

/* ---------------- detail ---------------- */
function openDetail(id) {
  const n = S.notes.find((x) => x.id === id); if (!n) return;
  const toMe = n.to_user === S.me.id, fromMe = n.from_user === S.me.id;
  const quote = n.reply_to_text ? `<span class="quote">Replying to ${esc(nameOf(n.reply_to_from))}: &ldquo;${esc(n.reply_to_text)}&rdquo;</span>` : "";
  const src = n.source ? `<span class="quote">From email: ${esc(n.source)}</span>` : "";
  let h = n.kind === "note"
    ? `<div class="big-note" id="paper" style="background:${COLORS[n.color]}">${src}${quote}${esc(n.body)}<span class="stamp" id="stamp">DONE</span></div>`
    : `<div class="big-doc" id="paper" style="position:relative"><div class="memo-h"><span>TO:</span><span>${esc(S.profiles[n.to_user]?.name)}</span><span>FROM:</span><span>${esc(S.profiles[n.from_user]?.name)}</span><span>RE:</span><span>${esc(n.title)}</span><span>DUE:</span><span>${esc(n.due || "No date")}</span></div><div class="memo-body">${quote}${esc(n.body)}</div><span class="stamp" id="stamp">DONE</span></div>`;
  h += `<p class="detail-meta">${fromMe && toMe ? "Your note" : "From " + esc(nameOf(n.from_user))} &middot; ${ago(n.created_at)}${n.due ? " &middot; " + dueText(n.due) : ""}</p>`;
  if (n.source_link && n.source_link.startsWith("https://mail.google.com/")) h += `<p class="detail-meta"><a href="${esc(n.source_link)}" target="_blank" rel="noopener">Open the email in Gmail</a></p>`;
  h += `<div class="row"><button type="button" class="btn" data-d="close">Close</button>`;
  if (toMe && !fromMe && n.group_id) h += `<button type="button" class="btn" data-d="reply">Reply</button>`;
  if (toMe || fromMe) h += `<button type="button" class="btn" data-d="crumple">${toMe ? "Crumple" : "Take it back"}</button>`;
  if (toMe && n.status === "open") h += `<button type="button" class="btn good" data-d="done">Stamp done</button>`;
  h += `</div>`;
  const body = $("detail-body"); body.innerHTML = h; body.dataset.id = id;
  $("detail").classList.add("open");
}
const closeDetail = () => $("detail").classList.remove("open");
$("detail-body").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-d]"); if (!b) return;
  const id = $("detail-body").dataset.id, n = S.notes.find((x) => x.id === id);
  if (b.dataset.d === "close") return closeDetail();
  if (b.dataset.d === "reply") { closeDetail(); return openCompose({ to: n.from_user, group: n.group_id, orig: n }); }
  if (b.dataset.d === "done") {
    $("stamp").classList.add("go");
    const { error } = await sb.from("notes").update({ status: "done", done_at: new Date().toISOString() }).eq("id", id);
    setTimeout(() => { closeDetail(); if (error) toast("Couldn't save: " + error.message); else { toast("Filed in your drawer"); loadAll(); } }, 650);
  }
  if (b.dataset.d === "crumple") {
    $("paper").classList.add("crumple");
    const { error } = await sb.from("notes").delete().eq("id", id);
    setTimeout(() => { closeDetail(); if (error) toast("Couldn't delete: " + error.message); else { toast("Tossed in the bin"); loadAll(); } }, 480);
  }
});
$("detail").addEventListener("click", (e) => { if (e.target === $("detail")) closeDetail(); });

/* ---------------- compose ---------------- */
const sw = $("swatches");
for (const k of Object.keys(COLORS)) {
  const b = document.createElement("button"); b.type = "button"; b.className = "sw"; b.style.background = COLORS[k];
  b.dataset.c = k; b.setAttribute("aria-label", k + " note"); sw.appendChild(b);
}
function setKind(k) {
  ui.kind = k;
  $("k-note").setAttribute("aria-pressed", k === "note"); $("k-doc").setAttribute("aria-pressed", k === "doc");
  $("f-title").hidden = k !== "doc"; $("f-color").hidden = k !== "note";
  $("c-text-l").textContent = k === "doc" ? "Details" : "Note";
  $("c-text").maxLength = k === "doc" ? 1000 : 200;
  $("kind-hint").textContent = k === "doc" ? "A document is a bigger task. It lands in their inbox tray." : "A sticky note is a quick ask or reminder.";
}
function setColor(c) { ui.color = c; sw.querySelectorAll(".sw").forEach((b) => b.setAttribute("aria-pressed", b.dataset.c === c)); }
$("k-note").onclick = () => setKind("note"); $("k-doc").onclick = () => setKind("doc");
sw.onclick = (e) => { const b = e.target.closest(".sw"); if (b) setColor(b.dataset.c); };

function openCompose({ to, group, orig } = {}) {
  let opts = `<option value="self|">My own desk (private)</option>`;
  for (const g of S.groups) {
    const others = membersOf(g.id).filter((m) => m.user_id !== S.me.id);
    if (!others.length) continue;
    opts += `<optgroup label="${esc(g.name)}">` + others.map((m) => `<option value="${g.id}|${m.user_id}">${esc(S.profiles[m.user_id]?.name ?? "Member")}</option>`).join("") + `</optgroup>`;
  }
  $("c-to").innerHTML = opts;
  $("c-to").value = to && group ? `${group}|${to}` : "self|";
  $("c-text").value = ""; $("c-title").value = ""; $("c-due").value = "";
  setKind("note"); setColor("yellow");
  const q = $("c-quote");
  if (orig) {
    ui.replyTo = { text: (orig.kind === "doc" ? orig.title + ": " : "") + orig.body, from: orig.from_user };
    q.innerHTML = `<b>Replying to ${esc(nameOf(orig.from_user))}</b>&ldquo;${esc(ui.replyTo.text.slice(0, 400))}&rdquo;`; q.hidden = false;
    if (orig.kind === "doc") $("c-title").value = "Re: " + (orig.title || "");
    $("compose-h").textContent = "Reply to " + nameOf(orig.from_user);
  } else { ui.replyTo = null; q.hidden = true; $("compose-h").textContent = "Drop something on a desk"; }
  $("compose").classList.add("open"); $("c-text").focus();
}
$("c-cancel").onclick = () => $("compose").classList.remove("open");
$("compose").addEventListener("click", (e) => { if (e.target === $("compose")) $("compose").classList.remove("open"); });
$("compose-form").onsubmit = async (e) => {
  e.preventDefault();
  const text = $("c-text").value.trim(), title = $("c-title").value.trim();
  if (!text) { $("c-text").focus(); return toast("Write something on it first"); }
  if (ui.kind === "doc" && !title) { $("c-title").focus(); return toast("Give the document a title"); }
  const [gid, uid] = $("c-to").value.split("|");
  const row = {
    to_user: gid === "self" ? S.me.id : uid, from_user: S.me.id, group_id: gid === "self" ? null : gid,
    kind: ui.kind, color: ui.color, body: text, title: ui.kind === "doc" ? title : null, due: $("c-due").value || null,
    reply_to_text: ui.replyTo ? ui.replyTo.text.slice(0, 400) : null, reply_to_from: ui.replyTo ? ui.replyTo.from : null,
  };
  $("c-send").disabled = true;
  const { error } = await sb.from("notes").insert(row);
  $("c-send").disabled = false;
  if (error) return toast("Couldn't send: " + error.message);
  $("compose").classList.remove("open");
  toast(gid === "self" ? "Stuck on your desk" : "Stuck on " + nameOf(uid) + "’s desk");
  loadAll();
};

/* ---------------- Gmail check ---------------- */
async function checkInbox() {
  const token = getToken();
  if (!token) { toast("Connect Gmail first"); return render(); }
  const btn = $("check"); btn.disabled = true; btn.textContent = "Checking…";
  $("g-status").textContent = "Reading your new emails…";
  try {
    const { data, error } = await sb.functions.invoke("gmail-to-stickers", {
      body: { provider_token: token, days: Number($("range").value), today: todayStr(), name: S.me.name },
    });
    if (error) {
      let detail = {}; try { detail = await error.context.json(); } catch {}
      if (detail.error === "GMAIL_AUTH") { clearToken(); toast("Gmail sign-in expired. Tap Connect Gmail."); return render(); }
      throw new Error(detail.error || error.message);
    }
    toast(data.read === 0 ? "No new emails to read" : data.made ? `Made ${data.made} sticker${data.made === 1 ? "" : "s"} from ${data.read} email${data.read === 1 ? "" : "s"}` : `Read ${data.read} emails, no to-dos found`);
    await loadAll(); window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (err) {
    toast("Couldn't check Gmail: " + (err.message || err));
    if ($("g-status")) $("g-status").textContent = "Gmail connected. Last check failed.";
  } finally {
    if ($("check")) { $("check").disabled = false; $("check").textContent = "Check inbox"; }
  }
}

/* ---------------- clicks ---------------- */
view.addEventListener("click", async (e) => {
  const o = e.target.closest("[data-open]"); if (o) return openDetail(o.dataset.open);
  const g = e.target.closest("[data-group]"); if (g) return openGroup(g.dataset.group);
  const m = e.target.closest("[data-member]");
  if (m) {
    if (m.dataset.member === S.me.id) { ui.view = "desk"; } else { ui.view = "member"; ui.memberId = m.dataset.member; }
    render(); return window.scrollTo(0, 0);
  }
  const a = e.target.closest("[data-act]"); if (!a) return;
  const act = a.dataset.act;
  if (act === "groups") { ui.view = "groups"; render(); }
  if (act === "back-group") openGroup(ui.groupId);
  if (act === "drop-here") openCompose({ to: ui.memberId, group: ui.groupId });
  if (act === "copy") {
    const code = groupOf(ui.groupId)?.invite_code;
    try { await navigator.clipboard.writeText(code); toast("Code copied"); } catch { toast("Code: " + code); }
  }
  if (act === "leave") {
    if (!window.confirm("Leave this group? Notes in it will disappear from your desk.")) return;
    const { error } = await sb.from("group_members").delete().eq("group_id", ui.groupId).eq("user_id", S.me.id);
    if (error) return toast("Couldn't leave: " + error.message);
    toast("You left the group"); ui.view = "groups"; loadAll();
  }
});
$("tab-desk").onclick = () => { ui.view = "desk"; render(); window.scrollTo(0, 0); };
$("tab-groups").onclick = () => { ui.view = "groups"; render(); window.scrollTo(0, 0); };
$("open-compose").onclick = () => openCompose(ui.view === "member" ? { to: ui.memberId, group: ui.groupId } : {});
$("signout").onclick = async () => { clearToken(); await sb.auth.signOut(); location.reload(); };
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { closeDetail(); $("compose").classList.remove("open"); } });

/* ---------------- start ---------------- */
let started = false;
async function start(session) {
  if (!session) { S.me = null; return renderSignedOut(); }
  saveToken(session);
  if (started) return;
  started = true;
  $("nav").hidden = false; $("signout").hidden = false;
  const { data: prof } = await sb.from("profiles").select("id,name").eq("id", session.user.id).maybeSingle();
  S.me = prof || { id: session.user.id, name: session.user.user_metadata?.full_name || "You" };
  await loadAll();
  subscribe();
}
sb.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_OUT") { started = false; S.me = null; renderSignedOut(); return; }
  if (session) start(session);
});
sb.auth.getSession().then(({ data }) => start(data.session));
