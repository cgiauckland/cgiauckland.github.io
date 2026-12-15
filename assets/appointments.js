/* Appointments - CGI Auckland website: book (appointments/book/) and track or cancel (appointments/manage/).
   Talks to the appointments web app (assets/appointments-config.js; until 10 December 2026 the grievance portal's). The dates and times shown here are always the current ones.
   The page gets free places only; booking details come back with the private link or the passport number and email. */
(function () {
  "use strict";
  var CFG = window.CGI_APPOINTMENTS || window.CGI_COMPLAINT || {};   /* a page loaded before 10 December 2026 still has the old setting */
  var ONLINE = !!(CFG.endpoint && CFG.live);
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var SERVICE_PAGE = { passport: "passport", misc: "certificates", oci: "oci", visa: "visa" };
  function $(id) { return document.getElementById(id); }
  function all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function val(id) { var n = $(id); return n ? String(n.value || "").trim() : ""; }
  function parseIso(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""));
    if (!m) return null;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCMonth() === +m[2] - 1 ? d : null;
  }
  function isoOf(d) { return d.toISOString().slice(0, 10); }
  function longDate(iso) { var d = parseIso(iso); return d ? DAYS[d.getUTCDay()] + " " + d.getUTCDate() + " " + MONTHS[d.getUTCMonth()] + " " + d.getUTCFullYear() : iso; }
  function smooth() { return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"; }
  function show(el) { el.hidden = false; if (el.focus) el.focus(); window.scrollTo({ top: el.getBoundingClientRect().top + window.pageYOffset - 20, behavior: smooth() }); }

  function getSlots(service) {
    var url = CFG.endpoint + (CFG.endpoint.indexOf("?") >= 0 ? "&" : "?") + "action=slots&service=" + encodeURIComponent(service);
    return fetch(url, { method: "GET" }).then(function (r) { return r.json(); });
  }
  function post(body) {
    return fetch(CFG.endpoint, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); });
  }

  /* error summary and field messages, as on the grievance portal */
  function errorBox(boxId, errors) {
    var box = $(boxId);
    if (!errors.length) { box.hidden = true; return; }
    box.querySelector("ul").innerHTML = errors.map(function (e) {
      return e[0] ? '<li><a href="#' + e[0] + '">' + esc(e[1]) + "</a></li>" : "<li>" + esc(e[1]) + "</li>";
    }).join("");
    show(box);
  }
  function fieldError(id, msg) {
    var e = $("e_" + id), w = $("w_" + id);
    if (e) { e.hidden = !msg; e.innerHTML = msg ? '<span class="vh">Error: </span>' + esc(msg) : ""; }
    if (w) w.classList.toggle("has-error", !!msg);
  }
  function linkErrors(boxId) {
    var box = $(boxId);
    if (!box) return;
    box.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("a"); if (!a) return;
      e.preventDefault();
      var t = $(a.getAttribute("href").slice(1));
      if (t) { t.scrollIntoView({ block: "center" }); if (t.focus) t.focus(); }
    });
  }
  var EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;
  function passportOf(s) { return String(s || "").toUpperCase().replace(/\s+/g, ""); }

  /* print one slip only (the confirmation, or one appointment card) */
  function printSlip(el) {
    all(".apt-print-target").forEach(function (n) { n.classList.remove("apt-print-target"); });
    el.classList.add("apt-print-target");
    document.documentElement.classList.add("print-apt");
    var done = function () { document.documentElement.classList.remove("print-apt"); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done);
    window.print();
    setTimeout(done, 1000);
  }

  /* ================================================================= booking page */
  var form = $("apform");
  if (form) {
    linkErrors("ap-errors");
    if (!ONLINE) { $("ap-off").hidden = false; form.hidden = true; return; }
    var state = { service: "", data: null, date: "", time: "" };
    var cal = $("ap-cal"), times = $("ap-times");

    function dayStatus(iso) {
      var d = state.data;
      if (iso < d.today) return "past";
      if (iso < d.first) return "past";
      if (iso > d.last) return "later";
      var day = state.byDate[iso];
      return day ? (day.status === "available" ? "open" : day.status === "full" ? "full" : "none") : "none";
    }
    var LABEL = { open: "available", full: "fully booked", none: "no service", past: "past date", later: "yet to open" };

    function renderCalendar() {
      var d = state.data, first = parseIso(d.first), last = parseIso(d.last);
      var html = "", m = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), 1));
      while (m <= last) {
        var y = m.getUTCFullYear(), mo = m.getUTCMonth();
        html += '<table class="apmonth"><caption>' + MONTHS[mo] + " " + y + "</caption><thead><tr>" +
          ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(function (w) { return '<th scope="col">' + w + "</th>"; }).join("") + "</tr></thead><tbody><tr>";
        var lead = (m.getUTCDay() + 6) % 7, cells = 0;
        for (var i = 0; i < lead; i++) { html += "<td></td>"; cells++; }
        for (var day = new Date(m.getTime()); day.getUTCMonth() === mo; day.setUTCDate(day.getUTCDate() + 1)) {
          if (cells && cells % 7 === 0) html += "</tr><tr>";
          var iso = isoOf(day), st = dayStatus(iso), lbl = longDate(iso) + ", " + LABEL[st];
          html += "<td>" + (st === "open"
            ? '<button type="button" class="d d-open" data-date="' + iso + '" aria-pressed="' + (iso === state.date) + '" aria-label="' + esc(lbl) + '">' + day.getUTCDate() + "</button>"
            : '<span class="d d-' + st + '" aria-label="' + esc(lbl) + '" role="img">' + day.getUTCDate() + "</span>") + "</td>";
          cells++;
        }
        while (cells % 7) { html += "<td></td>"; cells++; }
        html += "</tr></tbody></table>";
        m = new Date(Date.UTC(y, mo + 1, 1));
      }
      cal.innerHTML = html;
    }

    function renderTimes() {
      var w = $("w_a_time"), day = state.byDate[state.date];
      if (!state.date || !day || !day.slots) { w.hidden = true; times.innerHTML = ""; return; }
      $("ap-daylabel").textContent = "on " + longDate(state.date);
      times.innerHTML = day.slots.map(function (s, i) {
        var id = "t_" + i, full = !s.free;
        return '<div class="tslot' + (full ? " tslot--full" : "") + '"><input type="radio" name="a_time" id="' + id + '" value="' + esc(s.time) + '"' +
          (full ? " disabled" : "") + (s.time === state.time && !full ? " checked" : "") + '><label for="' + id + '">' + esc(s.time) +
          (full ? ' <span class="tfull">full</span>' : "") + "</label></div>";
      }).join("");
      w.hidden = false;
    }

    function loadSlots(keepChoice) {
      var svc = state.service, wrap = $("ap-calwrap"), loading = $("ap-loading");
      loading.hidden = false; loading.textContent = "Loading the available dates.";
      if (!keepChoice) { state.date = ""; state.time = ""; }
      return getSlots(svc).then(function (res) {
        if (svc !== state.service) return;                   /* the service changed meanwhile */
        if (!res || !res.ok) throw new Error(res && res.error || "no data");
        state.data = res; state.byDate = {};
        res.days.forEach(function (d) { state.byDate[d.date] = d; });
        if (state.date && dayStatus(state.date) !== "open") { state.date = ""; state.time = ""; }
        loading.hidden = true;
        renderCalendar(); renderTimes();
        wrap.hidden = false;
      }).catch(function () {
        loading.textContent = "The available dates could not be loaded just now. Please try again in a few minutes.";
        wrap.hidden = true;
      });
    }

    form.addEventListener("change", function (e) {
      var t = e.target;
      if (t.name === "a_service") {
        state.service = t.value;
        $("w_a_oci").hidden = t.value !== "oci";
        fieldError("a_service", "");
        loadSlots(false);
      } else if (t.name === "a_time") {
        state.time = t.value; fieldError("a_time", "");
      }
    });
    cal.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("button[data-date]");
      if (!b) return;
      state.date = b.getAttribute("data-date"); state.time = "";
      all("button[data-date]", cal).forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      fieldError("a_date", "");
      renderTimes();
      var first = times.querySelector("input:not([disabled])");
      if (first) first.focus();
    });

    function validate() {
      var errors = [];
      function need(id, ok, msg) { fieldError(id, ok ? "" : msg); if (!ok) errors.push([id, msg]); }
      var today = isoOf(new Date(Date.now() - new Date().getTimezoneOffset() * 60000));
      need("a_email", EMAIL.test(val("a_email")), "Enter an email address in the correct format, like name@example.com");
      need("a_passport", /^[A-Z0-9]{6,12}$/.test(passportOf(val("a_passport"))), "Enter the passport number, letters and numbers only");
      need("a_name", val("a_name").length >= 3, "Enter the full name as written in the passport");
      var iss = val("a_issued"), exp = val("a_expires");
      need("a_issued", !!parseIso(iss) && iss <= today, "Enter the date of issue of the passport");
      need("a_expires", !!parseIso(exp) && (!parseIso(iss) || exp > iss), "Enter the date of expiry of the passport, after the date of issue");
      var digits = val("a_mobile").replace(/\D/g, "");
      need("a_mobile", digits.length >= 7 && digits.length <= 15, "Enter a contact mobile number, with the country code");
      need("a_region", !!val("a_region"), "Choose your region of residence");
      need("a_service", !!state.service, "Choose a service");
      if (state.service) {
        need("a_date", !!state.date, "Choose an appointment date");
        if (state.date) need("a_time", !!state.time, "Choose a time slot");
      }
      var decl = $("a_decl").checked;
      fieldError("a_decl", decl ? "" : "Tick the declaration");
      if (!decl) errors.push(["a_decl", "Tick the declaration"]);
      if (state.service === "oci" && !$("a_oci").checked) errors.push(["a_oci", "Confirm that you have uploaded all your documents on the OCI Services Portal"]);
      return errors;
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var errors = validate();
      errorBox("ap-errors", errors);
      if (errors.length) return;
      var sending = $("ap-sending");
      form.hidden = true; sending.hidden = false; sending.focus();
      var payload = {
        action: "book", service: state.service, email: val("a_email"), passport: passportOf(val("a_passport")), name: val("a_name"),
        issued: val("a_issued"), expires: val("a_expires"), mobile: val("a_mobile"), region: val("a_region"),
        date: state.date, time: state.time, declaration: true, ociConfirm: state.service === "oci" && $("a_oci").checked,
        website: val("a_website")
      };
      post(payload).then(function (res) {
        sending.hidden = true;
        if (res && res.ok) return done(res, payload);
        form.hidden = false;
        if (res && res.taken) {
          state.time = "";
          loadSlots(true).then(function () {
            errorBox("ap-errors", [["w_a_date", (res.error || "That time is no longer available.") + " The dates and times have been updated."]]);
          });
          return;
        }
        errorBox("ap-errors", [["", "Your appointment was not booked" + (res && res.error ? ": " + res.error : ".")]]);
      }).catch(function () {
        sending.hidden = true; form.hidden = false;
        errorBox("ap-errors", [["", "Your appointment could not be booked just now. Your answers are still on this page: please try again in a few minutes."]]);
      });
    });

    function done(res, p) {
      $("d_ref").textContent = res.ref;
      $("d_date").textContent = longDate(res.date);
      $("d_time").textContent = res.time;
      $("d_counter").textContent = res.counter;
      $("d_service").textContent = res.service;
      $("d_name").textContent = p.name;
      $("d_passport").textContent = "ending " + p.passport.slice(-3);
      $("d_mail").innerHTML = res.emailed
        ? 'A confirmation has been emailed to <strong class="notranslate" translate="no">' + esc(p.email) + "</strong>. If you cannot find it, check your junk or spam folder."
        : "We could not email a confirmation this time. Print this page or save it as a PDF, and keep the private link below.";
      var link = "../manage/index.html" + (res.token ? "#ref=" + encodeURIComponent(res.ref) + "&t=" + encodeURIComponent(res.token) : "");
      $("d_manage").href = link;
      $("d_svcpage").href = "../../" + SERVICE_PAGE[p.service] + "/index.html";
      show($("ap-done"));
    }
    $("d_print").addEventListener("click", function () { printSlip($("ap-done")); });
  }

  /* ========================================================== track or cancel page */
  var mform = $("mgform");
  if (mform) {
    linkErrors("mg-errors");
    if (!ONLINE) { $("mg-off").hidden = false; mform.hidden = true; return; }
    var auth = null, list = $("mg-list");

    function render(res, note) {
      var items = res.appointments || [];
      $("mr-h").textContent = items.length > 1 ? "Your appointments" : "Your appointment";
      $("mg-status").textContent = note || "";
      list.innerHTML = items.map(function (a, i) {
        return '<div class="aptcard" id="ac_' + i + '"><h3>' + esc(longDate(a.date)) + (a.time ? " at " + esc(a.time) : "") + "</h3>" +
          '<dl class="apt-dl"><dt>Reference number</dt><dd class="notranslate" translate="no">' + esc(a.ref) + "</dd><dt>Status</dt><dd><span class=\"apst apst--" + esc(a.status.toLowerCase().replace(/[^a-z]/g, "")) + "\">" + esc(a.status) + "</span></dd>" +
          "<dt>Counter</dt><dd>" + esc(a.counter) + "</dd><dt>Service</dt><dd>" + esc(a.service) + "</dd><dt>Name</dt><dd class=\"notranslate\" translate=\"no\">" + esc(a.name) + "</dd>" +
          "<dt>Passport number</dt><dd>ending <span class=\"notranslate\" translate=\"no\">" + esc(a.passport) + "</span></dd></dl>" +
          (a.status === "Booked" ? '<p class="apt-bring">Bring this confirmation and your passport, your completed online application and all the documents listed for your service. Consulate General of India, Auckland, Level 14, SAP Tower, 151 Queen Street, Auckland 1010.</p>' : "") +
          '<p class="btnrow noprint"><button type="button" class="btn btn--secondary" data-print="' + i + '">Print or save as PDF</button>' +
          (a.canCancel ? '<button type="button" class="btn btn--danger" data-cancel="' + i + '">Cancel this appointment</button>' : "") + "</p>" +
          (a.canCancel ? '<div class="aptconfirm noprint" id="cc_' + i + '" hidden><p><strong>Cancel your appointment on ' + esc(longDate(a.date)) + " at " + esc(a.time) +
            "?</strong> This cannot be undone: the time is offered to other applicants.</p>" +
            '<p class="btnrow"><button type="button" class="btn btn--danger" data-yes="' + i + '">Yes, cancel it</button><button type="button" class="btn btn--secondary" data-no="' + i + '">Keep it</button></p></div>' : "") +
          "</div>";
      }).join("");
      list._items = items;
      show($("mg-result"));
    }

    function lookup(body) {
      var loading = $("mg-loading");
      loading.hidden = false; $("mg-result").hidden = true;
      return post(body).then(function (res) {
        loading.hidden = true;
        if (res && res.ok) { mform.hidden = true; $("mg-errors").hidden = true; render(res); return; }
        mform.hidden = false;
        errorBox("mg-errors", [["", res && res.error ? res.error : "No appointment matches these details."]]);
      }).catch(function () {
        loading.hidden = true; mform.hidden = false;
        errorBox("mg-errors", [["", "Your appointment could not be looked up just now. Please try again in a few minutes."]]);
      });
    }

    var h = (location.hash || "").replace(/^#/, ""), q = {};
    h.split("&").forEach(function (kv) { var i = kv.indexOf("="); if (i > 0) q[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1)); });
    if (q.ref && q.t) {
      auth = { ref: q.ref, token: q.t };
      mform.hidden = true;
      lookup({ action: "lookup", ref: q.ref, token: q.t });
    }

    mform.addEventListener("submit", function (e) {
      e.preventDefault();
      var errors = [];
      function need(id, ok, msg) { fieldError(id, ok ? "" : msg); if (!ok) errors.push([id, msg]); }
      need("m_passport", /^[A-Z0-9]{6,12}$/.test(passportOf(val("m_passport"))), "Enter the passport number you booked with");
      need("m_email", EMAIL.test(val("m_email")), "Enter the email address you booked with");
      errorBox("mg-errors", errors);
      if (errors.length) return;
      auth = { passport: passportOf(val("m_passport")), email: val("m_email") };
      lookup({ action: "lookup", passport: auth.passport, email: auth.email, ref: val("m_ref").toUpperCase() });
    });

    list.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("button"); if (!b) return;
      var items = list._items || [];
      if (b.hasAttribute("data-print")) printSlip($("ac_" + b.getAttribute("data-print")));
      else if (b.hasAttribute("data-cancel")) { var c = $("cc_" + b.getAttribute("data-cancel")); c.hidden = false; c.querySelector("[data-yes]").focus(); }
      else if (b.hasAttribute("data-no")) { $("cc_" + b.getAttribute("data-no")).hidden = true; }
      else if (b.hasAttribute("data-yes")) {
        var a = items[+b.getAttribute("data-yes")];
        b.disabled = true; b.textContent = "Cancelling...";
        var body = { action: "cancel", ref: a.ref };
        if (auth.token) body.token = auth.token; else { body.passport = auth.passport; body.email = auth.email; }
        post(body).then(function (res) {
          if (res && res.ok) { render(res, "Your appointment " + a.ref + " has been cancelled."); return; }
          b.disabled = false; b.textContent = "Yes, cancel it";
          errorBox("mg-errors", [["", res && res.error ? res.error : "The appointment could not be cancelled."]]);
        }).catch(function () {
          b.disabled = false; b.textContent = "Yes, cancel it";
          errorBox("mg-errors", [["", "The appointment could not be cancelled just now. Please try again in a few minutes."]]);
        });
      }
    });
  }
})();
