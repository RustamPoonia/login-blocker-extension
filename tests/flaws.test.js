const { JSDOM } = require("jsdom");
const fs = require("fs");
const dir = __dirname + "/../extension/";
const learnSrc = fs.readFileSync(dir + "learn.js", "utf8");
const contentSrc = fs.readFileSync(dir + "content.js", "utf8");

function env(html, store = {}, url = "https://example.com/") {
  const dom = new JSDOM(html, { url, runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  const st = { blocked: ["blocked.user@csir.res.in"], enabled: true, sites: [], formats: {}, autoLearn: true, ...store };
  const listeners = [];
  w.chrome = {
    storage: {
      local: {
        get: (d, cb) => cb({ ...d, ...st }),
        set: (patch) => { Object.assign(st, patch); listeners.forEach((fn) => fn()); },
      },
      onChanged: { addListener: (fn) => listeners.push(fn) },
    },
  };
  w.eval(learnSrc);
  w.eval(contentSrc);
  return { w, st };
}
const click = (w, id) => w.document.getElementById(id).dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0, notes = [];
const t = (name, ok, note) => { console.log((ok ? "PASS" : "FLAW") + "  " + name); ok ? pass++ : (fail++, notes.push(name + (note ? " -- " + note : ""))); };

const FORM = `<body>
<form id="f">
 <input id="email" placeholder="Enter your email">
 <input id="pw" type="password" placeholder="Enter password">
 <button id="go" type="button">Sign In</button>
</form></body>`;

(async () => {
  let { w, st } = env(FORM);
  w.document.getElementById("email").value = "someone@example.com";
  w.document.getElementById("pw").value = "wrongpass";
  click(w, "go");
  const cookieToast = w.document.createElement("div");
  cookieToast.className = "toast toast-warn";
  cookieToast.setAttribute("role", "alert");
  cookieToast.setAttribute("style", "color:#b00020;background:#fff");
  cookieToast.textContent = "We use cookies to improve your experience.";
  w.document.body.appendChild(cookieToast);
  await wait(60);
  t("unrelated banner (cookies notice) is NOT mistakenly learned as the login error",
     !(st.formats["example.com"] && st.formats["example.com"].html.includes("toast-warn")),
     "denylist excludes cookie/consent/promo-style content from learning");

  ({ w, st } = env(FORM));
  w.document.getElementById("email").value = "someone@example.com";
  w.document.getElementById("pw").value = "wrongpass";
  click(w, "go");
  const banner = w.document.createElement("div");
  banner.id = "loginError";
  banner.className = "alert alert-danger";
  banner.setAttribute("role", "alert");
  banner.setAttribute("style", "color:#b00020;background:#fdecea");
  banner.textContent = "Invalid credentials";
  w.document.getElementById("f").appendChild(banner);
  await wait(60);
  const rec = st.formats["example.com"];
  t("learned record does not carry over the site's own element id (collision risk)",
     !(rec && rec.html.includes('id="loginError"')));

  ({ w } = env(FORM, { formats: { "example.com": rec } }));
  w.document.getElementById("f").insertAdjacentHTML("beforeend", '<div id="loginError">placeholder</div>');
  w.document.getElementById("email").value = "blocked.user@csir.res.in";
  w.document.getElementById("pw").value = "x";
  click(w, "go");
  const dupes = w.document.querySelectorAll("#loginError");
  t("replay does not create a duplicate id on the page", dupes.length <= 1);

  ({ w, st } = env(FORM));
  w.document.getElementById("email").value = "someone@example.com";
  w.document.getElementById("pw").value = "wrongpass";
  click(w, "go");
  const banner2 = w.document.createElement("div");
  banner2.className = "alert alert-danger"; banner2.setAttribute("role", "alert");
  banner2.setAttribute("style", "color:#b00020");
  banner2.innerHTML = 'Invalid login. <a href="https://example.com/reset-password">Reset your password</a>';
  w.document.getElementById("f").appendChild(banner2);
  await wait(60);
  const rec2 = st.formats["example.com"];
  t("learned format strips/neutralises live links from the site's error banner",
     !(rec2 && (rec2.html.includes("<a ") || rec2.html.includes("href"))));

  const TWO_PW = `<body>
  <form id="login"><input id="e1" placeholder="email"><input id="p1" type="password"><button id="go1" type="button">Sign In</button></form>
  <form id="signup"><input id="e2" placeholder="email"><input id="p2" type="password"><input id="p2b" type="password" placeholder="confirm password"></form>
  </body>`;
  ({ w } = env(TWO_PW));
  w.document.getElementById("e1").value = "blocked.user@csir.res.in";
  w.document.getElementById("p1").value = "x";
  click(w, "go1");
  t("a second (unrelated) password field elsewhere on the page doesn't break blocking",
     !!w.document.querySelector("#cps-guard-modal, [data-cps-guard-learned]"));

  ({ w, st } = env(FORM));
  w.document.getElementById("email").value = "someone@example.com";
  w.document.getElementById("pw").value = "wrongpass";
  click(w, "go");
  const bigWrap = w.document.createElement("div");
  bigWrap.className = "alert-region";
  bigWrap.setAttribute("role", "alert");
  let inner = "";
  for (let i = 0; i < 40; i++) inner += `<p style="color:#b00020">line ${i} of unrelated surrounding content</p>`;
  bigWrap.innerHTML = inner + '<div class="alert alert-danger">Invalid credentials</div>';
  w.document.getElementById("f").appendChild(bigWrap);
  await wait(60);
  const big = st.formats["example.com"];
  t("scorer prefers the small inner error element over a large containing region",
     big && big.html.length < 2000);

  console.log(`\n${pass} passed, ${fail} flaws found`);
  if (notes.length) { console.log("\nDetails:"); notes.forEach((n) => console.log("- " + n)); }
  process.exitCode = fail ? 1 : 0;
})();
