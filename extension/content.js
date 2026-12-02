// Login Guard - content script (isolated world)
(() => {
  let blocked = [];
  let enabled = true;
  let message = "Unable to complete sign-in on this system. Please try again later or contact your administrator.";
  let formats = {};
  let autoLearn = true;

  const inScope = (sites) => {
    const host = location.hostname.toLowerCase();
    return !sites.length || sites.some((s) => host === s || host.endsWith("." + s));
  };

  const load = () =>
    chrome.storage.local.get({ blocked: [], enabled: true, sites: [], message, formats: {}, autoLearn: true }, (d) => {
      blocked = (d.blocked || []).map((s) => s.trim().toLowerCase());
      enabled = d.enabled !== false && inScope(d.sites || []);
      message = d.message || message;
      formats = d.formats || {};
      autoLearn = d.autoLearn !== false;
      document.documentElement.setAttribute("data-cps-guard", blocked.join("\n"));
      document.documentElement.setAttribute("data-cps-guard-on", enabled ? "1" : "0");
    });
  load();
  console.log('[Login Guard] active');
  window.addEventListener('cps-guard-block', () => showError(message));
  chrome.storage.onChanged.addListener(load);

  // Scopes the search to the form/dialog the event happened in, so a second,
  // unrelated login or signup form elsewhere on the page isn't matched instead.
  function findScope(target) {
    if (!target || !target.closest) return document;
    return target.closest('form') ||
      target.closest('[role="dialog"], .modal, .popup, .login, .login-popup, .login-form') ||
      document;
  }

  // The username box is the text/email input that sits just before the password box.
  function findFields(scope) {
    const root = scope || document;
    const pwd = root.querySelector('input[type="password"]') ||
      [...root.querySelectorAll("input")].find((i) =>
        /pass/i.test((i.name || "") + (i.id || "") + (i.placeholder || "")));
    if (!pwd) return {};
    const formRoot = pwd.closest("form") || root;
    const inputs = [...formRoot.querySelectorAll(
      'input[type="email"], input[type="text"], input:not([type])'
    )].filter((i) => i !== pwd && i.compareDocumentPosition(pwd) & Node.DOCUMENT_POSITION_FOLLOWING);
    return { user: inputs[inputs.length - 1], pwd };
  }

  // Watches the page for a few seconds after a REAL (non-blocked) login attempt,
  // so a failure the site itself shows can be learned as that site's error format.
  let watching = false;
  function watchForError(anchor) {
    if (watching || !autoLearn || !window.__lg) return;
    const host = location.hostname;
    const prev = formats[host];
    if (prev && prev.frozen) return;
    watching = true;
    const obs = new MutationObserver((muts) => {
      const added = muts.flatMap((m) => [...m.addedNodes]);
      if (!added.length) return;
      const cand = window.__lg.scoreCandidates(added, anchor);
      if (cand) {
        const record = window.__lg.capture(cand);
        if (record && !(prev && prev.frozen)) {
          formats = { ...formats, [host]: { ...record, frozen: !!(prev && prev.frozen) } };
          chrome.storage.local.set({ formats });
        }
        cleanup();
      }
    });
    obs.observe(document.body, { childList: true, subtree: true });
    setTimeout(cleanup, 4000);
    function cleanup() { obs.disconnect(); watching = false; }
  }

  function showError(msg) {
    const record = formats[location.hostname];
    if (record && window.__lg) {
      const el = window.__lg.render(record, msg);
      if (el) { setTimeout(() => el.remove(), 8000); return; }
    }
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
    const scope = findScope(e.target);
    const { user, pwd } = findFields(scope);
    if (!user || !pwd) return;
    const anchor = pwd.closest("form") || pwd;
    if (!enabled) { watchForError(anchor); return; }
    if (blocked.includes(user.value.trim().toLowerCase())) {
      e.preventDefault();
      e.stopImmediatePropagation();
      pwd.value = "";
      pwd.dispatchEvent(new Event("input", { bubbles: true }));
      showError(message);
    } else {
      watchForError(anchor);
    }
  }

  document.addEventListener("submit", check, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Enter") check(e); }, true);
  document.addEventListener("click", (e) => {
    const btn = e.target.closest('button, input[type="submit"], input[type="button"]');
    if (btn && /sign\s*in|log\s*in/i.test(btn.innerText || btn.textContent || btn.value || "")) check(e);
  }, true);
})();
