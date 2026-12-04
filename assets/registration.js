/* Registration of Indian nationals and Indian students - CGI Auckland website: register (register/) and see, update
   or remove a registration (register/manage/). Talks to the same web app as the grievance portal and appointments
   (assets/complaint-config.js). A registration comes back only with the private link from the confirmation email;
   asking for a new link gets the same answer whether or not anything matches. */
(function () {
  "use strict";
  var CFG = window.CGI_COMPLAINT || {};
  var ONLINE = !!(CFG.endpoint && CFG.live);
  var EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;
  var PASSPORT = /^[A-Z][0-9]{7}$/;
  var STAYS = ["Less than 3 months", "3 to 12 months", "1 to 3 years", "More than 3 years", "Living here permanently"];
  var ORG_TYPES = ["Community or cultural association", "Religious organisation", "Business or professional association",
                   "Student association", "Charity or welfare organisation", "Other"];
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function val(id) { var n = $(id); return n ? String(n.value || "").trim() : ""; }
  function setVal(id, v) { var n = $(id); if (n) n.value = v == null ? "" : String(v); }
  function parseIso(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""));
    if (!m) return null;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCMonth() === +m[2] - 1 ? d : null;
  }
  function today() { var n = new Date(); return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())); }
  function smooth() { return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"; }
  function show(el) { el.hidden = false; if (el.focus) el.focus(); window.scrollTo({ top: el.getBoundingClientRect().top + window.pageYOffset - 20, behavior: smooth() }); }
  function post(body) {
    return fetch(CFG.endpoint, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); });
  }
  function passportOf(s) { return String(s || "").toUpperCase().replace(/\s+/g, ""); }
  function digits(s) { return String(s || "").replace(/\D/g, "").length; }
  /* month fields: browsers without a month picker show a text box, so accept 2027-11, 11/2027 or 11-2027 */
  function monthOf(s) {
    s = String(s || "").trim();
    var m = /^(\d{4})-(\d{1,2})$/.exec(s) || null, y, mo;
    if (m) { y = m[1]; mo = m[2]; } else if ((m = /^(\d{1,2})[\/\-.](\d{4})$/.exec(s))) { y = m[2]; mo = m[1]; } else return s ? null : "";
    mo = +mo;
    return mo >= 1 && mo <= 12 ? y + "-" + ("0" + mo).slice(-2) : null;
  }

  /* error summary and field messages, as on the grievance portal */
  function errorBox(errors) {
    var box = $("rg-errors");
    if (!box) return;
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
  var box0 = $("rg-errors");
  if (box0) box0.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a"); if (!a) return;
    e.preventDefault();
    var t = $(a.getAttribute("href").slice(1));
    if (t) { t.scrollIntoView({ block: "center" }); if (t.focus) t.focus(); }
  });

  var form = $("rgform");
  var MODE = form ? form.getAttribute("data-mode") : "";
  var state = { kind: "", ref: "", token: "" };

  function kindNow() {
    if (MODE === "edit") return state.kind;
    var c = document.querySelector('input[name="r_kind"]:checked');
    return c ? c.value : "";
  }
  function showKind(k) {
    var org = k === "organisation";
    if ($("rg-nat")) $("rg-nat").hidden = k !== "national";
    if ($("rg-std")) $("rg-std").hidden = k !== "student";
    if ($("rg-org")) $("rg-org").hidden = !org;
    Array.prototype.forEach.call(document.querySelectorAll(".for-person"), function (w) { w.hidden = org; });
    /* shared fields, headings and declarations carry an organisation's wording in data-org */
    Array.prototype.forEach.call(document.querySelectorAll("[data-org]"), function (el) {
      if (!el.hasAttribute("data-person")) el.setAttribute("data-person", el.textContent);
      el.textContent = org ? el.getAttribute("data-org") : el.getAttribute("data-person");
    });
  }

  /* checks the form; returns [[field id, message], ...] and marks each field */
  var FIELDS = ["r_kind", "r_name", "r_passport", "r_email", "r_phone", "r_region", "r_address", "r_issued", "r_expires", "r_profession",
                "r_arrived", "r_stay", "r_ecname", "r_ecphone", "r_dob", "r_uni", "r_course", "r_end", "r_home", "r_family",
                "r_org", "r_orgtype", "r_orgno", "r_web", "r_contact", "r_role", "r_members", "r_about", "r_decl", "r_consent"];
  function check() {
    var errs = [], k = kindNow(), t = today(), org = k === "organisation";
    function bad(id, msg) { errs.push([id === "r_kind" ? "rk_national" : id, msg]); fieldError(id, msg); }
    FIELDS.forEach(function (id) { fieldError(id, ""); });
    if (MODE === "new" && !k) bad("r_kind", "Choose whether you are registering as an Indian national, as an Indian student or for an organisation.");
    if (!org && val("r_name").length < 3) bad("r_name", "Enter your full name as written in your passport.");
    if (!org && !PASSPORT.test(passportOf(val("r_passport")))) bad("r_passport", "Enter your Indian passport number: one letter followed by seven digits.");
    if (!EMAIL.test(val("r_email"))) bad("r_email", "Enter a valid email address.");
    if (digits(val("r_phone")) < 7 || digits(val("r_phone")) > 15) bad("r_phone", org ? "Enter a phone number in New Zealand for the organisation." : "Enter your phone or mobile number in New Zealand.");
    if (!val("r_region")) bad("r_region", org ? "Choose the region where the organisation is based." : "Choose your region.");
    if (val("r_address").length < 8) bad("r_address", org ? "Enter the address of the organisation in New Zealand." : "Enter your address in New Zealand.");
    if (org) {
      if (val("r_org").length < 2) bad("r_org", "Enter the name of the organisation.");
      if (ORG_TYPES.indexOf(val("r_orgtype")) < 0) bad("r_orgtype", "Choose the type of organisation.");
      if (val("r_contact").length < 3) bad("r_contact", "Enter the name of the contact person.");
      if (val("r_role").length < 2) bad("r_role", "Enter the contact person's role in the organisation.");
      if (val("r_members") && !/^\d{1,6}$/.test(val("r_members"))) bad("r_members", "Enter the approximate number of members as a number, or leave it empty.");
    } else if (k === "national") {
      var iss = parseIso(val("r_issued")), exp = parseIso(val("r_expires")), arr = parseIso(val("r_arrived"));
      if (!iss || iss > t) bad("r_issued", "Enter the date of issue of your passport.");
      if (!exp || (iss && exp <= iss)) bad("r_expires", "Enter the date of expiry of your passport. It must be after the date of issue.");
      if (val("r_profession").length < 2) bad("r_profession", "Enter your profession or occupation.");
      if (!arr || arr > t) bad("r_arrived", "Enter the date you arrived in New Zealand. It cannot be in the future.");
      if (STAYS.indexOf(val("r_stay")) < 0) bad("r_stay", "Choose how long you plan to stay in New Zealand.");
      if (val("r_ecphone") && (digits(val("r_ecphone")) < 7 || digits(val("r_ecphone")) > 15)) bad("r_ecphone", "Check the emergency contact phone number, or leave it empty.");
    } else if (k === "student") {
      var dob = parseIso(val("r_dob")), lim = new Date(t.getTime()); lim.setUTCFullYear(lim.getUTCFullYear() - 13);
      if (!dob || dob > lim || dob.getUTCFullYear() < 1940) bad("r_dob", "Enter your date of birth.");
      if (val("r_uni").length < 2) bad("r_uni", "Enter the name of your university or institution.");
      if (monthOf(val("r_end")) === null) bad("r_end", "Enter the expected end of your studies as a month and year, for example 11/2027, or leave it empty.");
      if (val("r_home").length < 8) bad("r_home", "Enter your permanent address.");
      if (digits(val("r_family")) < 7 || digits(val("r_family")) > 15) bad("r_family", "Enter the phone number of a parent or relative.");
    }
    if (!$("r_decl").checked) bad("r_decl", "Tick the declaration.");
    if (MODE === "new" && !$("r_consent").checked) bad("r_consent", "Tick the consent to register.");
    return errs;
  }
  function collect() {
    var k = kindNow();
    var b = { kind: k, email: val("r_email").toLowerCase(), phone: val("r_phone"), region: val("r_region"), address: val("r_address"),
              declaration: !!$("r_decl").checked };
    if (k === "organisation") {
      b.orgName = val("r_org"); b.orgType = val("r_orgtype"); b.orgNo = val("r_orgno"); b.website2 = val("r_web");
      b.contact = val("r_contact"); b.role = val("r_role"); b.members = val("r_members"); b.about = val("r_about");
      return b;
    }
    b.name = val("r_name"); b.passport = passportOf(val("r_passport"));
    if (k === "national") {
      b.issued = val("r_issued"); b.expires = val("r_expires"); b.profession = val("r_profession"); b.arrived = val("r_arrived");
      b.stay = val("r_stay"); b.ecName = val("r_ecname"); b.ecPhone = val("r_ecphone");
    } else {
      b.dob = val("r_dob"); b.university = val("r_uni"); b.course = val("r_course"); b.endOfStudy = monthOf(val("r_end")) || "";
      b.homeAddress = val("r_home"); b.familyPhone = val("r_family");
    }
    return b;
  }
  function fill(k, d) {
    setVal("r_email", d.email); setVal("r_phone", d.phone); setVal("r_region", d.region); setVal("r_address", d.address);
    if (k === "organisation") {
      setVal("r_org", d.orgName); setVal("r_orgtype", d.orgType); setVal("r_orgno", d.orgNo); setVal("r_web", d.website2);
      setVal("r_contact", d.contact); setVal("r_role", d.role); setVal("r_members", d.members); setVal("r_about", d.about);
      return;
    }
    setVal("r_name", d.name); setVal("r_passport", d.passport);
    if (k === "national") {
      setVal("r_issued", d.issued); setVal("r_expires", d.expires); setVal("r_profession", d.profession); setVal("r_arrived", d.arrived);
      setVal("r_stay", d.stay); setVal("r_ecname", d.ecName); setVal("r_ecphone", d.ecPhone);
    } else {
      setVal("r_dob", d.dob); setVal("r_uni", d.university); setVal("r_course", d.course); setVal("r_home", d.homeAddress); setVal("r_family", d.familyPhone);
      var e = $("r_end");
      if (e) { e.value = d.endOfStudy || ""; if (d.endOfStudy && !e.value) e.value = d.endOfStudy.slice(5) + "/" + d.endOfStudy.slice(0, 4); }
    }
  }
  function serverError(r) { return (r && r.error) || "Something went wrong. Please try again in a few minutes."; }
  function linkFor(ref, token) {
    var base = MODE === "new" ? "manage/index.html" : "index.html";
    return base + "#ref=" + encodeURIComponent(ref) + "&t=" + encodeURIComponent(token);
  }

  /* ================================================================= register page */
  if (form && MODE === "new") {
    if (!ONLINE) { $("rg-off").hidden = false; form.hidden = true; return; }
    Array.prototype.forEach.call(document.querySelectorAll('input[name="r_kind"]'), function (r) {
      r.addEventListener("change", function () { showKind(kindNow()); fieldError("r_kind", ""); });
    });
    if (/[?&]for=student\b/.test(location.search)) { $("rk_student").checked = true; }
    showKind(kindNow());
    var sending = false;
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (sending) return;
      var errs = check();
      if (errs.length) { errorBox(errs); return; }
      errorBox([]);
      var body = collect();
      body.action = "reg_add"; body.consent = !!$("r_consent").checked; body.website = val("r_website");
      sending = true;
      form.hidden = true;
      show($("rg-sending"));
      post(body).then(function (r) {
        sending = false;
        $("rg-sending").hidden = true;
        if (!r || !r.ok) { form.hidden = false; errorBox([["", serverError(r)]]); return; }
        $("d_ref").textContent = r.ref;
        $("d_mail").textContent = r.emailed
          ? "A confirmation with your private link has been emailed to " + body.email + ". It can take a few minutes to arrive; check your spam folder too."
          : "We could not send a confirmation email just now. Keep the private link below.";
        $("d_link").href = linkFor(r.ref, r.token);
        show($("rg-done"));
      }).catch(function () {
        sending = false;
        $("rg-sending").hidden = true;
        form.hidden = false;
        errorBox([["", "The registration could not be sent. Check your internet connection and try again."]]);
      });
    });
  }

  /* ================================================================= update or remove page */
  if (form && MODE === "edit") {
    if (!ONLINE) { $("mg-off").hidden = false; return; }
    var m = /ref=([^&]+)&t=([0-9a-f]{20,80})/i.exec(location.hash || "");
    if (!m) { $("mg-find").hidden = false; }
    else {
      state.ref = decodeURIComponent(m[1]); state.token = m[2];
      $("mg-loading").hidden = false;
      post({ action: "reg_get", ref: state.ref, token: state.token }).then(function (r) {
        $("mg-loading").hidden = true;
        if (!r || !r.ok) { errorBox([["", serverError(r)]]); $("mg-find").hidden = false; return; }
        state.kind = r.kind;
        $("mg-ref").textContent = r.ref;
        $("mg-kind").textContent = r.kind === "organisation" ? "Registered as an organisation." : r.kind === "student" ? "Registered as an Indian student." : "Registered as an Indian national.";
        showKind(r.kind);
        fill(r.kind, r.data);
        $("mg-edit").hidden = false;
      }).catch(function () {
        $("mg-loading").hidden = true;
        errorBox([["", "Your registration could not be opened. Check your internet connection and reload the page."]]);
      });
    }
    var busy = false;
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (busy) return;
      $("mg-saved").hidden = true;
      var errs = check();
      if (errs.length) { errorBox(errs); return; }
      errorBox([]);
      var body = collect();
      body.action = "reg_update"; body.ref = state.ref; body.token = state.token;
      busy = true;
      post(body).then(function (r) {
        busy = false;
        if (!r || !r.ok) { errorBox([["", serverError(r)]]); return; }
        fill(r.kind, r.data);
        $("r_decl").checked = false;
        show($("mg-saved"));
      }).catch(function () { busy = false; errorBox([["", "Your changes could not be sent. Check your internet connection and try again."]]); });
    });
    $("rm-btn").addEventListener("click", function () {
      if (busy) return;
      fieldError("r_rm", "");
      if (!$("r_rm").checked) { fieldError("r_rm", "Tick the box to confirm that you want to remove your registration."); errorBox([["r_rm", "Tick the box to confirm that you want to remove your registration."]]); return; }
      errorBox([]);
      busy = true;
      post({ action: "reg_remove", ref: state.ref, token: state.token, confirm: true }).then(function (r) {
        busy = false;
        if (!r || !r.ok) { errorBox([["", serverError(r)]]); return; }
        $("mg-edit").hidden = true;
        $("mg-saved").hidden = true;
        if (window.history && history.replaceState) history.replaceState(null, "", location.pathname);
        show($("mg-removed"));
      }).catch(function () { busy = false; errorBox([["", "The request could not be sent. Check your internet connection and try again."]]); });
    });

    /* lost link: a new one is emailed to the address on the registration */
    var lk = $("lkform");
    if (lk) lk.addEventListener("submit", function (e) {
      e.preventDefault();
      fieldError("l_passport", ""); fieldError("l_email", "");
      var errs = [], p = passportOf(val("l_passport")), em = val("l_email").toLowerCase();
      if (p && !PASSPORT.test(p)) { errs.push(["l_passport", "Enter your Indian passport number (one letter followed by seven digits), or leave it empty for an organisation."]); fieldError("l_passport", errs[errs.length - 1][1]); }
      if (!EMAIL.test(em)) { errs.push(["l_email", "Enter a valid email address."]); fieldError("l_email", errs[errs.length - 1][1]); }
      if (errs.length) { errorBox(errs); return; }
      errorBox([]);
      post({ action: "reg_link", passport: p, email: em, website: val("l_website") }).then(function (r) {
        if (!r || !r.ok) { errorBox([["", serverError(r)]]); return; }
        lk.hidden = true;
        show($("lk-done"));
      }).catch(function () { errorBox([["", "The request could not be sent. Check your internet connection and try again."]]); });
    });
  }
})();
