/* CGI Auckland website: display settings, menus, tabs, highlights, ticker, announcement pop-up,
   assistant, checklists and fees, search. No tracking and no cookies; nothing typed leaves the browser. */
(function () {
  "use strict";
  var doc = document.documentElement;
  var reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  function all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function pageUrl(u) { return u === "" || /\/$/.test(u) ? u + "index.html" : u; }
  function isDesktop() { return !!(window.matchMedia && window.matchMedia("(min-width: 60rem)").matches); }
  function localISO(d) {
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + "-" + (m < 10 ? "0" : "") + m + "-" + (day < 10 ? "0" : "") + day;
  }

  /* ---- display settings (text size, contrast), remembered in this browser only ---- */
  function load() { try { return JSON.parse(localStorage.getItem("cgi-display") || "{}"); } catch (e) { return {}; } }
  function save(s) { try { localStorage.setItem("cgi-display", JSON.stringify(s)); } catch (e) { /* storage unavailable */ } }
  var settings = load();
  function apply() {
    if (settings.size) doc.setAttribute("data-size", settings.size); else doc.removeAttribute("data-size");
    if (settings.contrast) doc.setAttribute("data-contrast", settings.contrast); else doc.removeAttribute("data-contrast");
    all("button[data-size]").forEach(function (b) {
      b.setAttribute("aria-pressed", String((b.getAttribute("data-size") || "") === (settings.size || "")));
    });
    all("button[data-contrast]").forEach(function (b) { b.setAttribute("aria-pressed", String(settings.contrast === "high")); });
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest("button") : null;
    if (!b) return;
    if (b.hasAttribute("data-size")) { settings.size = b.getAttribute("data-size") || ""; save(settings); apply(); }
    else if (b.hasAttribute("data-contrast")) { settings.contrast = settings.contrast === "high" ? "" : "high"; save(settings); apply(); }
    else if (b.hasAttribute("data-print")) {
      if (b.getAttribute("data-print") === "checklist") {
        /* print only the checklist; the class comes off again once the print dialog closes */
        var root = document.documentElement;
        root.classList.add("print-checklist");
        window.addEventListener("afterprint", function done() {
          root.classList.remove("print-checklist");
          window.removeEventListener("afterprint", done);
        });
      }
      window.print();
    }
    else if (b.classList.contains("utils-btn")) {
      var box = document.getElementById(b.getAttribute("aria-controls"));
      var shown = b.getAttribute("aria-expanded") !== "true";
      b.setAttribute("aria-expanded", String(shown));
      if (box) box.classList.toggle("open", shown);
    }
    else if (b.classList.contains("menu-btn")) {
      var nav = document.getElementById(b.getAttribute("aria-controls"));
      var open = b.getAttribute("aria-expanded") !== "true";
      b.setAttribute("aria-expanded", String(open));
      if (nav) nav.classList.toggle("open", open);
    }
  });
  apply();

  /* ---- main menu dropdowns ---- */
  var navItems = all(".nav-item");
  /* menus open when the mouse points at them (desktop with a mouse); a click or the keyboard still opens and closes them */
  var canHover = !!(window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches);
  function closeMenus(except) {
    navItems.forEach(function (li) {
      if (li === except) return;
      li.classList.remove("open");
      li._byHover = false;
      var b = li.querySelector(".nav-btn");
      if (b) b.setAttribute("aria-expanded", "false");
    });
  }

  /* Consular Services: the sections on the left, the pages of the section pointed at (or focused) beside them;
     on phones each section has its own button that shows its pages underneath */
  all(".nav-mega").forEach(function (panel) {
    var items = [].slice.call(panel.querySelectorAll(".mega-item"));
    var owner = panel.parentNode;
    if (owner && owner.classList) owner.classList.add("has-mega");
    var here = null, best = 0, path = location.pathname.replace(/index\.html$/, "");
    items.forEach(function (it) {
      var a = it.querySelector(".mega-sec");
      var p = a ? a.pathname.replace(/index\.html$/, "") : "";
      if (it.querySelector(".mega-pane") && p && path.indexOf(p) === 0 && p.length > best) { here = it; best = p.length; }
    });
    var first = items.filter(function (it) { return it.querySelector(".mega-pane"); })[0];
    function activate(it) {
      if (!it || !it.querySelector(".mega-pane")) return;
      items.forEach(function (x) { x.classList.toggle("is-active", x === it); });
      var pane = it.querySelector(".mega-pane");
      panel.style.minHeight = isDesktop() && pane.offsetHeight ? pane.offsetHeight + "px" : "";
    }
    panel._reset = function () { activate(here || first); };
    var t = null;
    items.forEach(function (it) {
      it.addEventListener("mouseenter", function () {
        if (!isDesktop()) return;
        clearTimeout(t);
        t = setTimeout(function () { activate(it); }, 120);   /* a short pause, so moving across to the pages does not switch sections */
      });
      it.addEventListener("mouseleave", function () { clearTimeout(t); });
      it.addEventListener("focusin", function () { if (isDesktop()) { clearTimeout(t); activate(it); } });
      var tog = it.querySelector(".mega-tog");
      if (tog) tog.addEventListener("click", function () {
        var open = tog.getAttribute("aria-expanded") !== "true";
        tog.setAttribute("aria-expanded", String(open));
        it.classList.toggle("is-open", open);
      });
    });
  });
  function opened(li) {
    var panel = li.querySelector(".nav-mega");
    if (panel && panel._reset) panel._reset();
  }

  navItems.forEach(function (li) {
    var b = li.querySelector(".nav-btn");
    if (!b) return;
    b.addEventListener("click", function () {
      if (li._byHover && li.classList.contains("open")) { li._byHover = false; return; }   /* clicking a menu opened by pointing keeps it open */
      var open = !li.classList.contains("open");
      closeMenus(li);
      li.classList.toggle("open", open);
      b.setAttribute("aria-expanded", String(open));
      if (open) opened(li);
    });
    li.addEventListener("mouseenter", function () {
      if (!canHover || !isDesktop()) return;
      clearTimeout(li._t);
      li._t = setTimeout(function () {
        if (li.classList.contains("open")) return;
        closeMenus(li);
        li.classList.add("open"); li._byHover = true;
        b.setAttribute("aria-expanded", "true");
        opened(li);
      }, 100);
    });
    li.addEventListener("mouseleave", function () {
      if (!canHover || !isDesktop()) return;
      clearTimeout(li._t);
      if (!li._byHover) return;   /* opened by a click or the keyboard: stays open until closed */
      li._t = setTimeout(function () { li.classList.remove("open"); li._byHover = false; b.setAttribute("aria-expanded", "false"); }, 300);
    });
    li.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && li.classList.contains("open")) { closeMenus(); b.focus(); }
    });
    li.addEventListener("focusout", function (e) {
      if (isDesktop() && e.relatedTarget && !li.contains(e.relatedTarget)) { li.classList.remove("open"); b.setAttribute("aria-expanded", "false"); }
    });
  });
  document.addEventListener("click", function (e) {
    if (!e.target.closest || !e.target.closest(".nav-item")) closeMenus();
  });

  /* ---- tabs ---- */
  all("[data-tabs]").forEach(function (box) {
    var tabs = all('[role="tab"]', box);
    function select(t, focus) {
      tabs.forEach(function (x) {
        var on = x === t;
        x.setAttribute("aria-selected", String(on));
        x.tabIndex = on ? 0 : -1;
        var p = document.getElementById(x.getAttribute("aria-controls"));
        if (p) p.hidden = !on;
      });
      if (focus) t.focus();
    }
    tabs.forEach(function (t, i) {
      t.addEventListener("click", function () { select(t); });
      t.addEventListener("keydown", function (e) {
        var n = null;
        if (e.key === "ArrowRight") n = tabs[(i + 1) % tabs.length];
        else if (e.key === "ArrowLeft") n = tabs[(i - 1 + tabs.length) % tabs.length];
        else if (e.key === "Home") n = tabs[0];
        else if (e.key === "End") n = tabs[tabs.length - 1];
        if (n) { e.preventDefault(); select(n, true); }
      });
    });
  });

  /* ---- highlights carousel: rotates every 7 seconds unless paused, stops for reduced motion ---- */
  var hl = document.querySelector(".hl");
  if (hl) {
    var slides = all(".slide", hl), dots = all(".dot", hl), idx = 0, timer = null;
    var pauseBtn = hl.querySelector('[data-hl="pause"]'), pauseLabel = hl.querySelector(".hl-pause-label");
    var holder = hl.querySelector(".hl-slides");
    var userPaused = reduce;
    var show = function (n) {
      idx = (n + slides.length) % slides.length;
      slides.forEach(function (s, i) { s.hidden = i !== idx; });
      dots.forEach(function (d, i) { if (i === idx) d.setAttribute("aria-current", "true"); else d.removeAttribute("aria-current"); });
    };
    var stop = function () { if (timer) { clearInterval(timer); timer = null; } };
    var play = function () { stop(); if (!userPaused && slides.length > 1) timer = setInterval(function () { show(idx + 1); }, 7000); };
    var setPaused = function (p) {
      userPaused = p;
      if (pauseBtn) pauseBtn.setAttribute("aria-pressed", String(p));
      if (pauseLabel) pauseLabel.textContent = p ? "Play" : "Pause";
      if (holder) holder.setAttribute("aria-live", p ? "polite" : "off");
      if (p) stop(); else play();
    };
    hl.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("button") : null;
      if (!b) return;
      var act = b.getAttribute("data-hl");
      if (act === "prev") { setPaused(true); show(idx - 1); }
      else if (act === "next") { setPaused(true); show(idx + 1); }
      else if (act === "pause") { setPaused(!userPaused); }
      else if (b.hasAttribute("data-slide")) { setPaused(true); show(parseInt(b.getAttribute("data-slide"), 10)); }
    });
    hl.addEventListener("mouseenter", stop);
    hl.addEventListener("mouseleave", play);
    hl.addEventListener("focusin", stop);
    hl.addEventListener("focusout", function (e) { if (!hl.contains(e.relatedTarget)) play(); });
    setPaused(userPaused);
  }

  /* ---- ticker and portal banners: scroll unless paused or reduced motion ---- */
  all(".ticker, .portals").forEach(function (box) {
    var track = box.querySelector(".ticker-track, .portals-track");
    var btn = box.querySelector("[data-marquee-toggle]");
    if (!track) return;
    if (reduce) { if (btn) btn.hidden = true; return; }
    Array.prototype.slice.call(track.children).forEach(function (li) {
      var c = li.cloneNode(true);
      c.setAttribute("aria-hidden", "true");
      all("a, button", c).forEach(function (a) { a.tabIndex = -1; });
      track.appendChild(c);
    });
    track.style.animationDuration = Math.max(20, Math.round(track.scrollWidth / 2 / 45)) + "s";
    box.classList.add("marquee-ready");
    if (btn) btn.addEventListener("click", function () {
      var p = box.classList.toggle("paused");
      btn.setAttribute("aria-pressed", String(p));
      var label = btn.querySelector("span:last-child");
      if (label) label.textContent = p ? "Play" : "Pause";
    });
  });

  /* ---- home page: the jurisdiction choice first (as on the official website), then any current announcement ---- */
  var today = localISO(new Date());
  var popRoot = document.getElementById("popup-root");
  function jurisdictionSeen() {
    try {
      return !!(localStorage.getItem("jurisdiction_seen") || localStorage.getItem("preferred_jurisdiction") ||
        sessionStorage.getItem("jurisdiction_session_seen"));
    } catch (e) { return true; /* no storage: do not ask on every visit */ }
  }
  function announce() {
    if (!popRoot || !window.CGI_ANNOUNCEMENTS) return;
    var current = window.CGI_ANNOUNCEMENTS.filter(function (a) { return a.start <= today && today <= a.end; })[0];
    var seen = false;
    try { seen = !!(current && localStorage.getItem("cgi-popup-" + current.id)); } catch (e) { seen = false; }
    if (current && !seen) openPopup(current);
  }
  if (popRoot && popRoot.hasAttribute("data-jurisdiction") && !jurisdictionSeen()) openJurisdiction(announce);
  else announce();

  function trapTab(e, dlg) {
    var f = all("a[href], button, input", dlg), first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || !dlg.contains(document.activeElement) ||
        document.activeElement === dlg.querySelector("[tabindex='-1']"))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  function openJurisdiction(next) {
    var before = document.activeElement;
    var bd = document.createElement("div");
    bd.className = "popup-backdrop";
    bd.innerHTML = '<div class="popup jdlg" role="dialog" aria-modal="true" aria-labelledby="jd-h" aria-describedby="jd-d">' +
      '<p class="jd-org">Consulate General of India<span>Auckland</span></p>' +
      '<h2 id="jd-h" tabindex="-1">Please select your consular jurisdiction</h2>' +
      '<p id="jd-d">Please select the region where you ordinarily reside.</p>' +
      '<div class="jd-opts">' +
      '<div class="jd-opt"><h3>Northland, Auckland or Waikato Region</h3>' +
      '<p>If you ordinarily reside in Northland, Auckland or Waikato Region, your consular jurisdiction is the <strong>Consulate General of India, Auckland.</strong></p>' +
      '<button type="button" class="btn jd-go">Continue to CGI Auckland</button></div>' +
      '<p class="jd-or" aria-hidden="true">or</p>' +
      '<div class="jd-opt"><h3>All other regions of New Zealand, Samoa, Niue, Vanuatu and Cook Islands</h3>' +
      '<p>If you ordinarily reside in any other region of New Zealand, or in Samoa, Niue, Vanuatu or the Cook Islands, your consular jurisdiction is the <strong>High Commission of India, Wellington.</strong></p>' +
      '<a class="btn btn--secondary jd-out" href="https://www.hciwellington.gov.in/">Visit HCI Wellington website</a></div>' +
      "</div>" +
      '<p class="jd-rem"><input type="checkbox" id="jd-rem"><label for="jd-rem">Remember my selection on this device</label></p>' +
      "</div>";
    document.body.appendChild(bd);
    var dlg = bd.querySelector(".jdlg"), rem = bd.querySelector("#jd-rem");
    function store(choice) {
      try {
        if (rem.checked) { localStorage.setItem("preferred_jurisdiction", choice); localStorage.setItem("jurisdiction_seen", "true"); }
        else sessionStorage.setItem("jurisdiction_session_seen", "true");
      } catch (e) { /* storage unavailable */ }
    }
    function close() {
      store("auckland");
      document.removeEventListener("keydown", onKey, true);
      if (bd.parentNode) bd.parentNode.removeChild(bd);
      if (before && before.focus) before.focus();
      if (next) next();
    }
    function onKey(e) {
      if (e.key === "Escape") { e.preventDefault(); close(); return; }
      if (e.key === "Tab") trapTab(e, dlg);
    }
    bd.querySelector(".jd-go").addEventListener("click", close);
    bd.querySelector(".jd-out").addEventListener("click", function () { store("wellington"); });
    document.addEventListener("keydown", onKey, true);
    dlg.querySelector("#jd-h").focus();
  }

  function openPopup(a) {
    var before = document.activeElement;
    var bd = document.createElement("div");
    bd.className = "popup-backdrop";
    bd.innerHTML = '<div class="popup" role="dialog" aria-modal="true" aria-labelledby="popup-h">' +
      '<button type="button" class="popup-close">Close <span aria-hidden="true">(X)</span></button>' +
      '<h2 id="popup-h">' + esc(a.title) + "</h2>" +
      '<p class="im">Announcement of ' + esc(a.date_shown) + "</p>" +
      '<p><a class="ext" href="' + esc(a.link) + '" target="_blank" rel="noopener noreferrer">' + esc(a.linkText) +
      '<span class="vh"> (opens in a new tab)</span></a></p></div>';
    document.body.appendChild(bd);
    var dlg = bd.querySelector(".popup"), close = bd.querySelector(".popup-close");
    function done() {
      try { localStorage.setItem("cgi-popup-" + a.id, "1"); } catch (e) { /* storage unavailable */ }
      document.removeEventListener("keydown", onKey, true);
      if (bd.parentNode) bd.parentNode.removeChild(bd);
      if (before && before.focus) before.focus();
    }
    function onKey(e) {
      if (e.key === "Escape") { e.preventDefault(); done(); return; }
      if (e.key === "Tab") trapTab(e, dlg);
    }
    close.addEventListener("click", done);
    bd.addEventListener("click", function (e) { if (e.target === bd) done(); });
    document.addEventListener("keydown", onKey, true);
    close.focus();
  }

  /* ---- archives: pop-ups whose dates have passed since the site was built ---- */
  var arch = document.getElementById("archive-live");
  if (arch && window.CGI_ANNOUNCEMENTS) {
    var built = arch.getAttribute("data-built") || "";
    var gone = window.CGI_ANNOUNCEMENTS.filter(function (a) { return a.end < today && a.end >= built; });
    if (gone.length) {
      arch.innerHTML = '<section aria-labelledby="a-new"><h2 id="a-new">Pop-ups ended since this site was built</h2><ul class="items">' +
        gone.map(function (a) {
          return '<li><a class="ext" href="' + esc(a.link) + '" target="_blank" rel="noopener noreferrer">' + esc(a.title) +
            '<span class="vh"> (opens in a new tab)</span></a><span class="im">Shown until ' + esc(a.end) + "</span></li>";
        }).join("") + "</ul></section>";
    }
  }

  /* ---- search ranking, shared by the search page and the assistant ---- */
  var SYN = {
    renew: ["reissue", "renewal"], renewal: ["reissue", "renew"], reissue: ["renew"], replace: ["reissue", "lost", "damaged"],
    baby: ["child", "newborn", "birth", "minor"], newborn: ["child", "baby", "birth"], kid: ["child", "minor"], kids: ["child", "minor"],
    child: ["minor", "children"], children: ["minor", "child"], son: ["child", "minor"], daughter: ["child", "minor"],
    stolen: ["lost"], lost: ["stolen"], pcc: ["police", "clearance"], police: ["pcc", "clearance"],
    eoci: ["oci"], died: ["death", "deceased", "mortal"], dead: ["death"], death: ["died", "deceased", "mortal"], funeral: ["death", "mortal", "ashes"],
    pension: ["life", "pensioner"], pensioner: ["life", "pension"], attest: ["attestation"], attestation: ["attest"], notarise: ["attestation"],
    poa: ["power", "attorney"], citizenship: ["surrender", "citizen"], urgent: ["emergency"], emergency: ["urgent"],
    fee: ["fees", "cost", "payment"], fees: ["fee", "cost"], cost: ["fee", "fees"], price: ["fee", "fees"], pay: ["payment", "fee"],
    photo: ["photograph", "photos"], photograph: ["photo"], status: ["track", "processing"], track: ["status"],
    holiday: ["holidays", "closed"], closed: ["holidays"], hours: ["opening", "timings", "working"], address: ["contact"], phone: ["contact", "emergency"],
    where: ["track", "status"], nz: ["zealand"], zealand: ["nz"], eligibility: ["eligible", "who"], checklist: ["documents", "required"],
    document: ["documents"], documents: ["required"], evisa: ["visa"], working: ["hours", "office"],
    wife: ["spouse"], husband: ["spouse"], married: ["marriage"], divorced: ["divorce"], licence: ["license", "driving"], license: ["licence", "driving"]
  };
  var STOP = ["a", "an", "the", "my", "for", "to", "of", "in", "on", "and", "or", "i", "is", "do", "how", "can", "what", "need", "get", "want", "with", "me", "after"];
  function norm(s) {
    return (s || "").toLowerCase().replace(/e-oci/g, "eoci").replace(/e-visa/g, "evisa")
      .replace(/annexure\W{0,3}([a-j])\b/g, " annexure$1 annexure ").replace(/[^a-z0-9ऀ-ॿ]+/g, " ").trim();
  }
  function tokens(s) { return norm(s).split(" ").filter(function (t) { return t.length > 1 && STOP.indexOf(t) < 0; }); }
  function words(s) { return " " + norm(s) + " "; }
  function scoreDoc(d, qt) {
    var title = words(d.t), desc = words(d.d), kw = words(d.k), text = words(d.x);
    var total = 0, matched = 0;
    qt.forEach(function (t) {
      var best = 0;
      [[t, 1]].concat((SYN[t] || []).map(function (s) { return [s, 0.6]; })).forEach(function (pair) {
        var w = pair[0], f = pair[1], s = 0;
        var exact = " " + w + " ";
        if (title.indexOf(exact) >= 0) s += 12; else if (w.length > 3 && title.indexOf(" " + w) >= 0) s += 8;
        if (kw.indexOf(exact) >= 0) s += 7; else if (w.length > 3 && kw.indexOf(" " + w) >= 0) s += 4;
        if (desc.indexOf(exact) >= 0) s += 4;
        var n = text.split(exact).length - 1;
        s += Math.min(n, 6);
        if (s * f > best) best = s * f;
      });
      if (best > 0) matched++;
      total += best;
    });
    /* reward pages whose title, keywords or summary cover more of the query */
    var meta = title + kw + desc, covered = 0;
    qt.forEach(function (t) { if (meta.indexOf(" " + t + " ") >= 0 || (SYN[t] || []).some(function (x) { return meta.indexOf(" " + x + " ") >= 0; })) covered++; });
    total += covered * 6;
    if (qt.length > 1 && (title + " " + kw).indexOf(" " + qt.join(" ") + " ") >= 0) total += 15;
    return { score: total, all: matched === qt.length };
  }
  function rank(docs, q, limit) {
    var qt = tokens(q);
    if (!qt.length) qt = [norm(q)];
    var scored = docs.map(function (d) { var r = scoreDoc(d, qt); return { d: d, s: r.score, all: r.all }; })
      .filter(function (r) { return r.s > 0; });
    var strict = scored.filter(function (r) { return r.all; });
    var res = (strict.length ? strict : scored).sort(function (a, b) { return b.s - a.s; }).slice(0, limit || 25);
    res.strict = strict.length > 0;
    return res;
  }

  /* ---- assistant: answers only with pages from this website ---- */
  var chat = document.querySelector("[data-chat]");
  if (chat) {
    var cbtn = chat.querySelector(".chat-btn"), panel = chat.querySelector(".chat-panel"), log = chat.querySelector(".chat-log");
    var form = chat.querySelector(".chat-form"), input = chat.querySelector("#chat-q"), croot = chat.getAttribute("data-root") || "";
    var greeted = false, waiting = [], requested = false;
    var withIndex = function (cb) {
      if (window.CGI_SEARCH_INDEX) { cb(); return; }
      waiting.push(cb);
      if (requested) return;
      requested = true;
      var s = document.createElement("script");
      s.src = croot + "assets/search-index.js";
      s.onload = function () { var w = waiting; waiting = []; w.forEach(function (f) { f(); }); };
      s.onerror = function () { waiting = []; requested = false; say("a", "The website index could not load. Use the search box at the top instead."); };
      document.head.appendChild(s);
    };
    var say = function (who, html) {
      var d = document.createElement("div");
      d.className = "msg msg-" + who;
      d.innerHTML = who === "q" ? "<span>" + html + "</span>" : html;
      log.appendChild(d);
      log.scrollTop = log.scrollHeight;
    };
    var openChat = function (open) {
      panel.hidden = !open;
      cbtn.setAttribute("aria-expanded", String(open));
      if (open) {
        withIndex(function () { /* preload */ });
        if (!greeted) {
          say("a", "Ask about visas and e-Visas, passports, OCI eligibility, fees, document checklists, working hours or emergency helplines. Answers link to pages on this website.");
          greeted = true;
        }
        input.focus();
      } else {
        cbtn.focus();
      }
    };
    var PERSONAL = /([A-Z]\d{7})|(\b\d{6,}\b)|([^\s@]+@[^\s@]+\.[a-z]{2,})|(\+?\d[\d\s-]{8,}\d)/i;
    var answer = function (q) {
      say("q", esc(q));
      if (PERSONAL.test(q)) {
        say("a", "Please do not type passport numbers, application numbers, email addresses or phone numbers here. Ask your question without them.");
        return;
      }
      withIndex(function () {
        var res = rank(window.CGI_SEARCH_INDEX || [], q, 3);
        if (!res.length) {
          say("a", 'This website does not answer that. Try other words, or email <a href="mailto:cons.auckland@mea.gov.in">cons.auckland@mea.gov.in</a> about matters not covered online.');
          return;
        }
        say("a", (res.strict ? "These pages on this website answer that:" : "These pages on this website may help:") + "<ul>" + res.map(function (r) {
          return '<li><a href="' + esc(croot + pageUrl(r.d.u)) + '">' + esc(r.d.t) + '</a><span class="rs">' + esc(r.d.d) + "</span></li>";
        }).join("") + "</ul>");
      });
    };
    cbtn.addEventListener("click", function () { openChat(panel.hidden); });
    chat.querySelector(".chat-close").addEventListener("click", function () { openChat(false); });
    panel.addEventListener("keydown", function (e) { if (e.key === "Escape") openChat(false); });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var q = input.value.trim();
      if (!q) return;
      input.value = "";
      answer(q);
    });
    chat.addEventListener("click", function (e) {
      var c = e.target.closest ? e.target.closest(".chip") : null;
      if (c) answer(c.getAttribute("data-ask"));
    });
  }

  /* ---- checklists and fee calculators (Passport, Visa, OCI hubs) ---- */
  var T = window.CGI_TOOLS;
  function money(n) { return "NZ$" + n.toFixed(2); }
  function field(id, label, control) { return '<div><label for="' + id + '">' + label + "</label>" + control + "</div>"; }
  function select(id, options) {
    return '<select id="' + id + '">' + options.map(function (o, i) { return '<option value="' + i + '">' + esc(o) + "</option>"; }).join("") + "</select>";
  }
  function countField(id) { return field(id, "Number of applications", '<input id="' + id + '" type="number" min="1" max="20" value="1" inputmode="numeric">'); }
  function feeBox(each, count, note, src) {
    var html;
    if (each === null || each === undefined) html = "<p>" + esc(note || "No fee is listed for this choice.") + "</p>";
    else if (each === 0) html = '<p><span class="amt">Gratis</span> (no fee)</p>';
    else html = '<p><span class="amt">' + money(each * count) + "</span>" + (count > 1 ? " for " + count + " applications (" + money(each) + " each)" : "") + "</p>";
    return html + '<p class="ct-small">From the official fee table' + (src ? ' (<a class="ext" href="' + esc(src) + '" target="_blank" rel="noopener noreferrer">source<span class="vh"> (opens in a new tab)</span></a>)' : "") +
      ". Pay each application separately.</p>";
  }
  function docsBox(id, docs, page, title) {
    var link = '<a href="../' + esc(pageUrl(page)) + '">' + esc(title) + "</a>";
    if (!docs || !docs.length) return '<div class="ct-docs"><h3>Documents</h3><p>The documents are listed on the page ' + link + ".</p></div>";
    /* items are copied from the official page with their links (made safe when the site was built) */
    var refers = docs.some(function (d) { return /this page|\bbelow\b/i.test(d.t); });
    var n = 0;
    function opts(d) {
      return d.sub && d.sub.length ? '<ul class="ct-opts">' + d.sub.map(function (s) { return "<li>" + s.html + "</li>"; }).join("") + "</ul>" : "";
    }
    return '<div class="ct-docs"><h3>Document checklist</h3><p class="ct-small">Tick the documents as you collect them. Nothing is saved or sent.' +
      (refers ? " Items are copied word for word from the service page; where an item says \u201cthis page\u201d or \u201cbelow\u201d, it means that page." : "") +
      "</p><ul>" + docs.map(function (d) {
        if (d.h) return '<li class="ct-group"><h4>' + d.html + "</h4></li>";
        if (d.n) return '<li class="ct-note"><p>' + d.html + "</p>" + opts(d) + "</li>";
        var cid = id + "-d" + (n++);
        return '<li class="ct-item"><input type="checkbox" id="' + cid + '"><div><label for="' + cid + '">' + d.html + "</label>" + opts(d) + "</div></li>";
      }).join("") + "</ul>" +
      '<p>Full details and forms: ' + link + "</p></div>";
  }
  all("[data-tool-app]").forEach(function (app) {
    if (!T) return;
    var kind = app.getAttribute("data-tool-app");
    var out, cnt;
    if (kind === "passport" && T.passport) {
      var ps = T.passport.services;
      app.innerHTML = '<div class="ctool-row">' + field("pt-s", "Passport service", select("pt-s", ps.map(function (s) { return s.label; }))) +
        countField("pt-n") + '</div><div class="ct-out" aria-live="polite"></div>';
      out = app.querySelector(".ct-out");
      var ptRender = function () {
        var s = ps[+app.querySelector("#pt-s").value], n = Math.max(1, Math.min(20, parseInt(app.querySelector("#pt-n").value, 10) || 1));
        out.innerHTML = '<div class="ct-fee">' + feeBox(s.fee, n, s.feeText, T.passport.source) +
          (T.passport.effective ? '<p class="ct-small">Rates effective from ' + esc(T.passport.effective) + ".</p>" : "") + "</div>" +
          docsBox("pt", s.docs, s.page, s.title);
      };
      app.addEventListener("change", ptRender);
      app.addEventListener("input", ptRender);
      ptRender();
    } else if (kind === "visa" && T.visa) {
      var vt = T.visa.types, durs = T.visa.durations;
      app.innerHTML = '<div class="ctool-row">' + field("vt-t", "Visa type", select("vt-t", vt.map(function (t) { return t.label; }))) +
        field("vt-d", "Duration", select("vt-d", durs)) + countField("vt-n") + '</div><div class="ct-out" aria-live="polite"></div>';
      out = app.querySelector(".ct-out");
      var vtRender = function () {
        var t = vt[+app.querySelector("#vt-t").value], d = durs[+app.querySelector("#vt-d").value];
        var n = Math.max(1, Math.min(20, parseInt(app.querySelector("#vt-n").value, 10) || 1));
        var fee = t.fees[d];
        out.innerHTML = '<div class="ct-fee">' + feeBox(fee === undefined ? null : fee, n, "This visa type is not issued for this duration.", T.visa.source) +
          '<p class="ct-small">Fees for New Zealand passport holders. Other passports: <a class="ext" href="' + esc(T.visa.otherPassports) +
          '" target="_blank" rel="noopener noreferrer">fee schedule<span class="ftype">PDF</span><span class="vh"> (opens in a new tab)</span></a>.</p></div>' +
          docsBox("vt", t.docs, t.page, t.label.replace("*", "") + " visa");
      };
      app.addEventListener("change", vtRender);
      app.addEventListener("input", vtRender);
      vtRender();
    } else if (kind === "oci" && T.oci) {
      var os = T.oci.services;
      app.innerHTML = '<div class="ctool-row">' + field("oc-s", "OCI service", select("oc-s", os.map(function (s) { return s.label; }))) +
        '<div class="oc-opt"></div>' + countField("oc-n") + '</div><div class="ct-out" aria-live="polite"></div>';
      out = app.querySelector(".ct-out");
      var optBox = app.querySelector(".oc-opt");
      var lastService = -1;
      var ocRender = function () {
        var si = +app.querySelector("#oc-s").value, s = os[si];
        if (si !== lastService) {
          optBox.innerHTML = s.options.length > 1 ? field("oc-o", "Which applies?", select("oc-o", s.options.map(function (o) { return o.label; }))) : "";
          lastService = si;
        }
        var oi = app.querySelector("#oc-o") ? +app.querySelector("#oc-o").value : 0;
        var n = Math.max(1, Math.min(20, parseInt(app.querySelector("#oc-n").value, 10) || 1));
        out.innerHTML = '<div class="ct-fee"><p class="ct-small">' + esc(s.options[oi].label) + "</p>" + feeBox(s.options[oi].fee, n, "", T.oci.source) + "</div>" +
          docsBox("oc", s.docs, s.page, s.label);
      };
      app.addEventListener("change", ocRender);
      app.addEventListener("input", ocRender);
      ocRender();
    }
  });

  /* ---- search page ---- */
  var sapp = document.getElementById("search-app");
  if (!sapp) return;
  var params = new URLSearchParams(window.location.search);
  var q = (params.get("q") || "").trim();
  var sinput = document.getElementById("sq");
  if (sinput) sinput.value = q;
  var status = document.getElementById("search-status");
  var list = document.getElementById("search-results");
  var root = sapp.getAttribute("data-root") || "../";
  if (!q) { status.textContent = "Type what you need, for example: renew passport, e-OCI, visa fee."; return; }
  function render(docs) {
    var res = rank(docs, q, 25);
    if (!res.length) {
      status.textContent = "No pages match “" + q + "”. Try fewer or different words, or browse the services below.";
      return;
    }
    status.textContent = res.length + (res.length === 1 ? " page" : " pages") + " match “" + q + "”" + (res.strict ? "." : " (some of your words).");
    list.innerHTML = res.map(function (r) {
      return '<li><a href="' + esc(root + pageUrl(r.d.u)) + '">' + esc(r.d.t) + '</a><span class="rs">' + esc(r.d.s) + '</span><span class="rd">' + esc(r.d.d) + "</span></li>";
    }).join("");
  }
  status.textContent = "Searching…";
  if (window.CGI_SEARCH_INDEX) { render(window.CGI_SEARCH_INDEX); return; }
  fetch(sapp.getAttribute("data-index")).then(function (r) { return r.json(); }).then(render).catch(function () {
    status.textContent = "Search could not load. Browse the services below instead.";
  });
})();

/* Hindi: automatic translation by Google Translate, loaded only when the visitor chooses हिन्दी.
   The choice is kept in Google's own "googtrans" cookie, so it carries over from page to page.
   Personal details on the grievance and appointment pages are marked translate="no" and are never sent. */
(function () {
  "use strict";
  var nav = document.querySelector("nav.lang");
  if (!nav) return;
  var HI = /(?:^|;\s*)googtrans=\/en\/hi(?:;|$)/;
  var hi = HI.test(document.cookie);
  function setLang(toHindi) {
    var v = toHindi ? "/en/hi" : "", exp = toHindi ? "" : "; expires=Thu, 01 Jan 1970 00:00:00 GMT", host = location.hostname;
    document.cookie = "googtrans=" + v + "; path=/" + exp;
    if (host.indexOf(".") > 0) {
      document.cookie = "googtrans=" + v + "; path=/; domain=" + host + exp;
      document.cookie = "googtrans=" + v + "; path=/; domain=." + host + exp;
    }
    location.reload();
  }
  var EN = hi ? '<button type="button" data-lang="en" lang="en">English</button>' : '<span aria-current="true" lang="en">English</span>';
  var HN = hi ? '<span aria-current="true" lang="hi">हिन्दी</span>'
    : '<button type="button" data-lang="hi"><span lang="hi">हिन्दी</span><span class="vh"> (read this website in Hindi, translated automatically by Google)</span></button>';
  nav.innerHTML = "<ul><li>" + EN + "</li><li>" + HN + "</li></ul>";
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("button[data-lang]");
    if (b) setLang(b.getAttribute("data-lang") === "hi");
  });
  if (!hi) return;
  document.documentElement.classList.add("gt-hi");
  var note = document.createElement("div");
  note.className = "gt-note notranslate";
  note.setAttribute("translate", "no");
  note.innerHTML = '<div class="wrap"><p><span lang="hi">यह पृष्ठ Google द्वारा स्वचालित रूप से अनुवादित है। अंग्रेज़ी पाठ ही मान्य है।</span> ' +
    '<span lang="en">Automatic translation by Google: the English text is the authoritative version.</span> ' +
    '<button type="button" data-lang="en" lang="en">Show in English</button></p></div>';
  var anchor = document.querySelector(".proto") || document.body.firstChild;
  anchor.parentNode.insertBefore(note, anchor.nextSibling);
  var holder = document.createElement("div");
  holder.id = "google_translate_element";
  holder.hidden = true;
  document.body.appendChild(holder);
  window.googleTranslateElementInit = function () {
    new window.google.translate.TranslateElement({ pageLanguage: "en", includedLanguages: "hi,en", autoDisplay: false }, "google_translate_element");
  };
  var s = document.createElement("script");
  s.src = "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
  s.async = true;
  s.onerror = function () { note.querySelector("p").insertAdjacentHTML("beforeend", ' <strong lang="en">The translation could not be loaded just now.</strong>'); };
  document.head.appendChild(s);
})();