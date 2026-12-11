/* Guided steps: one question per screen, a document list made from the answers, and a cover sheet to print and sign.
   All wording comes from the gs-data block in the page. Answers are kept in this browser only, for 30 days, and are never sent. */
(function () {
  "use strict";
  var root = document.getElementById("gs"), src = document.getElementById("gs-data");
  if (!root || !src) return;
  var D = JSON.parse(src.textContent);
  var base = root.getAttribute("data-root") || "";
  var A = {}, T = {};                       /* answers by question, ticks by item */
  var pos = 0, stopped = null, fromReview = false;
  var html = document.documentElement, siteTitle = document.title;
  var N = D.questions.length;
  var meta = document.querySelector("p.meta");
  var updated = meta ? meta.textContent.replace("Page last updated:", "").trim() : "";
  var PORTAL = N + 1, PDF = N + 2, DOCS = N + 3, CHECKS = N + 4, ACCEPTS = N + 5, REVIEW = N + 6;   /* step 0 is the introduction */

  /* ---- dates (New Zealand) ---- */
  function nzToday() {
    var p = new Intl.DateTimeFormat("en-CA", { timeZone: "Pacific/Auckland", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()).split("-");
    return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
  }
  function longDate(d) { return new Intl.DateTimeFormat("en-NZ", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }).format(d); }
  var today = nzToday();
  var cutoff = longDate(new Date(Date.UTC(today.getUTCFullYear() - 1, today.getUTCMonth(), today.getUTCDate())));
  var ahead = longDate(new Date(Date.UTC(today.getUTCFullYear() + 1, today.getUTCMonth(), today.getUTCDate())));

  /* ---- text ---- */
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function feeNow() { return (D.fees && D.fees[A[D.feeBy]]) || D.fee; }   /* a fee that depends on an answer, such as the number of pages */
  function fill(s) { return String(s).replace(/\{cutoff\}/g, cutoff).replace(/\{ahead\}/g, ahead).replace(/\{fee\}/g, feeNow()); }
  function link(text, url) {
    if (url.indexOf("~/") === 0) return '<a href="' + esc(base + url.slice(2)) + '">' + text + "</a>";
    if (url.indexOf("mailto:") === 0) return '<a href="' + esc(url) + '">' + text + "</a>";
    return '<a class="ext" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + text + (/\.pdf$/i.test(url) ? '<span class="ftype">PDF</span>' : "") + '<span class="vh"> (opens in a new tab)</span></a>';
  }
  function rich(s) { return esc(fill(s)).replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (m, t, u) { return link(t, u.replace(/&amp;/g, "&")); }); }
  function plain(s) { return fill(s).replace(/\[([^\]]+)\]\([^)\s]+\)/g, "$1"); }
  function applies(x) { return !x.when || Object.keys(x.when).every(function (k) { var w = x.when[k]; return Array.isArray(w) ? w.indexOf(A[k]) >= 0 : A[k] === w; }); }
  function list(name) { return D[name].filter(applies); }
  function option(q) { return q.options.filter(function (o) { return o.v === A[q.id] && applies(o); })[0]; }   /* an answer offered only after some earlier answers */
  function qDone(q) { var o = option(q); return !!o && !o.stop; }
  function qOn(i) { return i < 1 || i > N || applies(D.questions[i - 1]); }   /* a question asked only after some earlier answers */
  function step(i, by) { do { i += by; } while (!qOn(i)); return i; }
  function ticked(name) { return list(name).every(function (x) { return T[x.id]; }); }
  function done(i) {
    if (i === 0) return true;
    if (i <= N) return !qOn(i) || qDone(D.questions[i - 1]);
    if (i === PORTAL) return !!T["p-seen"];
    if (i === PDF) return ticked("portal");
    if (i === DOCS) return ticked("docs");
    if (i === CHECKS) return ticked("checks");
    if (i === ACCEPTS) return ticked("accepts");
    return true;
  }
  function firstOpen() { for (var i = 1; i < REVIEW; i++) if (!done(i)) return i; return REVIEW; }
  function stageOf(i) { if (i === 0) return -1; if (i <= N) return D.questions[i - 1].stage; return i <= PDF ? 2 : i === DOCS ? 3 : i < REVIEW ? 4 : 5; }

  /* ---- answers kept in this browser, so that people can leave for the portal and come back ---- */
  var KEY = "cgi-steps-" + D.key, DAY = 864e5;
  function keep() { try { localStorage.setItem(KEY, JSON.stringify({ day: +today, pos: pos, A: A, T: T })); } catch (e) { /* storage unavailable */ } }
  function forget() { try { localStorage.removeItem(KEY); } catch (e) { /* storage unavailable */ } A = {}; T = {}; fromReview = false; }
  function saved() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || "null");
      if (!s || !s.A || !s.T || !s.pos) return null;
      if (!(+today - s.day < 30 * DAY)) { localStorage.removeItem(KEY); return null; }
      return s;
    } catch (e) { return null; }
  }
  function resume(s) {
    A = s.A; T = s.T;
    var redo = D.redo || { expiry: "old" };   /* questions about the one-year date, and the answer that stays true */
    Object.keys(redo).forEach(function (k) { if (s.day !== +today && A[k] !== redo[k]) delete A[k]; });   /* the date moves every day: ask again */
    go(Math.min(s.pos, firstOpen()));
  }

  /* ---- screens ---- */
  function stages(i) {
    var s = stageOf(i);
    return '<ol class="gs-stages" aria-label="Stages">' + D.stages.map(function (t, k) {
      var c = k < s ? "is-done" : k === s ? "is-now" : "";
      return '<li class="' + c + '"' + (k === s ? ' aria-current="step"' : "") + '><span class="gs-n" aria-hidden="true">' + (k + 1) + "</span><span>" + esc(t) + (k < s ? '<span class="vh"> (done)</span>' : "") + "</span></li>";
    }).join("") + "</ol>";
  }
  function head(text, i) {
    var off = 0, skip = 0;   /* questions that do not apply are not counted */
    for (var k = 1; k <= N; k++) if (!qOn(k)) { skip++; if (k < i) off++; }
    return (i > 0 ? '<p class="gs-count"><span class="gs-stage" aria-hidden="true">' + esc(D.stages[stageOf(i)]) + ": </span>Step " + (i - off) + " of " + (REVIEW - skip) + "</p>" : "") + '<h2 id="gs-h" tabindex="-1">' + esc(text) + "</h2>";
  }
  function buttons(nextLabel, extra) {
    return '<div class="btnrow gs-btns"><button type="submit" class="btn">' + nextLabel + "</button>" +
      (pos > 0 ? '<button type="button" class="btn btn--secondary" data-gs="back">Back</button>' : "") + (extra || "") + "</div>";
  }
  function screenIntro() {
    var s = saved();
    return head("Get your own document list and cover sheet", 0) +
      "<p>" + esc((D.intro || "Answer {n} short questions, fill in the application on the Global Passport Seva portal, come back here with its PDF, check your documents and print a one-page cover sheet to sign and enclose.").replace("{n}", N)) + "</p>" +
      (D.others ? '<p class="gs-others">' + rich(D.others) + "</p>" : "") +   /* one short line: the pages for the cases this page does not ask about */
      "<p>You can leave and come back. Your answers are kept only in this browser, for 30 days. They are not sent to the Consulate, and you can clear them at any time.</p>" +
      (s ? '<div class="btnrow gs-btns"><button type="button" class="btn" data-gs="resume">Continue where you left off</button><button type="button" class="btn btn--secondary" data-gs="clear">Clear my answers and start again</button></div>' : buttons("Start")) +
      '<p class="gs-alt">Prefer to read everything at once? <button type="button" class="linkbtn" data-gs="full">Go to the full page</button></p>';
  }
  function screenPortal(i) {
    return head(D.portalHead || "Fill in the online application", i) +
      "<p>" + esc(D.portalIntro || 'This part is on another website, the Global Passport Seva portal. It opens in a new tab. When you have the PDF of the application, come back to this tab. If you closed it, open this page again in the same browser and choose "Continue where you left off".') + "</p>" +
      "<ol>" + D.portalSteps.map(function (t) { return "<li>" + rich(t) + "</li>"; }).join("") + "</ol>" +
      '<details class="gs-have"><summary>Documents on your list</summary><ul>' + list("docs").filter(function (x) { return x.id !== "d-form" && x.id !== "d-env" && x.id !== "d-pay"; }).map(function (x) { return "<li>" + rich(x.t) + (x.sub ? " " + esc(x.sub.join("; or ")) : "") + "</li>"; }).join("") + '</ul><p><button type="button" class="linkbtn" data-gs="collect">Print the list to collect them</button></p></details>' +
      '<p class="gs-go"><a class="btn gs-portal ext" href="' + esc(D.portalUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(D.portalBtn || "Open the Global Passport Seva portal") + '<span class="vh"> (opens in a new tab)</span></a></p>' +
      buttons(esc(D.portalNext || "I have the PDF: Next"));   /* each portal or form has its own name */
  }
  function screenQuestion(i) {
    var q = D.questions[i - 1], hd = head(q.q, i), cut = hd.indexOf("<h2");   /* the step count stays outside the legend */
    return hd.slice(0, cut) + '<fieldset><legend class="gs-legend">' + hd.slice(cut) + "</legend>" + (q.hint ? '<p class="hint" id="gs-hint">' + esc(fill(q.hint)) + "</p>" : "") +
      '<div class="rcards gs-cards">' + q.options.filter(applies).map(function (o, k) {
        return '<div class="rcard"><input type="radio" name="gs-a" id="gs-a' + k + '" value="' + esc(o.v) + '"' + (A[q.id] === o.v ? " checked" : "") + (q.hint ? ' aria-describedby="gs-hint"' : "") + '><label for="gs-a' + k + '"><span class="rt">' + esc(fill(o.t)) + "</span>" + (o.d ? '<span class="rd">' + esc(fill(o.d)) + "</span>" : "") + "</label></div>";
      }).join("") + "</div></fieldset>" + buttons("Next");
  }
  function screenStop() {
    var s = stopped;
    return '<p class="gs-count">' + esc(s.label || "A different application") + '</p><h2 id="gs-h" tabindex="-1">' + esc(s.h) + "</h2>" +
      '<div class="callout callout--note">' + s.p.map(function (p) { return "<p>" + rich(p) + "</p>"; }).join("") + "</div>" +
      '<p class="gs-go">' + link(esc(s.link[0]), s.link[1]) + "</p>" +
      '<div class="btnrow gs-btns"><button type="button" class="btn btn--secondary" data-gs="back">Back to the question</button></div>';
  }
  function tickList(name) {
    var group = null, out = "";
    list(name).forEach(function (x) {
      if (x.g && x.g !== group) { out += (group === null ? "" : "</ul>") + "<h3>" + esc(x.g) + '</h3><ul class="ck-list gs-ticks">'; group = x.g; }
      else if (!x.g && group === null) { out += '<ul class="ck-list gs-ticks">'; group = ""; }
      out += '<li class="ck-item"><input type="checkbox" id="' + x.id + '" data-tick="' + x.id + '"' + (T[x.id] ? " checked" : "") + '><div><label for="' + x.id + '">' + rich(x.t) + "</label>" +
        (x.sub ? '<ul class="ck-opts">' + x.sub.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ul>" : "") + "</div></li>";
    });
    return out + (group === null ? "" : "</ul>");
  }
  function wrongOffice() {   /* what to do if the application went to the wrong office; "{back}" is the link back; false: no such check */
    if (D.wrongOffice === false) return "";
    var t = (D.wrongOffice || 'Is the office at the top wrong? Do not pay. {back} and apply again with a user ID for "New Zealand – Auckland".').split("{back}");
    return "<p>" + esc(t[0]) + '<button type="button" class="linkbtn" data-gs="back">Go back to the portal step</button>' + esc(t[1] || "") + "</p>";
  }
  function screenTicks(i) {
    if (i === PDF) return head(D.pdfHead || "Check the PDF", i) + '<p class="hint">' + esc(D.pdfHint || "Open the PDF you saved from the portal and tick each line when you have checked it.") + "</p>" + tickList("portal") +
      wrongOffice() + buttons("Next");
    if (i === DOCS) {
      return head("Your documents", i) +
        '<p class="hint">This list is for your answers only. Tick each document when you have it ready.</p>' + tickList("docs") +
        buttons("Next", '<button type="button" class="linkbtn" data-gs="collect">Print the list to collect them</button>');
    }
    if (i === CHECKS) return head("Check these before you send", i).replace("before you send", /^person/.test(A.how || "") || D.inPerson ? "before you come" : "before you send") +
      '<p class="hint">These are the mistakes the Consulate sees most often. Tick each one when you have checked it.</p>' + tickList("checks") + buttons("Next");
    return head("Read and accept", i) + '<p class="hint">Tick each line to show you have read it. The lines are printed on the sheet you sign.</p>' + tickList("accepts") + buttons("Next");
  }
  function answerRows() {
    return D.questions.map(function (q, k) { var o = option(q); return [q, o ? fill(o.p) : "", k + 1]; }).filter(function (r) { return applies(r[0]); });
  }
  function screenReview(i) {
    return head("Your cover sheet is ready", i) +
      "<p>" + esc(D.service) + ". Fee: " + esc(feeNow()) + ". Check your answers, then print the sheet.</p>" +
      '<dl class="gs-answers">' + answerRows().map(function (r) {
        return "<div><dt>" + esc(r[0].short) + "</dt><dd>" + esc(r[1]) + '</dd><dd class="gs-ch"><button type="button" class="linkbtn" data-gs="change" data-to="' + r[2] + '">Change<span class="vh"> ' + esc(r[0].short) + "</span></button></dd></div>";
      }).join("") + "</dl>" +
      "<p>" + list("docs").length + " documents ticked, " + (list("portal").length + list("checks").length) + " points checked and " + list("accepts").length + " lines accepted.</p>" +
      '<div class="btnrow gs-btns"><button type="button" class="btn" data-gs="print">Print the cover sheet</button><button type="button" class="btn btn--secondary" data-gs="back">Back</button></div>' +
      '<p><button type="button" class="linkbtn" data-gs="clear">Clear my answers from this browser</button></p>' +
      '<section class="gs-next"><h3>What to do now</h3><ol>' + (D.next[A.how] || D.next.all).map(function (t) { return "<li>" + rich(t) + "</li>"; }).join("") + "</ol></section>";
  }
  function render(focus) {
    var body = stopped ? screenStop() : pos === 0 ? screenIntro() : pos <= N ? screenQuestion(pos) : pos === PORTAL ? screenPortal(pos) : pos < REVIEW ? screenTicks(pos) : screenReview(pos);
    root.innerHTML = (pos > 0 ? stages(pos) : "") + '<div class="error-summary" id="gs-err" role="alert" tabindex="-1" hidden></div><form class="gs-form" novalidate>' + body + "</form>";
    var h = document.getElementById("gs-h");
    document.title = (pos > 0 && h ? h.textContent + " | " : "") + siteTitle;
    if (pos > 0) keep();
    if (focus && h) { h.focus({ preventScroll: true }); root.scrollIntoView({ block: "start" }); }
  }

  /* ---- moving between screens; the browser's Back button works too ---- */
  function remember() { try { history.pushState({ gs: pos, stop: !!stopped }, "", "#step-" + pos + (stopped ? "-other" : "")); } catch (e) { /* not allowed here */ } }
  function go(i) { stopped = null; pos = i; remember(); render(true); }
  function back() {
    if (stopped) { stopped = null; remember(); render(true); return; }
    if (pos > 0) go(step(pos, -1));
  }
  window.addEventListener("popstate", function (e) {
    if (!e.state || typeof e.state.gs !== "number" || !html.classList.contains("gs-on")) return;   /* a link within the page, not a step */
    stopped = null;
    pos = Math.min(e.state.gs, firstOpen());
    render(true);
  });
  function fail(items) {
    var box = document.getElementById("gs-err");
    box.innerHTML = "<h2>" + (items.length === 1 ? "One thing is missing" : items.length + " things are missing") + "</h2><ul>" + items.map(function (x) { return '<li><a href="#' + x[0] + '" data-gs-jump="' + x[0] + '">' + esc(x[1]) + "</a></li>"; }).join("") + "</ul>";
    box.hidden = false;
    box.focus({ preventScroll: true });
    box.scrollIntoView({ block: "start" });
  }
  function submit() {
    if (pos >= 1 && pos <= N) {
      var q = D.questions[pos - 1], sel = root.querySelector('input[name="gs-a"]:checked');
      if (!sel) { fail([["gs-a0", "Choose an answer"]]); return; }
      if (q.id === D.feeBy && A[q.id] && A[q.id] !== sel.value)   /* the fee has changed: the payment lines must be ticked again */
        D.checks.forEach(function (x) { if (/\{fee\}/.test(x.t)) delete T[x.id]; });
      A[q.id] = sel.value;
      var o = option(q);
      if (o.stop) { stopped = o.stop; remember(); render(true); return; }
    } else if (pos === PORTAL) T["p-seen"] = true;
    else if (pos === PDF || pos === DOCS || pos === CHECKS || pos === ACCEPTS) {
      var name = pos === PDF ? "portal" : pos === DOCS ? "docs" : pos === CHECKS ? "checks" : "accepts";
      var missing = list(name).filter(function (x) { return !T[x.id]; });
      if (missing.length) { fail(missing.map(function (x) { return [x.id, "Not ticked: " + plain(x.p || x.t)]; })); return; }
    }
    if (fromReview) {                       /* after Change: back to the review, unless the new answer added something */
      var n = firstOpen();
      if (n === REVIEW) fromReview = false;
      go(n);
    } else go(step(pos, 1));
  }
  root.addEventListener("submit", function (e) { e.preventDefault(); submit(); });
  root.addEventListener("change", function (e) {
    var id = e.target.getAttribute("data-tick");
    if (id) { T[id] = e.target.checked; keep(); }
  });
  root.addEventListener("click", function (e) {
    var j = e.target.closest("[data-gs-jump]");
    if (j) { e.preventDefault(); var t = document.getElementById(j.getAttribute("data-gs-jump")); if (t) t.focus(); return; }
    var b = e.target.closest("[data-gs]");
    if (!b) return;
    var a = b.getAttribute("data-gs");
    if (a === "back") back();
    else if (a === "change") { fromReview = true; go(+b.getAttribute("data-to")); }
    else if (a === "print") printSheet(true);
    else if (a === "collect") printSheet(false);
    else if (a === "full") show(false);
    else if (a === "resume") { var s = saved(); if (s) resume(s); else render(true); }
    else if (a === "clear") { forget(); go(0); }
  });

  /* ---- the steps or the full page: the same address, one at a time ---- */
  function show(steps) {
    html.classList.toggle("gs-on", steps);
    if (!steps) document.title = siteTitle;
    if (steps) { pos = 0; stopped = null; try { history.replaceState({ gs: 0 }, "", location.pathname + location.search); } catch (e) { /* not allowed here */ } render(true); }
    else { var h1 = document.querySelector("main h1"); if (h1) { h1.setAttribute("tabindex", "-1"); h1.focus(); } window.scrollTo(0, 0); }
  }
  Array.prototype.forEach.call(document.querySelectorAll("[data-gs-start]"), function (b) { b.addEventListener("click", function () { show(true); }); });

  /* ---- the printed sheet; always in English, because it is signed ---- */
  var sheet = document.createElement("div");
  sheet.className = "gs-sheet notranslate";
  sheet.setAttribute("translate", "no");
  sheet.setAttribute("lang", "en");
  document.body.appendChild(sheet);
  function box(on) { return '<span class="gs-box' + (on ? " on" : "") + '"></span>'; }
  function lines(name) { return '<ul class="gs-plist">' + list(name).map(function (x) { return "<li>" + box(T[x.id]) + "<span>" + esc(plain(x.p || x.t)) + "</span></li>"; }).join("") + "</ul>"; }
  function buildSheet(final) {
    var docs = list("docs");
    sheet.classList.toggle("gs-dense", docs.length > (D.denseAt || 16));   /* very long lists: a little less space between rows, same type size */
    var top = '<div class="gs-ptop"><p class="gs-porg">Consulate General of India, Auckland</p><p class="gs-mark">REVIEW COPY, NOT FOR USE</p></div>' +
      "<h1>" + (final ? "Application cover sheet" : "Documents to collect") + "</h1>" +
      '<p class="gs-psub"><strong>' + esc(D.service) + "</strong> &nbsp;|&nbsp; Fee " + esc(feeNow()) + " &nbsp;|&nbsp; Prepared " + longDate(today) + " &nbsp;|&nbsp; Website page of " + esc(updated) + "</p>" +
      (final ? '<p class="gs-pnote">Sign this sheet and put it on top of the application. It is not a receipt and does not mean the application is accepted.</p>' :
        '<p class="gs-pnote">Collect these, then come back to the page to print the cover sheet. Do not sign or send this list.</p>');
    var answers = '<h2>1. Answers</h2><div class="gs-pans">' + answerRows().map(function (r) { return "<p><strong>" + esc(r[0].short) + ":</strong> " + esc(r[1]) + "</p>"; }).join("") + "</div>";
    var table = "<h2>2. Documents" + (final ? " enclosed" : "") + '</h2><table class="gs-ptab"><thead><tr><th scope="col">Document</th><th scope="col">' + (final ? "Applicant" : "Ready") + "</th>" + (final ? '<th scope="col">Office</th>' : "") + "</tr></thead><tbody>" +
      docs.map(function (x, k) {
        return "<tr><td>" + (k + 1) + ". " + esc(plain(x.p || x.t)) + (x.sub && !x.p ? " " + esc(x.sub.join("; or ")) : "") + "</td><td>" + box(T[x.id]) + "</td>" + (final ? "<td>" + box(false) + "</td>" : "") + "</tr>";
      }).join("") + "</tbody></table>";
    if (!final) { sheet.innerHTML = top + answers + table; return; }
    var kids = !!D.parentsWhen && applies({ when: D.parentsWhen });   /* a page for all ages: both parents sign for a child */
    var self = D.sign === "applicant" && !kids;        /* an adult signs for themselves; for a child, the parents sign */
    var one = !!D.oneParentWhen && applies({ when: D.oneParentWhen });   /* a single parent or guardian signs alone */
    var signs = !one && (A.consent === "both" || kids) ? ["Parent 1", "Parent 2"] : ["Parent or guardian"];
    sheet.innerHTML = top + answers + table +
      "<h2>3. I have checked</h2>" + lines("portal") + lines("checks") + "<h2>4. I accept</h2>" + lines("accepts") +
      '<h2>5. Signature</h2><p class="gs-pdecl">The information on this sheet is correct. I have enclosed the documents ticked in part 2 and I accept the points in part 4.</p>' +
      '<div class="gs-psig"><p class="w2">' + (self ? "Applicant's name" : "Child's name") + '</p><p class="w2">' + esc(D.refLabel || "Application file number or ARN") + '</p>' +
      (self ? '<p class="w2">Signature</p><p class="w2">Date</p>' :
        signs.map(function (s) { return '<p class="w2">' + s + ': name</p><p class="w1">Signature</p><p class="w1">Date</p>'; }).join("")) + "</div>" +
      '<div class="gs-poff"><p><strong>Office use</strong></p><p>Received on</p><p>Checked by</p><p>' + box(false) + " Complete &nbsp; " + box(false) + " Missing:</p></div>";
  }
  function printSheet(final) {
    buildSheet(final);
    html.classList.add("gs-print");
    try { window.print(); } catch (e) { html.classList.remove("gs-print"); }
  }
  window.addEventListener("beforeprint", function () {   /* the browser's own Print on the last screen prints the cover sheet too */
    if (html.classList.contains("gs-on") && !html.classList.contains("gs-print") && pos === REVIEW && !stopped) { buildSheet(true); html.classList.add("gs-print"); }
  });
  window.addEventListener("afterprint", function () { html.classList.remove("gs-print"); });

  /* a link to a part of the full page opens the full page; anything else opens the steps */
  var part = /^#(?!step-)./.test(location.hash) && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (part && part.id !== "main") { html.classList.remove("gs-on"); render(false); part.scrollIntoView(); }
  else {
    try { history.replaceState({ gs: 0 }, "", location.pathname + location.search); } catch (e) { /* not allowed here */ }
    render(false);
  }
  html.classList.add("gs-ready");   /* shows the "Start the steps" panel, which does nothing without this script */
  window.CGI_STEPS = true;
})();
