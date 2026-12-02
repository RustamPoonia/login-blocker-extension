// Login Guard - learn.js: watches real login failures and learns the site's own
// error-message format (structure + style), so a blocked attempt can be shown
// in that same format later. The text shown is always the message the user set.
(() => {
  const NS = (window.__lg = window.__lg || {});
  const STYLE_PROPS = [
    "color", "background-color", "border", "border-color", "border-width",
    "border-style", "border-radius", "box-shadow", "font-family", "font-size",
    "font-weight", "line-height", "padding", "margin", "text-align", "display",
    "position", "top", "left", "right", "bottom", "width", "max-width",
    "min-width", "z-index", "opacity", "gap",
  ];
  const DENYLIST = /cookie|consent|subscribe|newsletter|privacy policy|terms of service|sign up for|download our app|advertisement|promo\s*code|discount|%\s*off|marketing/i;
  const STRIP_TAGS = ["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "LINK", "META", "FORM", "INPUT", "TEXTAREA", "SELECT", "OPTION", "IMG"];
  const NEUTRALIZE_TAGS = ["A", "BUTTON"];

  function pickStyle(el) {
    const cs = getComputedStyle(el);
    return STYLE_PROPS.map((p) => p + ":" + cs.getPropertyValue(p)).join(";");
  }

  function looksLikeError(el) {
    const hay = ((el.getAttribute("class") || "") + " " + (el.getAttribute("role") || "") + " " + (el.id || "")).toLowerCase();
    if (/error|alert|danger|invalid|toast|warn|fail/i.test(hay)) return true;
    const cs = getComputedStyle(el);
    const m = (cs.color + cs.backgroundColor + cs.borderColor).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (m) {
      const [r, g, b] = m.slice(1).map(Number);
      if (r > 140 && r - g > 40 && r - b > 40) return true;
    }
    return false;
  }

  function isVisible(el) {
    const cs = getComputedStyle(el);
    return cs.display !== "none" && cs.visibility !== "hidden";
  }

  function isDenied(el) {
    const text = (el.textContent || "");
    const cls = el.getAttribute("class") || "";
    return DENYLIST.test(text) || DENYLIST.test(cls);
  }

  function treeDistance(a, b) {
    const chain = [];
    for (let n = a; n; n = n.parentElement) chain.push(n);
    let d = 0;
    for (let n = b; n; n = n.parentElement, d++) {
      const idx = chain.indexOf(n);
      if (idx !== -1) return idx + d;
    }
    return Infinity;
  }

  function buildSelector(el, root) {
    const parts = [];
    let node = el, depth = 0;
    while (node && node !== root && node.nodeType === 1 && depth < 5) {
      if (node.id) { parts.unshift("#" + CSS.escape(node.id)); break; }
      const parent = node.parentElement;
      if (!parent) break;
      const sibs = [...parent.children].filter((c) => c.tagName === node.tagName);
      const idx = sibs.indexOf(node) + 1;
      parts.unshift(node.tagName.toLowerCase() + (sibs.length > 1 ? ":nth-of-type(" + idx + ")" : ""));
      node = parent; depth++;
    }
    return parts.join(" > ") || null;
  }

  function biggestTextNode(el) {
    let best = null, bestLen = 0;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      const len = n.textContent.trim().length;
      if (len > bestLen) { bestLen = len; best = n; }
    }
    return best;
  }

  NS.scoreCandidates = function (addedNodes, anchor) {
    const qualifying = [];
    addedNodes.forEach((n) => {
      if (n.nodeType !== 1) return;
      [n, ...n.querySelectorAll("*")].forEach((el) => {
        if (el.id && /^cps-guard/.test(el.id)) return;
        if (!isVisible(el)) return;
        if (isDenied(el)) return;
        let score = 0;
        if (looksLikeError(el)) score += 3;
        if (el.getAttribute("role") === "alert") score += 2;
        const len = (el.textContent || "").trim().length;
        if (len > 3 && len < 300) score += 1;
        if (anchor && treeDistance(anchor, el) <= 5) score += 1;
        if (score >= 3) qualifying.push({ el, score });
      });
    });
    if (!qualifying.length) return null;
    const els = qualifying.map((q) => q.el);
    const innermost = qualifying.filter((q) => !els.some((other) => other !== q.el && q.el.contains(other)));
    innermost.sort((a, b) =>
      a.el.querySelectorAll("*").length - b.el.querySelectorAll("*").length || b.score - a.score);
    let chosen = innermost[0].el;
    while (chosen && (chosen.tagName === "A" || chosen.tagName === "BUTTON") && chosen.parentElement) {
      chosen = chosen.parentElement;
    }
    return chosen;
  };

  function asSpan(n) {
    const span = document.createElement("span");
    span.innerHTML = n.innerHTML;
    const cls = n.getAttribute("class");
    const style = n.getAttribute("style");
    if (cls) span.setAttribute("class", cls);
    if (style) span.setAttribute("style", style);
    return span;
  }

  function sanitize(root) {
    STRIP_TAGS.forEach((tag) => root.querySelectorAll(tag).forEach((n) => n.remove()));
    if (STRIP_TAGS.includes(root.tagName)) return null;
    if (NEUTRALIZE_TAGS.includes(root.tagName)) root = asSpan(root);
    NEUTRALIZE_TAGS.forEach((tag) => {
      root.querySelectorAll(tag).forEach((n) => n.replaceWith(asSpan(n)));
    });
    [root, ...root.querySelectorAll("*")].forEach((n) => {
      n.removeAttribute("id");
      n.removeAttribute("name");
      [...n.attributes].forEach((a) => {
        if (/^on/i.test(a.name) || a.name === "href" || a.name === "src" || a.name === "xlink:href") {
          n.removeAttribute(a.name);
        }
      });
    });
    return root;
  }

  NS.capture = function (el) {
    const clone = el.cloneNode(true);
    const origAll = [el, ...el.querySelectorAll("*")];
    const cloneAll = [clone, ...clone.querySelectorAll("*")];
    cloneAll.forEach((node, i) => { if (origAll[i]) node.setAttribute("style", pickStyle(origAll[i])); });

    const safe = sanitize(clone);
    if (!safe) return null;

    const slot = biggestTextNode(safe);
    if (slot) slot.textContent = "{{LG_MESSAGE}}";
    else return null;

    const cs = getComputedStyle(el);
    const fixed = cs.position === "fixed" || cs.position === "absolute";
    const form = el.closest("form");
    const parent = el.parentElement;

    return {
      html: safe.outerHTML,
      tag: safe.tagName,
      fixed,
      anchorSelector: fixed ? null : buildSelector(parent, form || document.body),
      index: parent ? [...parent.children].indexOf(el) : 0,
      learnedAt: Date.now(),
    };
  };

  const PARSE_CONTEXT = {
    TD: "tr", TH: "tr", TR: "tbody", TBODY: "table", THEAD: "table",
    TFOOT: "table", COL: "colgroup", COLGROUP: "table", LI: "ul", OPTION: "select",
  };
  function parseInContext(html, tagName) {
    const ctxEl = document.createElement(PARSE_CONTEXT[tagName] || "div");
    document.body.appendChild(ctxEl);
    const range = document.createRange();
    range.selectNodeContents(ctxEl);
    const frag = range.createContextualFragment(html);
    ctxEl.remove();
    return frag.firstElementChild;
  }

  NS.render = function (record, message) {
    const el = parseInContext(record.html, record.tag || "");
    if (!el) return null;
    el.setAttribute("data-cps-guard-learned", "1");

    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      if (n.textContent.includes("{{LG_MESSAGE}}")) {
        n.textContent = n.textContent.replace("{{LG_MESSAGE}}", message);
        break;
      }
    }

    const close = document.createElement("span");
    close.textContent = "\u00d7";
    close.setAttribute("aria-label", "Dismiss");
    close.setAttribute("data-cps-guard-dismiss", "1");
    close.style.cssText = "cursor:pointer;float:right;margin-left:8px;opacity:.65;font:14px/1 system-ui,sans-serif";
    close.addEventListener("click", () => el.remove());
    el.insertBefore(close, el.firstChild);

    if (record.fixed) {
      el.style.zIndex = "2147483647";
      document.body.appendChild(el);
    } else {
      let parent = record.anchorSelector ? document.querySelector(record.anchorSelector) : null;
      if (!parent) parent = document.querySelector("form") || document.body;
      const ref = parent.children[record.index];
      if (ref) parent.insertBefore(el, ref); else parent.appendChild(el);
    }
    return el;
  };
})();
