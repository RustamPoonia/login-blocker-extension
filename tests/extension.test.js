const { JSDOM } = require("jsdom");
const fs = require("fs");
const dir = __dirname + "/../extension/";
const contentSrc = fs.readFileSync(dir + "content.js", "utf8");
const injectSrc = fs.readFileSync(dir + "inject.js", "utf8");

const HTML = `<body>
<button id="hdr">Login</button>
<div id="popup"><form id="f">
 <input id="email" placeholder="Enter your email">
 <input id="pw" type="password" placeholder="Enter password">
 <input id="cap" placeholder="Enter Captcha">
 <button id="eye" type="button">show</button>
 <button id="go" type="button">Sign In</button>
</form></div></body>`;

function env(store = {}, url = "https://cps.csir.res.in/", html = HTML) {
  const dom = new JSDOM(html, { url, runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  const st = { blocked: ["blocked.user@csir.res.in"], enabled: true, sites: [], ...store };
  w.chrome = { storage: { local: { get: (d, cb) => cb({ ...d, ...st }) }, onChanged: { addListener() {} } } };
  w.__fetchCalls = [];
  w.fetch = (u, o) => { w.__fetchCalls.push({ u, o }); return Promise.resolve({ ok: true }); };
  w.__sent = 0;
  w.document.getElementById("go").addEventListener("click", () => w.__sent++);
  w.eval(injectSrc); w.eval(contentSrc);
  return w;
}
const modal = (w) => !!w.document.getElementById("cps-guard-modal");
const fill = (w, email, pw = "secret") => { w.document.getElementById("email").value = email; w.document.getElementById("pw").value = pw; };
const click = (w, id) => { const e = new w.MouseEvent("click", { bubbles: true, cancelable: true }); w.document.getElementById(id).dispatchEvent(e); return e; };
const enter = (w) => { const e = new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }); w.document.getElementById("pw").dispatchEvent(e); return e; };

let pass = 0, fail = 0;
const t = (name, ok) => { console.log((ok ? "PASS" : "FAIL") + "  " + name); ok ? pass++ : fail++; };

(async () => {
  let w = env(); fill(w, "blocked.user@csir.res.in");
  let e = click(w, "go");
  t("blocked email + Sign In click: portal handler NOT run", w.__sent === 0);
  t("blocked email + Sign In click: error popup shown", modal(w));
  t("blocked email + Sign In click: password cleared", w.document.getElementById("pw").value === "");
  t("popup text is the neutral message", /Unable to complete sign-in/.test(w.document.getElementById("cps-guard-modal").textContent));

  w = env(); fill(w, "blocked.user@csir.res.in"); e = enter(w);
  t("blocked email + Enter key: event cancelled + popup", e.defaultPrevented && modal(w));

  w = env(); fill(w, "BLOCKED.User@CSIR.res.in "); click(w, "go");
  t("case/whitespace variants still blocked", w.__sent === 0 && modal(w));

  w = env(); fill(w, "good.user@csir.res.in"); click(w, "go");
  t("normal user: login proceeds, no popup", w.__sent === 1 && !modal(w));

  w = env(); fill(w, "blocked.user@csir.res.in"); w.document.getElementById("pw").type = "text"; click(w, "go");
  t("password eye-toggle (type=text) still blocked", w.__sent === 0 && modal(w));

  w = env(); fill(w, "blocked.user@csir.res.in"); click(w, "eye");
  t("clicking non-login buttons (eye icon) does not trigger", !modal(w));

  w = env(); fill(w, "good.user@csir.res.in");
  let rejected = false;
  try { await w.fetch("/api/login", { method: "POST", body: JSON.stringify({ email: "blocked.user@csir.res.in", password: "x" }) }); } catch (x) { rejected = true; }
  t("fetch JSON body with blocked email: rejected + popup", rejected && modal(w));
  t("fetch JSON body with blocked email: no request actually reached network stub", w.__fetchCalls.length === 0);

  w = env(); let r = await w.fetch("/api/login", { method: "POST", body: JSON.stringify({ email: "good.user@csir.res.in" }) });
  t("fetch with normal email passes through", r && r.ok && w.__fetchCalls.length === 1 && !modal(w));

  w = env(); rejected = false;
  try { await w.fetch("/login", { method: "POST", body: "email=blocked.user%40csir.res.in&password=x" }); } catch (x) { rejected = true; }
  t("fetch url-encoded body (%40 encoded) blocked", rejected);

  w = env(); rejected = false;
  try { const fd = new w.FormData(); fd.append("username", "blocked.user@csir.res.in"); await w.fetch("/login", { method: "POST", body: fd }); } catch (x) { rejected = true; }
  t("fetch FormData body blocked", rejected);

  w = env({ blocked: ["a@x.in"] }); r = await w.fetch("/api/login", { method: "POST", body: JSON.stringify({ email: "aa@x.in" }) });
  t("no false positive: a@x.in does not block aa@x.in", r && r.ok);

  w = env(); let errored = false;
  const x = new w.XMLHttpRequest(); x.open("POST", "/api/login"); x.addEventListener("error", () => (errored = true));
  x.send(JSON.stringify({ email: "blocked.user@csir.res.in" }));
  t("XHR with blocked email: aborted, error event, popup", errored && modal(w));

  w = env({ sites: ["example.com"] }); fill(w, "blocked.user@csir.res.in"); click(w, "go");
  t("site list excludes this site: NOT blocked", w.__sent === 1 && !modal(w));
  w = env({ sites: ["csir.res.in"] }); fill(w, "blocked.user@csir.res.in"); click(w, "go");
  t("site list includes parent domain (subdomain match): blocked", w.__sent === 0 && modal(w));
  w = env({ enabled: false }); fill(w, "blocked.user@csir.res.in"); click(w, "go");
  t("protection switched off: not blocked", w.__sent === 1);
  w = env({ blocked: [] }); fill(w, "blocked.user@csir.res.in"); click(w, "go");
  t("empty block list: nothing blocked", w.__sent === 1);

  w = env({}, "https://mail.example.org/login"); fill(w, "blocked.user@csir.res.in"); click(w, "go");
  t("global mode, other website: blocked", w.__sent === 0 && modal(w));

  w = env(); fill(w, "good.user@csir.res.in");
  const hdr = await w.fetch("/api/login", { method: "POST", headers: { Authorization: "Basic " + Buffer.from("blocked.user@csir.res.in:x").toString("base64") } });
  t("KNOWN GAP: credentials only in Authorization header are not caught", hdr && hdr.ok);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exitCode = fail ? 1 : 0;
})();
