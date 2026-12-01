const $ = (id) => document.getElementById(id);
const sha = async (s) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))]
    .map((b) => b.toString(16).padStart(2, "0")).join("");

const DEF_MSG = "Unable to complete sign-in on this system. Please try again later or contact your administrator.";
let state = { blocked: [], enabled: true, pinHash: "", sites: [], message: DEF_MSG };
const save = () => chrome.storage.local.set(state);
const say = (t) => { $("msg").textContent = t; };

function render() {
  $("enabled").checked = state.enabled;
  $("msgText").value = state.message;
  $("sitesText").value = (state.sites || []).join("\n");
  $("pinState").textContent = state.pinHash ? "A PIN is set." : "No PIN set. Anyone can edit this list.";
  $("list").innerHTML = "";
  state.blocked.forEach((u, i) => {
    const li = document.createElement("li");
    const span = document.createElement("span");
    span.textContent = u;
    const x = document.createElement("button");
    x.textContent = "Remove"; x.className = "x";
    x.onclick = async () => { state.blocked.splice(i, 1); await save(); render(); };
    li.append(span, x);
    $("list").appendChild(li);
  });
}

async function init() {
  state = await chrome.storage.local.get({ blocked: [], enabled: true, pinHash: "", sites: [], message: DEF_MSG });
  if (state.pinHash) $("lock").hidden = false;
  else { $("main").hidden = false; render(); }
}

$("unlockBtn").onclick = async () => {
  if ((await sha($("unlockPin").value)) === state.pinHash) {
    $("lock").hidden = true; $("main").hidden = false; say(""); render();
  } else say("Wrong PIN.");
};
$("unlockPin").addEventListener("keydown", (e) => { if (e.key === "Enter") $("unlockBtn").click(); });

$("add").onclick = async () => {
  const v = $("newUser").value.trim().toLowerCase();
  if (!v) return say("Enter an email or user ID.");
  if (state.blocked.includes(v)) return say("Already in the list.");
  state.blocked.push(v); $("newUser").value = ""; say("");
  await save(); render();
};
$("saveMsg").onclick = async () => {
  state.message = $("msgText").value.trim() || DEF_MSG;
  await save(); say("Message saved."); render();
};
const cleanHost = (s) => s.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
$("saveSites").onclick = async () => {
  state.sites = $("sitesText").value.split(/\s+/).map(cleanHost).filter(Boolean);
  await save(); say(state.sites.length ? "Sites saved." : "Applies to all websites."); render();
};
$("addSite").onclick = async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let host = "";
  try { host = new URL(tab.url).hostname.toLowerCase(); } catch (e) {}
  if (!host) return say("Open a website tab first.");
  if (!state.sites.includes(host)) state.sites.push(host);
  await save(); say("Added " + host); render();
};
$("enabled").onchange = async () => { state.enabled = $("enabled").checked; await save(); };
$("setPin").onclick = async () => {
  const p = $("newPin").value;
  if (p.length < 4) return say("PIN must be at least 4 characters.");
  state.pinHash = await sha(p); $("newPin").value = ""; say("PIN saved.");
  await save(); render();
};
$("clearPin").onclick = async () => { state.pinHash = ""; say("PIN removed."); await save(); render(); };

init();
