const { JSDOM } = require("jsdom");
const fs = require("fs");
const dir = __dirname + "/../extension/";
const learnSrc = fs.readFileSync(dir + "learn.js", "utf8");
const contentSrc = fs.readFileSync(dir + "content.js", "utf8");

const HTML = `<body>
<form id="f">
 <input id="email" placeholder="Enter your email">
 <input id="pw" type="password" placeholder="Enter password">
 <button id="go" type="button">Sign In</button>
</form></body>`;

function env(store = {}) {
  const dom = new JSDOM(HTML, { url: "https://example.com/", runScripts: "outside-only", pretendToBeVisual: true });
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

let pass = 0, fail = 0;
const t = (name, ok) => { console.log((ok ? "PASS" : "FAIL") + "  " + name); ok ? pass++ : fail++; };

(async () => {
  let { w, st } = env();
  w.document.getElementById("email").value = "someone@example.com";
  w.document.getElementById("pw").value = "wrongpass";
  click(w, "go");
  const banner = w.document.createElement("div");
  banner.className = "alert alert-danger";
  banner.setAttribute("role", "alert");
  banner.setAttribute("style", "color:#b00020;background-color:#fdecea;border:1px solid #b00020;padding:10px");
  banner.textContent = "Invalid email or password. Please try again.";
  w.document.getElementById("f").appendChild(banner);
  await wait(60);
  t("real failure: format learned and saved for the site", !!st.formats["example.com"]);
  t("learned record's placeholder replaces the site's own message", st.formats["example.com"] && st.formats["example.com"].html.includes("{{LG_MESSAGE}}"));
  t("learned record does not keep the site's real wording", st.formats["example.com"] && !st.formats["example.com"].html.includes("Invalid email or password"));

  ({ w, st } = env({ formats: st.formats }));
  w.document.getElementById("email").value = "blocked.user@csir.res.in";
  w.document.getElementById("pw").value = "x";
  click(w, "go");
  const rendered = w.document.querySelector('[data-cps-guard-learned]');
  t("blocked attempt: rendered using the learned (site-style) element, not the generic modal", !!rendered && !w.document.getElementById("cps-guard-modal"));
  t("rendered element carries the user's own chosen message", rendered && rendered.textContent.includes("Unable to complete sign-in"));
  t("rendered element kept the site's own classes/style (alert-danger)", rendered && rendered.className.includes("alert-danger"));
  t("rendered element was inserted at/near the original anchor (inside the form)", rendered && rendered.closest("form") === w.document.getElementById("f"));

  ({ w } = env());
  w.document.getElementById("email").value = "blocked.user@csir.res.in";
  w.document.getElementById("pw").value = "x";
  click(w, "go");
  t("no learned format yet: falls back to the built-in modal popup", !!w.document.getElementById("cps-guard-modal"));

  ({ w, st } = env({ formats: { "example.com": { ...st.formats["example.com"], frozen: true } } }));
  w.document.getElementById("email").value = "someone@example.com";
  w.document.getElementById("pw").value = "wrong";
  click(w, "go");
  const banner2 = w.document.createElement("div");
  banner2.className = "totally-different-toast";
  banner2.setAttribute("role", "alert");
  banner2.setAttribute("style", "color:#b00020;background-color:#fff");
  banner2.textContent = "A brand new error message";
  w.document.body.appendChild(banner2);
  await wait(60);
  t("frozen format: not overwritten by a new candidate", st.formats["example.com"].html.includes("alert-danger") && !st.formats["example.com"].html.includes("totally-different-toast"));

  ({ w, st } = env({ autoLearn: false, formats: {} }));
  w.document.getElementById("email").value = "someone@example.com";
  w.document.getElementById("pw").value = "wrong";
  click(w, "go");
  const banner3 = w.document.createElement("div");
  banner3.className = "alert alert-danger"; banner3.setAttribute("role", "alert");
  banner3.setAttribute("style", "color:#b00020"); banner3.textContent = "nope";
  w.document.getElementById("f").appendChild(banner3);
  await wait(60);
  t("auto-learn disabled: nothing is learned", Object.keys(st.formats).length === 0);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exitCode = fail ? 1 : 0;
})();
