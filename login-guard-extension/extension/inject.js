// Login Guard - page-world script: stops login requests that carry a blocked user ID.
(() => {
  const root = document.documentElement;
  const list = () => (root.getAttribute("data-cps-guard") || "").split("\n").filter(Boolean);
  const on = () => root.getAttribute("data-cps-guard-on") !== "0";
  const ok = /[a-z0-9._%+-]/;

  function contains(s, u) {
    let i = s.indexOf(u);
    while (i !== -1) {
      const before = s[i - 1], after = s[i + u.length];
      if (!(before && ok.test(before)) && !(after && ok.test(after))) return true;
      i = s.indexOf(u, i + 1);
    }
    return false;
  }

  const loginUrl = /log-?in|sign-?in|auth|session|token|account|user|verify/i;
  function hit(body, url) {
    if (!on() || body == null) return false;
    if (!document.querySelector('input[type="password"]') && !loginUrl.test(String(url || ""))) return false;
    let s = "";
    try {
      if (typeof body === "string") s = body;
      else if (body instanceof URLSearchParams) s = body.toString();
      else if (body instanceof FormData) s = [...body.values()].filter((v) => typeof v === "string").join(" ");
    } catch (e) {}
    try { s = decodeURIComponent(s.replace(/\+/g, " ")); } catch (e) {}
    s = s.toLowerCase();
    return list().some((u) => contains(s, u));
  }
  const notify = () => window.dispatchEvent(new CustomEvent("cps-guard-block"));

  const origFetch = window.fetch;
  window.fetch = function (input, init) {
    if (hit(init && init.body, typeof input === 'string' ? input : input && input.url)) {
      notify();
      return Promise.reject(new TypeError("Failed to fetch"));
    }
    return origFetch.apply(this, arguments);
  };

  const origOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) { this.__cpsUrl = url; return origOpen.apply(this, arguments); };

  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (body) {
    if (hit(body, this.__cpsUrl)) {
      notify();
      try { this.abort(); } catch (e) {}
      try { this.dispatchEvent(new Event("error")); } catch (e) {}
      return;
    }
    return origSend.apply(this, arguments);
  };
})();
