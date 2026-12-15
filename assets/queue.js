/* Hall queue - CGI Auckland.
   body[data-q=screen]: the screen in the auditorium hall. It is set up once with the hall screen passphrase and then
   keeps its own key in this browser; it shows, for each counter, the one now being served (the last three digits of
   the booking reference, the name and the time, and for 30 seconds after the call "Please come to Counter 2"), those
   still waiting in appointment order (the number and the appointment time, no names; those
   reception has marked present with a green tick beside the time, the others then in grey) and those
   marked Not here (number and name, with the same tick once reception has marked them present). The word "walk-in" never appears on it: a walk-in shows only as W1, W2...
   body[data-q=counter]: the staff phone page. The staff passphrase gives a session (kept only in this tab); the phone
   is then used at a counter or at reception. At a counter: Next, Not here, Call and Undo move that counter's queue,
   Call again and Not here correct one already marked done, and "Add a walk-in" adds someone without a booking, by
   name, as next, at the end or at a time staff give (numbered W1, W2...). At reception: today's list for all
   counters, to mark who is present (both counters' phones show it), and walk-ins added there, marked present at once.
   When a counter has finished, "Email this counter's report" emails its day to the Consulate's mailboxes for it.
   The backend is the appointments web app (assets/appointments-config.js; its Code.gs, HALL QUEUE). */
(function () {
  "use strict";
  var CFG = window.CGI_APPOINTMENTS || window.CGI_COMPLAINT || {}, MODE = document.body.getAttribute("data-q");   /* CGI_COMPLAINT: a page loaded before 10 December 2026 */
  if (!CFG.endpoint || (MODE !== "screen" && MODE !== "counter")) return;
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  }
  function post(body) {                        /* gives up after 20 seconds, so a hung request cannot stop the page */
    var ctl = window.AbortController ? new AbortController() : null, t = ctl ? setTimeout(function () { ctl.abort(); }, 20000) : null;
    return fetch(CFG.endpoint, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined })
      .then(function (r) { return r.json(); })
      .then(function (j) { clearTimeout(t); return j; }, function (e) { clearTimeout(t); throw e; });
  }
  function keep(store, k, v) {                 /* browser storage can be blocked: never let that stop the page */
    try { var s = window[store]; if (v === undefined) return s.getItem(k); if (v === null) s.removeItem(k); else s.setItem(k, v); } catch (e) { }
    return null;
  }
  /* CGIAKL-APT-2026-00123: the last part large, the rest small. A reference without dashes is shown whole, on one
     line, and fitRefs makes it smaller where it would not fit its box. The hall screen is sent only the last three
     digits (123), which show whole and large. */
  function refHtml(ref) {
    var m = /^(.*-)(\d+)$/.exec(String(ref));
    return m ? '<span class="ref-pre">' + esc(m[1]) + '</span><span class="ref-num">' + esc(m[2]) + "</span>" : '<span class="ref-num ref-whole">' + esc(ref) + "</span>";
  }
  function fitRefs(root) {
    Array.prototype.forEach.call((root || document).querySelectorAll(".ref-whole"), function (el) {
      el.style.fontSize = "";
      var w = el.clientWidth;                  /* 0 for a reference inside a line of text: those are small enough */
      for (var i = 0; w && i < 6 && el.scrollWidth > w; i++) {
        el.style.fontSize = Math.max(10, Math.floor(parseFloat(window.getComputedStyle(el).fontSize) * w / el.scrollWidth) - 1) + "px";
      }
    });
  }
  window.addEventListener("resize", function () { fitRefs(); });
  function nz() {
    var o = {};
    try {
      new Intl.DateTimeFormat("en-NZ", { timeZone: "Pacific/Auckland", weekday: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })
        .formatToParts(new Date()).forEach(function (p) { o[p.type] = p.value; });
    } catch (e) {
      var d = new Date(); o = { weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()], hour: String(d.getHours()), minute: String(d.getMinutes()), second: String(d.getSeconds()) };
    }
    var h = +o.hour % 24, m = +o.minute;
    return { day: o.weekday, min: h * 60 + m, hm: ("0" + h).slice(-2) + ":" + ("0" + m).slice(-2), hms: ("0" + h).slice(-2) + ":" + ("0" + m).slice(-2) + ":" + ("0" + (+o.second)).slice(-2) };
  }
  /* weekdays from 8:45 am: refresh often until 1:00 pm, and after that until 5:00 pm while a queue is still running */
  function busy(running) { var t = nz(); return ["Sat", "Sun"].indexOf(t.day) < 0 && t.min >= 525 && (t.min <= 780 || (running && t.min <= 1020)); }
  /* under Now serving: "09:30 appointment"; for a walk-in (W1, W2...) the time staff gave, or on the phones "Walk-in" */
  function when(t, ref) { return /^\d/.test(t) && !/^W\d+$/.test(ref) ? t + " appointment" : t; }
  function show(id, on) { var n = $(id); if (n) n.hidden = !on; }
  function msg(id, text, ok) { var n = $(id); if (!n) return; n.textContent = text || ""; n.hidden = !text; n.className = "q-msg" + (ok ? " ok" : ""); }

  if (MODE === "screen") screen(); else counter();

  /* ================================================================= hall screen */
  function screen() {
    var KEY = "cgi-queue-screen", timer = null, last = {}, first = true, audio = null, sound = true, okAt = null, running = false, gone = 0, drawn = "";
    var grid = $("s-grid");
    var KEY_LINE = '<div class="s-key"><span class="s-tick" aria-hidden="true"></span>Present at the Consulate</div>';
    function tick() { $("s-clock").textContent = nz().hm; }
    tick(); setInterval(tick, 1000);

    function setup(text) {
      clearTimeout(timer);
      show("s-board", false); show("s-setup", true);
      msg("setup-msg", text || "");
      $("setup-name").focus();
    }
    $("setup-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var btn = this.querySelector("button"); btn.disabled = true;
      msg("setup-msg", "");
      post({ action: "q_enrol", pass: $("setup-pass").value, name: $("setup-name").value })
        .then(function (r) {
          if (!r.ok) { msg("setup-msg", r.error || "The screen could not be set up."); return; }
          keep("localStorage", KEY, r.key);
          $("setup-pass").value = "";
          if (keep("localStorage", KEY) !== r.key) {
            msg("setup-msg", "This browser window cannot keep the screen's key (a private window, or site data is blocked). Open the page in a normal window and set it up again under the same screen name.");
            return;
          }
          start();
        })
        .catch(function () { msg("setup-msg", "No connection. Check the internet connection and try again."); })
        .then(function () { btn.disabled = false; });
    });

    function start() {
      show("s-setup", false); show("s-board", true); load();
      makeAudio();                                /* plays at once where the browser allows it, see "sound" below */
      setTimeout(function () { settled = true; soundUi(); }, 1500);
    }
    /* while appointments run, the screen asks every 2 seconds, counted from the start of the last request (one takes
       about 1.5 seconds), so a tap on a staff phone shows here within about 2 to 3 seconds. At other times on a
       weekday from 8:45 am to 5 pm, every 15 seconds, so a walk-in added in a quiet afternoon soon shows (and from
       then on every 2 seconds, as a queue is running again); otherwise every 5 minutes. While the page is hidden,
       once a minute (and at once when it is shown again); after a failure, as before. */
    var FAST = 2000, QUIET = 15000;
    function office() { var t = nz(); return ["Sat", "Sun"].indexOf(t.day) < 0 && t.min >= 525 && t.min <= 1020; }
    function later(ms) { clearTimeout(timer); timer = setTimeout(load, ms); }
    function retry() { return busy(running) ? 10000 : 300000; }
    function next(since) { later(Math.max(250, (document.hidden ? 60000 : busy(running) ? FAST : office() ? QUIET : 300000) - (Date.now() - since))); }
    function load() {
      var key = keep("localStorage", KEY), since = Date.now();
      if (!key) { setup(); return; }
      post({ action: "q_view", key: key })
        .then(function (r) {
          if (!r.ok && r.enrol && ++gone >= 2) {    /* asked twice in a row, so not a passing fault */
            keep("localStorage", KEY, null); gone = 0;
            setup("This screen has been removed. Set it up again with the hall screen passphrase.");
            return;
          }
          if (!r.ok) { stale(); later(r.enrol ? 10000 : retry()); return; }
          gone = 0; okAt = nz().hms; stale(true);
          render(r); next(since);
        })
        .catch(function () { stale(); later(retry()); });
    }
    function stale(fresh) {
      var n = $("s-stale");
      n.textContent = fresh ? "" : "Not updated since " + (okAt || "the screen started") + ". Checking the connection.";
      n.hidden = !!fresh;
    }
    function render(r) {
      $("s-date").textContent = "Appointments today: " + r.date;
      var cols = r.counters || [], changed = [], sig = JSON.stringify([cols, !!r.checkin]);
      running = cols.some(function (c) { return c.current || (c.waiting && c.waiting.length); });
      if (sig === drawn) return;                  /* nothing changed: the screen stays as it is, and a flash runs its full 3 seconds */
      drawn = sig;
      if (!cols.length) { grid.innerHTML = '<p class="s-empty">No appointments today.</p>'; last = {}; first = false; return; }
      grid.innerHTML = cols.map(function (c, i) {
        var now = c.current, wait = c.waiting || [], cap = 60;
        var ref = now ? [now.ref, now.name, now.time].join("|") : "";   /* the screen gets only three digits, which two people can share */
        if (!first && ref && last[c.name] !== ref) { changed.push(i); calls[c.name] = { ref: ref, until: Date.now() + CALL_MS }; }
        last[c.name] = ref;
        var head = '<div class="s-counter">' + esc(c.name) + '</div><div class="s-serves">' + esc(c.serves) + "</div>";
        var at = now && /^\d/.test(now.time || "") ? when(now.time, now.ref) : "";   /* a time only: never "Walk-in" */
        var call = calling(c.name, ref);
        var box = now
          ? '<div class="s-now' + (call ? " calling" : "") + '" id="s-now-' + i + '" data-counter="' + esc(c.name) + '"><div class="s-now-label">Now serving</div>' + refHtml(now.ref) +
            (now.name ? '<div class="s-now-name">' + esc(now.name) + "</div>" : "") + (at ? '<div class="s-now-time">' + esc(at) + "</div>" : "") +
            (call ? '<div class="s-call">Please come to ' + esc(c.name) + "</div>" : "") + "</div>"
          : '<div class="s-now idle"><div class="s-now-label">Now serving</div><span class="s-idle">' + (wait.length ? "Starting soon" : c.empty ? "No appointments today" : "No more appointments") + "</span></div>";
        /* those waiting: the numbers without names, in order, left to right (decided 9 December 2026), each with its
           appointment time under it (asked for on 14 December 2026; a walk-in without a time shows the number alone);
           one that reception has marked present has a green tick beside its time, explained under Next once reception has marked
           anyone today (asked for on 10 December 2026; on a day it marks nobody, no number looks absent); from then on the numbers
           not marked are grey (14 December 2026) */
        var timed = wait.some(function (w) { return /^\d/.test(w.time || ""); });   /* a time only: never "Walk-in" */
        var list = wait.length
          ? '<div class="s-next-h">Next</div><div class="s-next-note">Last 3 digits of booking reference' + (timed ? ", with appointment time" : "") + "</div>" +
            (r.checkin ? KEY_LINE : "") +
            '<ol class="s-list' + (timed || r.checkin ? " timed" : "") + (r.checkin ? " marked" : "") + '" data-total="' + wait.length + '">' +
            wait.slice(0, cap).map(function (w) {
              var here = w.here && r.checkin, at = /^\d/.test(w.time || "") ? esc(w.time) : "";
              return (here ? '<li class="here">' : "<li>") + esc(w.ref) +
                (here || at ? '<span class="s-at' + (at ? "" : " only") + '">' + (here ? '<span class="s-tick" aria-hidden="true"></span>' : "") + at + "</span>" : "") +
                (here ? '<span class="s-sr">, present</span>' : "") + "</li>";
            }).join("") +
            '</ol><div class="s-more">&nbsp;</div>'          /* takes its room before the rows are measured */
          : '<div class="s-none">' + (c.empty ? "" : "No one else is waiting at this counter.") + "</div>";
        /* marked Not here: a latecomer finds their number here and tells the counter; a tick once reception has marked
           them present (asked for on 15 December 2026), with its key here if no one is waiting, as Next then has none */
        var miss = c.missed || [];
        if (!wait.length && miss.some(function (m) { return m.here; })) list += KEY_LINE;
        var missed = miss.length
          ? '<div class="s-missed"><div class="s-missed-h">Missed your turn? Please tell the counter staff</div><div class="s-missed-list">' +
            miss.map(function (m) { return '<span class="s-chip">' + (m.here ? '<span class="s-tick" aria-hidden="true"></span>' : "") + "<b>" + esc(m.ref) + "</b>" +
              (m.name ? '<span class="nm"> ' + esc(m.name) + "</span>" : "") + (m.here ? '<span class="s-sr">, present</span>' : "") + "</span>"; }).join("") +
            '</div><div class="s-missed-more" hidden></div></div>'
          : "";
        return '<section class="s-col" aria-label="' + esc(c.name) + '">' + head + box + list + missed + "</section>";
      }).join("");
      first = false;
      fitRefs(grid);
      fitLists();
      changed.forEach(function (i) { var n = $("s-now-" + i); if (n) n.classList.add("flash"); });
      if (changed.length) chime();
      callsLater();
    }
    /* a call (asked for on 11 December 2026): when someone new comes up under Now serving at a counter (Start, Next,
       Not here, Call, Call again or Undo on a staff phone), the box flashes, the chime sounds, and "Please come to
       Counter 2" shows at the foot of the box for 30 seconds. A screen opened or reloaded after a call does not show
       it, as it cannot tell when the call was made. */
    var CALL_MS = 30000, calls = {}, callTimer = null;
    function calling(name, ref) { var k = calls[name]; return !!(ref && k && k.ref === ref && k.until > Date.now()); }
    function callsLater() {                       /* takes each line off when its 30 seconds are up */
      clearTimeout(callTimer);
      var t = Date.now(), soon = 0;
      Object.keys(calls).forEach(function (k) { if (calls[k].until <= t) delete calls[k]; else if (!soon || calls[k].until < soon) soon = calls[k].until; });
      if (soon) callTimer = setTimeout(callsEnd, soon - t + 50);
    }
    function callsEnd() {
      var off = false;
      Array.prototype.forEach.call(grid.querySelectorAll(".s-now.calling"), function (box) {
        var k = calls[box.getAttribute("data-counter")], line = box.querySelector(".s-call");
        if (k && k.until > Date.now()) return;
        box.classList.remove("calling");
        if (line) line.parentNode.removeChild(line);
        off = true;
      });
      if (off) fitLists();                        /* the box is shorter again, so more of those waiting may fit */
      callsLater();
    }
    /* the numbers waiting sit five to a row; only whole rows that fit the screen are shown, and "and N more" counts
       every number not shown. At least 10 waiting are shown under each counter (all of them, if fewer): where 10 do not
       fit at the normal size, the numbers are made smaller, step by step, to no less than three quarters of it. */
    var SHOW_AT_LEAST = 10, SMALLEST = 0.75;
    function fitLists() {
      var head = document.querySelector(".s-head"), foot = document.querySelector(".s-foot");
      if (head && foot) document.documentElement.style.setProperty("--q-chrome", Math.ceil(head.getBoundingClientRect().height + foot.getBoundingClientRect().height) + "px");
      /* missed: at most two lines; with names where they fit, otherwise the numbers only, then "and N more" */
      Array.prototype.forEach.call(grid.querySelectorAll(".s-missed-list"), function (box) {
        var chips = box.children, hidden = 0;
        function over() { var limit = box.getBoundingClientRect().bottom + 1; return Array.prototype.some.call(chips, function (ch) { return ch.getBoundingClientRect().bottom > limit; }); }
        Array.prototype.forEach.call(chips, function (ch) { ch.hidden = false; });
        box.classList.remove("bare");
        if (over()) box.classList.add("bare");
        var limit = box.getBoundingClientRect().bottom + 1;
        Array.prototype.forEach.call(chips, function (ch) { if (hidden || ch.getBoundingClientRect().bottom > limit) { ch.hidden = true; hidden++; } });
        var note = box.nextElementSibling;
        if (note) { note.textContent = "and " + hidden + " more"; note.hidden = !hidden; }
      });
      Array.prototype.forEach.call(grid.querySelectorAll(".s-list"), function (ol) {
        var more0 = ol.nextElementSibling;
        if (more0 && more0.classList.contains("s-more")) { more0.hidden = false; if (!more0.textContent.trim()) more0.innerHTML = "&nbsp;"; }
        var total = Number(ol.getAttribute("data-total")), want = Math.min(SHOW_AT_LEAST, total), fit = 1;
        ol.style.removeProperty("--q-fit");
        var shown = rowsThatFit(ol);
        while (shown < want && fit > SMALLEST + 0.001) {
          fit = Math.max(SMALLEST, Math.round((fit - 0.05) * 100) / 100);
          ol.style.setProperty("--q-fit", String(fit));
          shown = rowsThatFit(ol);
        }
        var more = ol.nextElementSibling, left = total - shown;
        if (more && more.classList.contains("s-more")) { more.textContent = "and " + left + " more"; more.hidden = left <= 0; }
        /* a number too wide for its box (a tick and W10 in a narrow column) is made smaller, that one only */
        Array.prototype.forEach.call(ol.children, function (li) {
          li.style.fontSize = "";
          if (li.clientWidth && li.scrollWidth > li.clientWidth + 1) li.style.fontSize = Math.max(10, Math.floor(parseFloat(window.getComputedStyle(li).fontSize) * li.clientWidth / li.scrollWidth) - 1) + "px";
        });
      });
    }
    function rowsThatFit(ol) {
      var bottom = ol.getBoundingClientRect().bottom + 1, shown = 0;
      Array.prototype.forEach.call(ol.children, function (li) {
        var fits = li.getBoundingClientRect().bottom <= bottom;
        li.style.visibility = fits ? "" : "hidden";
        if (fits) shown++;
      });
      return shown;
    }
    window.addEventListener("resize", fitLists);

    /* sound: on by default (asked for on 9 December 2026). A browser lets a page play sound only after someone has
       clicked on it or pressed a key since it was opened, unless the browser on that PC is set to allow sound for this
       site. While the browser holds the sound back, the footer says so, and the first click or key press anywhere on
       the page (Full screen included) lets it play, with one chime to show that it works. "Sound off" turns it off
       until the page is next opened or reloaded. */
    var CAN = !!(window.AudioContext || window.webkitAudioContext), settled = false, ding = false, pressHeld = false, pressAt = 0;
    function playing() { return !!audio && audio.state === "running"; }
    function held() { return CAN && sound && !playing(); }
    function makeAudio() {
      if (audio || !CAN) return;
      try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { CAN = false; soundUi(); return; }
      audio.onstatechange = function () { if (ding && playing()) { ding = false; chime(); } soundUi(); };
    }
    function wake(e) {                         /* every click, tap or key press on the page */
      if (e.type === "pointerdown" || e.type === "keydown") { pressHeld = held(); pressAt = Date.now(); }
      if (!held() || $("s-board").hidden) return;   /* on the set-up form, the board starts the sound itself */
      makeAudio();
      if (!audio) return;
      ding = true;
      try { var p = audio.resume(); if (p && p.catch) p.catch(function () { }); } catch (x) { }
    }
    ["pointerdown", "pointerup", "keydown", "click"].forEach(function (t) { document.addEventListener(t, wake, true); });
    function soundUi() {
      var b = $("s-sound"), n = $("s-mute"), on = sound && playing(), tell = settled && held() && !$("s-board").hidden;
      if (b) { b.hidden = !CAN; b.textContent = on ? "Sound off" : "Sound on"; b.setAttribute("aria-pressed", String(on)); }
      if (n && n.hidden === tell) { n.hidden = !tell; fitLists(); }   /* an older cached page has no such line */
    }
    function chime() {
      if (!sound || !playing()) return;
      try {
        [[880, 0], [660, 0.35]].forEach(function (n) {
          var o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + n[1];
          o.frequency.value = n[0]; o.connect(g); g.connect(audio.destination);
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
          o.start(t); o.stop(t + 0.65);
        });
      } catch (e) { }
    }
    $("s-sound").addEventListener("click", function () {
      /* while the browser held the sound back, the button said "Sound on": this press lets it play and keeps it on */
      var wasHeld = held() || (pressHeld && Date.now() - pressAt < 3000);
      pressHeld = false;
      if (wasHeld) { sound = true; wake({ type: "click" }); }
      else if (sound) sound = false;
      else { sound = true; makeAudio(); if (playing()) chime(); else wake({ type: "click" }); }
      soundUi();
    });
    $("s-full").addEventListener("click", function () {
      var d = document.documentElement;
      if (document.fullscreenElement) document.exitFullscreen(); else if (d.requestFullscreen) d.requestFullscreen();
    });
    var idle = null;
    document.addEventListener("mousemove", function () {
      document.body.classList.remove("idle-mouse");
      clearTimeout(idle); idle = setTimeout(function () { document.body.classList.add("idle-mouse"); }, 4000);
    });
    document.addEventListener("visibilitychange", function () { if (!document.hidden && keep("localStorage", KEY)) load(); });

    soundUi();
    if (keep("localStorage", KEY)) start(); else setup();
  }

  /* ================================================================= staff phone page: at a counter, or at reception */
  function counter() {
    var SESSION_SLOT = "cgi-queue-token", PICK = "cgi-queue-counter", RECEPTION = "reception", board = null, timer = null, busyNow = false, optsSig = "";

    function signin(text) {
      clearTimeout(timer); board = null;
      keep("sessionStorage", SESSION_SLOT, null);
      show("c-main", false); show("c-signin", true);
      msg("signin-msg", text || "");
      $("signin-pass").focus();
    }
    $("signin-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var btn = this.querySelector("button"); btn.disabled = true;
      msg("signin-msg", "");
      post({ action: "q_login", pass: $("signin-pass").value })
        .then(function (r) {
          if (!r.ok) { msg("signin-msg", r.error || "Could not sign in."); return; }
          keep("sessionStorage", SESSION_SLOT, r.token);
          $("signin-pass").value = "";
          show("c-signin", false); show("c-main", true);
          refresh();
        })
        .catch(function () { msg("signin-msg", "No connection. Check the internet connection and try again."); })
        .then(function () { btn.disabled = false; });
    });
    $("c-signout").addEventListener("click", function () { signin("You are signed out."); });
    $("c-change").addEventListener("click", function () { keep("localStorage", PICK, null); render(); });

    function status(text, err) {                 /* the counter's and reception's status lines; only one is shown */
      Array.prototype.forEach.call(document.querySelectorAll(".c-status"), function (n) { n.textContent = text || ""; n.className = "c-status" + (err ? " err" : ""); });
    }
    function later() { clearTimeout(timer); timer = setTimeout(function () { if (!document.hidden) refresh(true); else later(); }, busy(true) ? 15000 : 120000); }
    function call(body, quiet) {                 /* gives back the web app's answer (null if none came) */
      var token = keep("sessionStorage", SESSION_SLOT), res = null;
      if (!token) { signin(); return Promise.resolve(null); }
      body.token = token;
      busyNow = true; buttons();
      if (!quiet) status("Working...");
      return post(body)
        .then(function (r) {
          res = r;
          if (!r.ok && r.signin) { signin(r.error); return; }
          if (!r.ok) { if (r.board) { board = r.board; render(); } status(r.error || "That did not work. Try again.", true); return; }
          board = r; render();
          status("Updated " + nz().hm + ".");
        })
        .catch(function () { status("No connection. Check the internet connection and try again.", true); })
        .then(function () { busyNow = false; buttons(); later(); return res; });
    }
    function refresh(quiet) { return call({ action: "q_board" }, quiet); }
    function current(c) { return c && c.items.filter(function (i) { return i.state === "current"; })[0] || null; }
    function who(i) { return i.ref + (i.name ? " (" + i.name + ")" : ""); }   /* for the confirm boxes, which show plain text */
    /* the reception parts exist only in the new counter page: a phone that still has the older page cached for a few
       minutes after an update gets the counters only, and nothing breaks */
    var HAS_RECEPTION = !!($("c-recep-card") && $("r-find") && $("walk-counter"));
    var HAS_REPORT = !!($("c-report") && $("c-report-note"));   /* likewise the report button (15 December 2026) */
    function atReception() { return HAS_RECEPTION && keep("localStorage", PICK) === RECEPTION; }
    function counterOf(k) { return board && board.counters.filter(function (c) { return c.key === k; })[0] || null; }
    function chosen() { return atReception() ? null : counterOf(keep("localStorage", PICK)); }
    function move(step, ref, key) {              /* sends the reference this phone shows as being served there: a move made from an older screen is refused */
      var c = key ? counterOf(key) : chosen(), cur = current(c);
      if (!c || busyNow) return;
      call({ action: "q_move", counter: c.key, step: step, ref: ref || "", expect: cur ? cur.ref : "" });
    }
    function present(ref, on) { if (!busyNow) call({ action: "q_present", ref: ref, on: on }); }
    function walkCounter() { return atReception() ? counterOf($("walk-counter").value) : chosen(); }
    function buttons() {
      var c = chosen(), cur = c && c.items.some(function (i) { return i.state === "current"; });
      var waiting = c && c.items.some(function (i) { return i.state === "waiting"; });
      $("c-next").disabled = busyNow || !c || (!cur && !waiting);
      $("c-next").textContent = cur ? "Next" : "Start: call the first";
      $("c-skip").disabled = busyNow || !cur;
      $("c-undo").disabled = busyNow || !c || !c.undo;
      var w = walkCounter(), at = $("walk-time").value;
      $("walk-next").disabled = $("walk-end").disabled = busyNow || !w;
      $("walk-at").disabled = busyNow || !w || !/^\d\d:\d\d/.test(at);
      $("walk-at").textContent = /^\d\d:\d\d/.test(at) ? "Add at " + at.slice(0, 5) : "Add at this time";
      Array.prototype.forEach.call(document.querySelectorAll("#c-list button"), function (b) { b.disabled = busyNow; });
      if (HAS_REPORT) $("c-report").disabled = busyNow || !c || !c.items.length;
    }
    /* one line of a list. wide: a line with more than a button on the right, which then goes under the name on a phone */
    function row(i, extra, end, wide) {
      return '<li class="q-row' + (wide || !/-\d+$|^W\d+$/.test(i.ref) ? " long" : "") + '"><span' + (/^\d/.test(i.time) ? "" : ' class="q-w"') + ">" + esc(i.time) + "</span>" +
        '<span class="ref">' + refHtml(i.ref) + (i.name ? '<span class="nm">' + esc(i.name) + "</span>" : "") + (extra || "") + "</span>" +
        '<span class="q-end">' + end + "</span></li>";
    }
    function act(kind, ref, text, key, cls) {
      return '<button type="button" data-do="' + kind + '" data-ref="' + esc(ref) + '"' + (key ? ' data-counter="' + esc(key) + '"' : "") +
        (cls ? ' class="' + cls + '"' : "") + ">" + text + "</button>";
    }
    function render() {
      if (!board) return;
      $("c-date").textContent = board.date;
      var recep = atReception(), c = chosen();
      show("c-pick", !recep && !c); show("c-queue", recep || !!c);
      show("c-now-card", !!c); show("c-recep-card", recep); show("c-report-card", !recep && !!c);
      show("walk-counter-row", recep); show("walk-note", !recep); show("walk-note-recep", recep);
      $("c-change").textContent = recep ? "Change to a counter" : "Change counter";
      if (recep) { reception(); buttons(); return; }
      if (!c) {
        $("c-pick-list").innerHTML = (board.counters.length ? board.counters.map(function (x) {
          return '<button type="button" class="q-btn" data-key="' + esc(x.key) + '">' + esc(x.name) + "<small>" + esc(x.serves) + "</small></button>";
        }).join("") : "<p>No counter has appointments today.</p>") +
          (HAS_RECEPTION ? '<button type="button" class="q-btn" data-key="' + RECEPTION + '">Reception<small>Mark who has arrived</small></button>' : "");
        $("c-title").textContent = HAS_RECEPTION ? "Choose your counter, or reception" : "Choose your counter";
        return;
      }
      $("c-title").textContent = c.name + ": " + c.serves;
      var cur = current(c);
      var n = { waiting: 0, present: 0, done: 0, skipped: 0 };
      c.items.forEach(function (i) { if (n[i.state] !== undefined) n[i.state]++; if (i.state === "waiting" && i.present) n.present++; });
      $("c-now").innerHTML = '<div class="lbl">Now serving</div>' + (cur
        ? refHtml(cur.ref) + (cur.name ? '<div class="nm">' + esc(cur.name) + "</div>" : "") + '<div class="t">' + esc(when(cur.time, cur.ref)) + "</div>"
        : '<span class="ref-num" style="font-size:1.4rem">' + (n.waiting ? "Not started" : "No one waiting") + "</span>");
      fitRefs($("c-now"));
      $("c-count").innerHTML = "<span>" + n.waiting + " waiting</span><span>" + n.present + " present</span><span>" + n.done + " done</span><span>" + n.skipped + " not here</span>";
      $("c-list").innerHTML = c.items.length ? c.items.map(function (i) {
        /* the reception mark goes under the name, so that the line stays narrow on a phone */
        var mark = i.present && (i.state === "waiting" || i.state === "skipped") ? '<span class="chip here">Present</span>'
          : i.state === "waiting" ? '<span class="chip away">Not arrived</span>' : "", end;
        if (i.state === "waiting") end = act("call", i.ref, "Call");
        else if (i.state === "skipped") end = '<span class="chip skipped">Not here</span>' + act("call", i.ref, "Call");
        else if (i.state === "done") end = '<span class="chip done">Done</span>' + act("again", i.ref, "Call again") + act("absent", i.ref, "Not here");
        else end = '<span class="chip current">Now</span>';
        return row(i, mark ? '<span class="q-mark">' + mark + "</span>" : "", end, i.state === "done");
      }).join("") : "<li>No appointments at this counter today.</li>";
      if (HAS_REPORT) {                        /* the times this counter's report was emailed today, from any phone */
        var sent = c.sent || [];
        $("c-report").textContent = sent.length ? "Email the report again" : "Email this counter's report";
        $("c-report-note").textContent = sent.length ? "Report emailed at " + sent.join(", ") + "."
          : "When " + c.name + " has finished for the day: emails today's list and totals for " + c.name + " to its Consulate mailboxes.";
      }
      buttons();
    }
    /* reception: today's list for all counters in the order of the day, to mark who is present; a search box narrows it
       by name or by the last digits of the reference */
    function reception() {
      $("c-title").textContent = "Reception";
      var all = [], n = { here: 0, away: 0, done: 0 };
      board.counters.forEach(function (c, ci) {
        c.items.forEach(function (i, ii) {
          all.push({ i: i, c: c, k: ci * 1000 + ii });
          if (i.state === "done") n.done++; else if (i.state !== "current") n[i.present ? "here" : "away"]++;
        });
      });
      all.sort(function (x, y) { return (x.i.m || 0) - (y.i.m || 0) || x.k - y.k; });
      $("r-count").innerHTML = "<span>" + n.here + " present</span><span>" + n.away + " not arrived</span><span>" + n.done + " done</span>";
      var opts = '<option value="">Choose the counter</option>' + board.counters.map(function (c) {
        return '<option value="' + esc(c.key) + '">' + esc(c.name + (c.serves ? ": " + c.serves : "")) + "</option>";
      }).join("");
      if (opts !== optsSig) {                    /* rebuilt only when the counters change, keeping the choice */
        var sel = $("walk-counter"), was = sel.value;
        sel.innerHTML = opts; optsSig = opts; sel.value = was;
        if (sel.value !== was) sel.value = "";
      }
      var q = $("r-find").value.replace(/\s+/g, " ").trim().toLowerCase(), qr = q.replace(/[\s-]/g, "");
      var shown = all.filter(function (r) {   /* a name containing what was typed, or a reference ending with it ("026" must not find every 2026 reference) */
        return !q || (r.i.name || "").toLowerCase().indexOf(q) >= 0 || (!!qr && r.i.ref.toLowerCase().replace(/[\s-]/g, "").slice(-qr.length) === qr);
      });
      $("c-list").innerHTML = shown.length ? shown.map(function (r) {
        var i = r.i, walk = /^W\d+$/.test(i.ref) && i.state === "waiting", end;
        if (i.state === "current") end = '<span class="chip current">Now</span>';
        else if (i.state === "done") end = '<span class="chip done">Done</span>';
        else end = (i.state === "skipped" ? '<span class="chip skipped">Not here</span>' : "") +
          (i.present ? act("unhere", i.ref, "Present " + esc(i.present), "", "is-here") : act("here", i.ref, "Present", "", "mark-here")) +
          (walk ? act("remove", i.ref, "Remove", r.c.key) : "");
        return row(i, '<span class="q-where">' + esc(r.c.name) + "</span>", end, walk || i.state === "skipped");
      }).join("") : '<li class="q-none">' + (all.length ? "No one on today's list matches." : "No appointments today.") + "</li>";
    }
    $("c-pick-list").addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("[data-key]") : null;
      if (!b) return;
      keep("localStorage", PICK, b.getAttribute("data-key"));
      status("");
      render();
    });
    $("c-next").addEventListener("click", function () { move("next"); });
    $("c-skip").addEventListener("click", function () {
      var c = chosen(), cur = current(c);
      if (cur && window.confirm("Mark " + who(cur) + " as not here and call the next one?")) move("skip");
    });
    $("c-undo").addEventListener("click", function () { move("undo"); });
    /* walk-ins, by name, and a time if staff give one. The id goes with the request so that the same tap sent again
       after a lost reply adds nobody twice; it is kept until the walk-in is added or the name, place, time or counter
       changes. At reception the counter is chosen in the form, and the walk-in is marked present. */
    var walkId = null, walkWhat = "";
    function newId() {
      try { return Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(12)), function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""); }
      catch (e) { return Date.now().toString(16) + Math.random().toString(16).slice(2); }
    }
    function walkin(place) {
      var recep = atReception(), c = walkCounter(), name = $("walk-name").value.replace(/\s+/g, " ").trim(), at = place === "time" ? $("walk-time").value.slice(0, 5) : "";
      if (busyNow) return;
      if (!c) { if (recep) { status("Choose the counter first.", true); $("walk-counter").focus(); } return; }
      if (name.length < 2) { status("Type the person's name first.", true); $("walk-name").focus(); return; }
      if (place === "time" && !/^\d\d:\d\d$/.test(at)) { status("Choose the time first.", true); $("walk-time").focus(); return; }
      var what = c.key + "|" + name + "|" + place + "|" + at + "|" + (recep ? "r" : "c");
      if (what !== walkWhat || !walkId) { walkWhat = what; walkId = newId(); }
      var body = { action: "q_walkin", counter: c.key, name: name, place: place, time: at, once: walkId };
      if (recep) body.present = true;
      call(body).then(function (r) {
        if (!r || !r.ok) return;
        walkId = null; walkWhat = "";
        $("walk-name").value = ""; $("walk-time").value = ""; $("c-walk").open = false;
        if (recep) $("walk-counter").value = "";
        buttons();
        status(r.added + " (" + name + ") added " + (recep ? "to " + c.name + " " : "") +
          (place === "time" ? "at " + at : place === "end" ? "at the end" : "as next") + (recep ? ", marked present." : "."));
      });
    }
    $("walk-next").addEventListener("click", function () { walkin("next"); });
    $("walk-end").addEventListener("click", function () { walkin("end"); });
    $("walk-at").addEventListener("click", function () { walkin("time"); });
    $("walk-time").addEventListener("input", buttons);
    $("walk-time").addEventListener("change", buttons);
    if (HAS_RECEPTION) $("walk-counter").addEventListener("change", buttons);
    $("walk-form").addEventListener("submit", function (e) { e.preventDefault(); });   /* Enter adds nobody: a button says where */
    /* the counter's report (asked for on 15 December 2026): asks first, saying who is still being served or waiting and
       when it was already sent; the id is kept after a lost reply, so that tapping again sends nothing twice */
    var repId = null, repKey = "";
    if (HAS_REPORT) $("c-report").addEventListener("click", function () {
      var c = chosen();
      if (!c || busyNow) return;
      var cur = current(c), wait = c.items.filter(function (i) { return i.state === "waiting"; }).length, sent = c.sent || [];
      var ask = (cur ? who(cur) + " is still being served: tap Next first if they are done. " : "") +
        (wait ? wait + (wait === 1 ? " person is" : " people are") + " still waiting. " : "") +
        (sent.length ? "The report was already emailed at " + sent[sent.length - 1] + ". " : "") +
        "Email " + c.name + "'s report for today now?";
      if (!window.confirm(ask)) return;
      if (repKey !== c.key || !repId) { repKey = c.key; repId = newId(); }
      call({ action: "q_report", counter: c.key, once: repId }).then(function (r) {
        if (!r || !r.ok) return;
        repId = null;
        status("Report for " + c.name + " emailed at " + r.sent + ".");
      });
    });
    if (HAS_RECEPTION) $("r-find").addEventListener("input", function () { if (atReception()) render(); });
    $("c-refresh").addEventListener("click", function () { refresh(); });
    $("c-list").addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("[data-do]") : null;
      if (!b || busyNow) return;
      var kind = b.getAttribute("data-do"), ref = b.getAttribute("data-ref"), key = b.getAttribute("data-counter") || "";
      var c = key ? counterOf(key) : chosen(), cur = current(c), it = null;
      (board ? board.counters : []).forEach(function (x) { x.items.forEach(function (i) { if (i.ref === ref) it = i; }); });
      var name = it ? who(it) : ref, then = cur ? " " + who(cur) + ", now being served, will be marked as done." : "";
      if (kind === "call") { if (window.confirm("Call " + name + " now?" + then)) move("call", ref); }
      else if (kind === "again") { if (window.confirm("Call " + name + " again? They were marked done." + then)) move("call", ref); }
      else if (kind === "absent") {
        if (window.confirm("Mark " + name + " as not here? Use this only if they were marked done by mistake. The hall screen will show their number under Missed your turn.")) move("absent", ref);
      }
      else if (kind === "here") present(ref, true);
      else if (kind === "unhere") { if (window.confirm("Take the present mark off " + name + "?")) present(ref, false); }
      else if (kind === "remove") {
        if (c && window.confirm("Take " + name + " off the list at " + c.name + "? Use this only if they were added by mistake.")) move("remove", ref, key);
      }
    });
    document.addEventListener("visibilitychange", function () { if (!document.hidden && keep("sessionStorage", SESSION_SLOT)) refresh(true); });

    if (keep("sessionStorage", SESSION_SLOT)) { show("c-signin", false); show("c-main", true); refresh(); } else signin();
  }
})();
