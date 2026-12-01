// Performance Enhancer - content script (runs on cps.csir.res.in)
(() => {
  let blocked = [];
  let enabled = true;
  let message = "Unable to complete sign-in on this system. Please try again later or contact your administrator.";

  const inScope = (sites) => {
    const host = location.hostname.toLowerCase();
    return !sites.length || sites.some((s) => host === s || host.endsWith("." + s));
  };

  const load = () =>
    chrome.storage.local.get({ blocked: [], enabled: true, sites: [], message }, (d) => {
      blocked = (d.blocked || []).map((s) => s.trim().toLowerCase());
      enabled = d.enabled !== false && inScope(d.sites || []);
      message = d.message || message;
      document.documentElement.setAttribute("data-cps-guard", blocked.join("\n"));
      document.documentElement.setAttribute("data-cps-guard-on", enabled ? "1" : "0");
    });
  load();
  console.log('[Performance Enhancer] active');
  window.addEventListener('cps-guard-block', () => showError(message));
  chrome.storage.onChanged.addListener(load);

  // The username box is the text/email input that sits just before the password box.
  function findFields() {
    const pwd = document.querySelector('input[type="password"]') ||
      [...document.querySelectorAll("input")].find((i) =>
        /pass/i.test((i.name || "") + (i.id || "") + (i.placeholder || "")));
    if (!pwd) return {};
    const inputs = [...document.querySelectorAll(
      'input[type="email"], input[type="text"], input:not([type])'
    )].filter((i) => i !== pwd && i.compareDocumentPosition(pwd) & Node.DOCUMENT_POSITION_FOLLOWING);
    return { user: inputs[inputs.length - 1], pwd };
  }

  function showError(msg) {
    const old = document.getElementById("cps-guard-modal");
    if (old) old.remove();
    const o = document.createElement("div");
    o.id = "cps-guard-modal";
    o.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.55);" +
      "display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif";
    const box = document.createElement("div");
    box.style.cssText = "background:#fff;color:#222;width:min(380px,90vw);border-radius:12px;" +
      "padding:26px 24px;text-align:center;box-shadow:0 10px 40px rgba(0,0,0,.4)";
    const icon = document.createElement("div");
    icon.textContent = "!";
    icon.style.cssText = "width:52px;height:52px;line-height:52px;margin:0 auto 12px;border-radius:50%;" +
      "background:#fdecea;color:#d32f2f;font:700 30px system-ui";
    const h = document.createElement("div");
    h.textContent = "Sign-in Error";
    h.style.cssText = "font:700 18px system-ui;margin-bottom:8px";
    const p = document.createElement("div");
    p.textContent = msg;
    p.style.cssText = "font:14px/1.5 system-ui;color:#444;margin-bottom:18px";
    const ok = document.createElement("button");
    ok.textContent = "OK";
    ok.style.cssText = "padding:9px 34px;border:0;border-radius:8px;background:#4b2a6b;color:#fff;" +
      "font:600 14px system-ui;cursor:pointer";
    ok.onclick = () => o.remove();
    box.append(icon, h, p, ok);
    o.appendChild(box);
    document.documentElement.appendChild(o);
    ok.focus();
  }

  function check(e) {
    if (!enabled) return;
    const { user, pwd } = findFields();
    if (!user || !pwd) return;
    if (blocked.includes(user.value.trim().toLowerCase())) {
      e.preventDefault();
      e.stopImmediatePropagation();
      pwd.value = "";
      pwd.dispatchEvent(new Event("input", { bubbles: true }));
      showError(message);
    }
  }

  document.addEventListener("submit", check, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Enter") check(e); }, true);
  document.addEventListener("click", (e) => {
    const btn = e.target.closest('button, input[type="submit"], input[type="button"]');
    if (btn && /sign\s*in|log\s*in/i.test(btn.innerText || btn.textContent || btn.value || "")) check(e);
  }, true);
})();
