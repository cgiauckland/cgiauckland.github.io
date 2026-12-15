/* Grievance portal - CGI Auckland website.
   It checks the published processing time as soon as the dates are entered and gives an automatic response.
   Online mode (assets/complaint-config.js has an endpoint and live:true): the grievance and its documents go to
   the Consulate's register and the applicant gets a reference number. Email mode: nothing is sent or stored;
   the portal prepares an email for the applicant to send from their own account. Timelines follow
   www.cgiauckland.gov.in. */
(function () {
  "use strict";
  var form = document.getElementById("cform");
  if (!form) return;
  var ROOT = form.getAttribute("data-root") || "../../";

  /* ------------------------------------------------------------ timelines */
  var TL = {
    passport: { unit: "days", n: 30, text: "30 days after the Consulate receives the complete application", page: "passport/processing-time-and-status/" },
    surrender: { unit: "days", n: 90, text: "about 90 days from receipt of complete documents", page: "passport/surrender-certificate/" },
    pcc: { unit: "days", n: 42, text: "5-6 weeks after the Consulate receives the complete application", page: "pcc/processing-time-and-status/" },
    oci_fresh: { unit: "wdays", n: 45, text: "approximately 45 working days from the date of submission", page: "oci/processing-time-and-status/" },
    oci_reissue: { unit: "wdays", n: 55, text: "approximately 55 working days from the date of submission", page: "oci/processing-time-and-status/" },
    oci_update: { unit: "months", n: 1, from: "ack", text: "ordinarily one month from the date the online application was acknowledged", page: "oci/update/" },
    visa_nz: { unit: "wdays", n: 10, text: "8-10 working days for New Zealand passport holders", page: "visa/processing-time-and-status/" },
    visa_other: { unit: "wdays", n: 14, text: "12-14 working days for other passport holders", page: "visa/processing-time-and-status/" },
    misc: { unit: "wdays", n: 8, text: "5-8 working days for routine cases on an Indian passport", page: "certificates/processing-time/" }
  };
  var NO_TIMELINE = {
    spouse: "Spouse-based OCI applications have no fixed timeframe.",
    renounce: "No processing time is published for renunciation or cancellation of OCI.",
    pcc_foreign: "PCC and other services on non-Indian passports have no time limit.",
    misc_foreign: "Services on non-Indian passports have no time limit.",
    visa_restricted: "Visa applications from Pakistan, PR China and Sri Lankan origin applicants have no time limit.",
    evisa: "e-Visas are processed by the Ministry of Home Affairs, and the Consulate has no control over e-Visa applications. e-Visa queries: indian-evisa@gov.in or +91-11-24300666."
  };

  /* ----------------------------------------------------------- categories */
  var PAY_ISSUE = "Fee or payment problem, such as a payment not acknowledged or a wrong fee charged";
  var CATS = {
    passport: {
      title: "Passport services", desc: "First passport, reissue, Surrender Certificate",
      sub: [["Fresh passport (including a child born in New Zealand)", "passport"], ["Reissue of passport", "passport"],
            ["Surrender Certificate", "surrender"], ["Other passport matter", "passport"]],
      ref: ["Passport application or file number", "As shown on the Global Passport Seva portal", true],
      portal: "the Global Passport Seva portal",
      status: ["Application received", "Under processing at the Consulate", "Granted or printing", "Passport dispatched",
               "Objection or query raised", "No update visible", "Cannot access the portal"],
      issues: ["Processing delayed beyond published time", "Application returned or objection raised", "Status not updating on the portal",
               "Wrong particulars on the passport received", "Passport dispatched but not received", "Original documents not returned", PAY_ISSUE, "Other"],
      shot: true
    },
    oci: {
      title: "e-OCI card services", desc: "Fresh OCI, reissue, updates and the e-OCI card, renunciation",
      sub: [["New / fresh e-OCI card", "oci_fresh"], ["OCI on the basis of a spouse", "spouse"], ["Reissue of e-OCI card", "oci_reissue"],
            ["Update of passport or other details (OCI Miscellaneous Services, e-OCI card)", "oci_update"],
            ["Renunciation or cancellation of OCI", "renounce"]],
      ref: ["OCI application or file number", "Begins with NZLA, as on your application or the OCI status page", true],
      portal: "the OCI Services portal",
      status: ["Application submitted, under process", "Granted, e-OCI card available", "Documents deficient or query raised",
               "No update visible", "Cannot access the portal"],
      issues: ["Processing delayed beyond published time", "Status not updating", "Passport or documents held at the Consulate",
               "Cannot download the e-OCI card", "Wrong particulars on the OCI or e-OCI card", PAY_ISSUE, "Other"],
      shot: true
    },
    visa: {
      title: "Visa services", desc: "Regular (paper) visa or e-Visa",
      sub: [["Regular (paper) visa", "visa"], ["Visa in an old passport (transfer after passport renewal)", "visa"],
            ["e-Visa", "evisa"], ["Other visa matter", "visa"]],
      ref: ["Visa Application ID", "Regular visa IDs begin with NZLAV (indianvisaonline.gov.in)", true],
      portal: "the Indian Visa Online portal",
      status: ["Application received", "Under process", "Granted", "Passport ready for collection or dispatched", "Query raised",
               "No update visible", "Cannot access the portal"],
      issues: ["Processing delayed beyond published time", "Passport held, urgent travel", "Wrong visa type or duration granted",
               "Visa refused without communication", PAY_ISSUE, "Other"],
      shot: true, visaPassport: true
    },
    pcc: {
      title: "Police Clearance Certificate (PCC)", desc: "Indian or foreign passport holders",
      sub: [["PCC - Indian passport holder", "pcc"], ["PCC - New Zealand or other foreign passport holder", "pcc_foreign"]],
      ref: ["PCC application or file number", "As on your receipt or the portal", true],
      portal: "the portal or your receipt",
      status: ["Application received", "Police verification initiated", "Police verification pending", "PCC issued and emailed",
               "Objection or query raised", "No update visible", "Not applicable or no portal"],
      issues: ["Processing delayed beyond published time", "No update after the first 8-10 working days", "Police verification pending unusually long",
               "Wrong details on the PCC issued", PAY_ISSUE, "Other"],
      shot: true, traffic: true
    },
    misc: {
      title: "Certificates, attestation and other services", desc: "Attestation, power of attorney, affidavits, certificates, driving licence confirmation",
      sub: [["Attestation of documents", "misc"], ["Power of attorney", "misc"], ["Affidavit or declaration", "misc"],
            ["Certificate of Birth, NRI certificate or life certificate", "misc"], ["Driving licence confirmation", "misc"],
            ["Other miscellaneous service", "misc"]],
      ref: ["Application or receipt reference", "As on your payment receipt or the Indian consular services portal", false],
      portal: "your receipt or emails from the Consulate",
      status: ["Submitted, awaiting processing", "Query raised", "Ready or returned", "No information received"],
      issues: ["Processing delayed beyond published time", "Original documents held or not returned", "Error in the attested document", PAY_ISSUE, "Other"],
      shot: false, miscPassport: true
    },
    emergency: {
      title: "Emergency services", desc: "Emergency Certificate, emergency visa, body or ashes to India",
      sub: [["Emergency Certificate", "emergency"], ["Emergency visa", "emergency"], ["Taking a body or ashes to India", "emergency"]],
      ref: ["Reference number", "If you have one", false],
      portal: "your receipt or emails from the Consulate",
      status: ["Submitted, awaiting processing", "Query raised", "No information received"],
      issues: ["No response to emergency request", "Delay is causing serious hardship", "Other"],
      shot: false
    },
    refund: { title: "Refund request", desc: "Fee paid twice, excess payment, service not used" },
    no_appointment: { title: "Lack of appointment", desc: "No slots available on the booking system" },
    other: { title: "Other or general grievance", desc: "Anything not covered above, such as communication issues" }
  };

  /* -------------------------------------------------------------- helpers */
  function $(id) { return document.getElementById(id); }
  function val(id) { var n = $(id); return n ? String(n.value || "").trim() : ""; }
  function checked(name) { var n = form.querySelector('input[name="' + name + '"]:checked'); return n ? n.value : ""; }
  function all(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  /* each option carries its English text as a fixed value, so an automatic translation of the page changes only what is shown */
  function opts(list) { return '<option value="">Select</option>' + list.map(function (o) { return '<option value="' + esc(o) + '">' + esc(o) + "</option>"; }).join(""); }

  /* One labelled field with hint and error slots. kind: text | date | select | textarea | number */
  function field(id, label, o) {
    o = o || {};
    var hint = o.hint ? '<p class="hint" id="h_' + id + '">' + o.hint + "</p>" : "";
    var desc = o.hint ? ' aria-describedby="h_' + id + '"' : "";
    var opt = o.optional ? ' <span class="opt">(optional)</span>' : "";
    var ctl;
    if (o.kind === "select") ctl = '<select id="' + id + '" name="' + id + '"' + desc + ">" + opts(o.options) + "</select>";
    else if (o.kind === "textarea") ctl = '<textarea id="' + id + '" name="' + id + '" rows="6"' + desc + (o.max ? ' maxlength="' + o.max + '"' : "") + "></textarea>";
    else ctl = '<input id="' + id + '" name="' + id + '" type="' + (o.kind || "text") + '"' + desc + (o.extra || "") + ">";
    return '<div class="field" id="w_' + id + '"><label for="' + id + '">' + label + opt + "</label>" + hint +
      '<p class="field-error" id="e_' + id + '" hidden></p>' + ctl + "</div>";
  }
  /* A document the applicant gives. Online mode: an upload box. Email mode: a note on what to attach to the email.
     level: "optional" | "recommended" | "required" | "payment" (needed only for a fee or payment problem) */
  var LEVEL_TEXT = { optional: " (optional)", recommended: " (recommended)", required: "", payment: " (needed for a fee or payment problem)" };
  var LEVEL_EMAIL = { optional: " (if you have it)", recommended: "", required: "", payment: " (needed for a fee or payment problem)" };
  function fileField(id, label, hint, level) {
    if (ONLINE) return uploadField(id, label + LEVEL_TEXT[level], hint, false);
    var must = level === "recommended" || level === "required";
    return '<div class="attach-note" id="w_' + id + '" data-attach="' + esc(label + LEVEL_EMAIL[level]) + '"' +
      (must ? ' data-required="' + esc(label.replace(/\byour\b/g, "my")) + '"' : "") + ">" +
      "<p><strong>Attach to your email" + LEVEL_EMAIL[level] + ":</strong> " + esc(label) + ". " + esc(hint) + "</p></div>";
  }
  function hasFiles(id) { var n = $(id); return !!(n && n.files && n.files.length); }
  function payNeeded() { return current === "refund" || val("f_issue") === PAY_ISSUE; }

  /* -------------------------------------------------------- category list */
  var catBox = $("catcards");
  catBox.innerHTML = Object.keys(CATS).map(function (k) {
    var c = CATS[k];
    return '<div class="rcard"><input type="radio" name="cat" id="cat_' + k + '" value="' + k + '" aria-describedby="cd_' + k + '">' +
      '<label for="cat_' + k + '"><span class="rt">' + esc(c.title) + '</span><span class="rd" id="cd_' + k + '">' + esc(c.desc) + "</span></label></div>";
  }).join("");
  /* Emergency: calling the emergency number comes first, so say so right under the choice, before step 3 */
  var EMCALL = '<p><strong>First, call <a class="emtel" href="tel:+64212227651">+64 21 222 7651</a></strong> (24 hours, 7 days) ' +
    "if there is a death or medical emergency. Call before you fill in the rest of this form.</p>" +
    "<p>Use this form for a grievance about an emergency service, for example no response to an Emergency Certificate request.</p>";
  (function () { /* place the box directly after the Emergency card, across the full width of the grid */
    var em = $("emcall"), card = $("cat_emergency");
    if (em && card) card.parentNode.insertAdjacentElement("afterend", em);
  })();
  catBox.addEventListener("change", function (e) {
    if (e.target.name !== "cat") return;
    var em = $("emcall"), isEm = e.target.value === "emergency";
    if (em) { em.hidden = !isEm; em.innerHTML = isEm ? EMCALL : ""; }
    buildDetail(e.target.value);
  });

  var detail = $("detailcard"), detailBody = $("detailbody"), uploads = $("uploadzone");
  var banner = $("timelineBanner"), urgencyBox = $("urgency");
  var current = null;
  var verdict = { state: "pending", text: "Not checked" };

  /* ---------------------------------------------------- step 3 per category */
  function serviceFields(c) {
    var h = field("f_sub", "Which service exactly?", { kind: "select", options: c.sub.map(function (s) { return s[0]; }) });
    if (c.visaPassport) h += field("f_visapp", "Passport used for the visa application", { kind: "select",
      options: ["New Zealand passport", "Other passport", "Pakistan, PR China or Sri Lankan origin applicant"] });
    if (c.miscPassport) h += field("f_miscpp", "Passport held by the applicant", { kind: "select", options: ["Indian passport", "Other passport"] });
    if (c.traffic) h += '<div class="field checkline"><input type="checkbox" id="f_traffic"><label for="f_traffic">This PCC is for traffic convictions, a taxi licence or a passenger endorsement</label></div>';
    h += field("f_ref", c.ref[0], { hint: c.ref[1], optional: !c.ref[2] });
    h += '<div id="physical">' +
      field("f_subdate", "Date the Consulate received your application", { kind: "date",
        hint: "If you sent it by courier: the delivery date in the tracking. If you came in person: your appointment date. If you used the drop box: the date you put it in." }) +
      field("f_mode", "How did you submit it?", { kind: "select", options: ["In person at the Consulate", "By courier", "In the Consulate's drop box"] }) +
      '<p class="note" id="modenote" hidden></p>' +
      '<div id="courierbox" hidden>' + field("f_tracking", "Courier tracking number", { optional: true, hint: "Helps confirm the delivery date." }) + "</div></div>";
    h += '<div id="ackbox" hidden>' + field("f_ackdate", "Date your online application was acknowledged", { kind: "date",
      hint: "Shown on the OCI Services portal for OCI Miscellaneous Services applications." }) + "</div>";
    h += field("f_status", "Current status shown on " + c.portal, { kind: "select", options: c.status });
    h += field("f_issue", "Type of issue", { kind: "select", options: c.issues });
    if (c.notice) h += '<p class="note note--em">' + c.notice + "</p>";
    return h;
  }

  function buildDetail(key) {
    current = key;
    var c = CATS[key];
    detail.appendChild(banner); detail.appendChild(urgencyBox); // keep them safe while the details are rebuilt
    detailBody.innerHTML = ""; uploads.innerHTML = "";
    [detail, $("desccard"), $("declcard")].forEach(function (s) { s.hidden = false; });
    hideBanner();
    if (c.sub) {
      detailBody.innerHTML = serviceFields(c);
      uploads.innerHTML = fileField("f_shot", "Screenshot of the current status on " + c.portal,
        c.shot ? "A screenshot of the status page as you see it today." : "Attach one if you have it.", c.shot ? "recommended" : "optional") +
        fileField("f_pay", "Proof of payment", "A screenshot of the bank transaction or your payment receipt, showing the date and the amount.",
          c.issues.indexOf(PAY_ISSUE) >= 0 ? "payment" : "optional") +
        fileField("f_receipt", "Copy of your submission receipt", "Optional but helpful.", "optional");
    } else if (key === "refund") {
      detailBody.innerHTML =
        '<div class="note note--policy"><p><strong>Published refund policy:</strong> "Fees once received will not be refunded under any circumstances, even if the application is withdrawn by the applicant or services are not provided." (Passport, visa and OCI fee pages.)</p></div>' +
        field("f_sub", "Which service was the payment for?", { kind: "select", options: ["Passport", "OCI", "Visa", "PCC", "Certificates, attestation or other services", "Other"] }) +
        field("f_ref", "Application reference number", { optional: true, hint: "If an application was made." }) +
        field("f_issue", "Reason for the request", { kind: "select", options: ["Fee paid twice (duplicate payment)", "More than the fee paid",
          "Payment made but application not submitted or withdrawn before processing", "Application returned or rejected", "Paid for the wrong service", "Other"] }) +
        field("f_paydate", "Date of payment", { kind: "date" }) +
        field("f_amount", "Amount paid (NZD)", { kind: "text", extra: ' inputmode="decimal" autocomplete="off"', hint: "For example 452.00" }) +
        field("f_paymode", "How did you pay?", { kind: "select", options: ["Online bank transfer (bill payment)", "Debit card at the Consulate counter", "Other"] }) +
        field("f_payref", "Transaction or receipt reference") +
        '<fieldset class="field"><legend>Have you already asked for this refund by email?</legend><div class="inline-radios">' +
        '<div><input type="radio" name="refprior" id="rp_no" value="No" checked><label for="rp_no">No</label></div>' +
        '<div><input type="radio" name="refprior" id="rp_yes" value="Yes"><label for="rp_yes">Yes</label></div></div></fieldset>' +
        '<p class="note">For your security, do not enter bank account details in this form. If a refund is approved, the Consulate contacts you separately.</p>';
      uploads.innerHTML = fileField("f_pay", "Proof of payment", "A screenshot of the bank transaction, a bank statement line or your receipt, showing the date and the amount.", "required");
      showBanner("grey", "No timeline check for this category", "Refund requests are examined on their facts.");
      verdict = { state: "na", text: "N/A - no timeline check for refunds" };
    } else if (key === "no_appointment") {
      detailBody.innerHTML =
        field("f_sub", "Which service are you trying to book?", { kind: "select", options: ["Passport", "OCI", "Visa", "PCC", "Certificates, attestation or other services", "Other"] }) +
        '<p class="note" id="courieralt" hidden></p>' +
        field("f_firsttry", "When did you first try to book?", { kind: "date" }) +
        field("f_tries", "Roughly how many times have you tried?", { kind: "select", options: ["1-2 times", "3-5 times", "6-10 times", "More than 10 times"] }) +
        field("f_issue", "Is there a deadline?", { kind: "select", options: ["Travel booked or soon", "Visa or passport expiring soon",
          "Employment or study requirement with a deadline", "Family emergency", "No specific deadline"] }) +
        '<div id="urgdatebox" hidden>' + field("f_urgdate", "The deadline or travel date", { kind: "date", optional: true }) + "</div>";
      uploads.innerHTML = fileField("f_shot", "Screenshot of the booking system showing no slots", "The appointment calendar as you see it, including the dates it shows.", "recommended");
      showBanner("grey", "No timeline check for this category", "Appointment availability is checked against the booking system's records.");
      verdict = { state: "na", text: "N/A - appointment availability complaint" };
    } else if (key === "other") {
      detailBody.innerHTML =
        field("f_issue", "Type of issue", { kind: "select", options: ["No reply to my emails", "Unable to reach the Consulate by phone",
          "Conduct at the Consulate counter", "Website information incorrect or out of date", "Suggestion or feedback", "Other"] }) +
        field("f_ref", "Related application reference number", { optional: true });
      showBanner("grey", "No timeline check for this category", "General grievances are reviewed individually.");
      verdict = { state: "na", text: "N/A - general grievance" };
    }
    var after = $("ackbox"); // show the timeline result right after the dates it depends on
    if (after) { after.parentNode.insertBefore(urgencyBox, after.nextSibling); after.parentNode.insertBefore(banner, after.nextSibling); }
    wire(key);
    var h = $("s3h"); if (h) h.scrollIntoView({ behavior: smooth(), block: "start" });
  }
  function smooth() { return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"; }

  /* ------------------------------------------------------- dynamic wiring */
  function timelineKey() {
    var c = CATS[current]; if (!c || !c.sub) return null;
    var sub = val("f_sub"); if (!sub) return null;
    var key = null;
    c.sub.forEach(function (s) { if (s[0] === sub) key = s[1]; });
    if (key === "visa") {
      var p = val("f_visapp"); if (!p) return null;
      key = p.indexOf("New Zealand") === 0 ? "visa_nz" : (p.indexOf("Other") === 0 ? "visa_other" : "visa_restricted");
    }
    if (key === "misc") {
      var m = val("f_miscpp"); if (!m) return null;
      if (m !== "Indian passport") key = "misc_foreign";
    }
    return key;
  }

  function wire(key) {
    ["f_sub", "f_visapp", "f_miscpp", "f_subdate", "f_ackdate", "f_mode"].forEach(function (id) {
      var n = $(id); if (n) n.addEventListener("change", function () { syncFields(); runTimeline(); });
    });
    if (!ONLINE) ["f_shot", "f_pay", "f_receipt"].forEach(function (id) { var n = $(id); if (n) n.addEventListener("change", function () { checkFiles(n); }); });
    if (key === "no_appointment") {
      $("f_issue").addEventListener("change", function (e) { $("urgdatebox").hidden = !/Travel|expiring|deadline/i.test(e.target.value) || /No specific/.test(e.target.value); });
      $("f_sub").addEventListener("change", function (e) {
        var v = e.target.value, n = $("courieralt");
        if (["Passport", "PCC", "Certificates, attestation or other services"].indexOf(v) >= 0) {
          n.innerHTML = "<strong>You may not need an appointment.</strong> This service can also be sent by courier, with a self-addressed prepaid return courier envelope that has tracking. Visa and OCI applications are accepted by appointment only.";
          n.hidden = false;
        } else if (v === "OCI" || v === "Visa") {
          n.innerHTML = "Visa and OCI applications are accepted by appointment only; they are not accepted by courier.";
          n.hidden = false;
        } else n.hidden = true;
      });
    }
  }

  function subKey() {
    var c = CATS[current], sub = val("f_sub"), k = null;
    if (c && c.sub) c.sub.forEach(function (s) { if (s[0] === sub) k = s[1]; });
    return k;
  }
  function syncFields() {
    var online = subKey() === "oci_update";
    var vp = $("w_f_visapp"); if (vp) vp.hidden = subKey() === "evisa";
    var phys = $("physical"), ack = $("ackbox");
    if (phys) phys.hidden = online;
    if (ack) ack.hidden = !online;
    var mode = val("f_mode"), note = $("modenote"), cb = $("courierbox");
    if (cb) cb.hidden = mode !== "By courier";
    if (note) {
      if (mode && mode !== "In person at the Consulate" && (current === "oci" || current === "visa") && !online) {
        note.textContent = "Visa and OCI applications are accepted by appointment only; they are not accepted by courier. If you sent one by courier or put it in the drop box, say so in your description.";
        note.hidden = false;
      } else note.hidden = true;
    }
  }

  /* ------------------------------------------------------- timeline check */
  function addWorkingDays(d, n) { var x = new Date(d); var a = 0; while (a < n) { x.setDate(x.getDate() + 1); var w = x.getDay(); if (w !== 0 && w !== 6) a++; } return x; }
  function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function addMonths(d, n) { var x = new Date(d); var day = x.getDate(); x.setMonth(x.getMonth() + n); if (x.getDate() < day) x.setDate(0); return x; }
  function daysBetween(a, b) { return Math.round((b - a) / 86400000); }
  function fmt(d) { return d.toLocaleDateString("en-NZ", { day: "numeric", month: "long", year: "numeric" }); }
  function dmy(d) { return ("0" + d.getDate()).slice(-2) + "/" + ("0" + (d.getMonth() + 1)).slice(-2) + "/" + d.getFullYear(); }
  function iso(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function parseDate(s) { return s ? new Date(s + "T00:00:00") : null; }
  function today() { var t = new Date(); t.setHours(0, 0, 0, 0); return t; }

  function runTimeline() {
    var c = CATS[current]; if (!c || !c.sub) return;
    var key = timelineKey();
    if (!key) { hideBanner(); return; }
    if (key === "emergency") {
      showBanner("green", "Priority handling", "Emergency matters have no waiting period. Your grievance is flagged for immediate attention.");
      verdict = { state: "priority", key: key, text: "PRIORITY - emergency, immediate attention" }; return;
    }
    if (NO_TIMELINE[key]) {
      showBanner("grey", "No published processing time to check against", NO_TIMELINE[key] + " Your grievance is still registered and reviewed.");
      verdict = { state: "na", key: key, text: "N/A - " + NO_TIMELINE[key] }; return;
    }
    var rule = TL[key];
    var start = parseDate(val(rule.from === "ack" ? "f_ackdate" : "f_subdate"));
    if (!start) { hideBanner(); return; }
    var t = today();
    if (start > t) { showBanner("red", "Check the date", "The date cannot be in the future."); verdict = { state: "error", text: "Invalid date" }; return; }
    var end = rule.unit === "days" ? addDays(start, rule.n) : rule.unit === "wdays" ? addWorkingDays(start, rule.n) : addMonths(start, rule.n);
    var link = ' <a href="' + ROOT + rule.page + 'index.html">Published processing time</a>';
    var base = { key: key, start: start, end: end, rule: rule };
    if (t <= end) {
      var left = daysBetween(t, end);
      showBanner("amber", "Still within the published processing time",
        "The published time for this service is <strong>" + rule.text + "</strong>. From the date you gave, the processing window runs until about <strong>" +
        fmt(end) + "</strong> (" + left + " more day" + (left === 1 ? "" : "s") + ")." + link);
      verdict = Object.assign({ state: "within", text: "WITHIN timeline (window ends " + fmt(end) + ")" }, base);
      urgencyBox.hidden = false;
    } else {
      var over = daysBetween(end, t);
      showBanner("red", "The published processing time has passed",
        "The published time for this service is <strong>" + rule.text + "</strong>, which ended around <strong>" + fmt(end) +
        "</strong>, about " + over + " day" + (over === 1 ? "" : "s") + " ago. Your grievance is flagged for priority review." + link);
      verdict = Object.assign({ state: "overdue", text: "TIMELINE EXCEEDED by ~" + over + " days (window ended " + fmt(end) + ")" }, base);
    }
  }

  /* The automatic response shown with the result, and repeated by the server in the acknowledgement email. */
  function autoAnswer(cat, urgency) {
    var v = verdict, p = [], title = "";
    if (v.state === "overdue") {
      title = "Past the published processing time";
      p.push("The published time for this service is <strong>" + esc(v.rule.text) + "</strong>. From the date you gave, it ended on about <strong>" + fmt(v.end) + "</strong>.");
      p.push("Your grievance is marked for priority review.");
    } else if (v.state === "within") {
      title = "Still within the published processing time";
      p.push("The published time for this service is <strong>" + esc(v.rule.text) + "</strong>. From the date you gave, it ends on about <strong>" + fmt(v.end) + "</strong>.");
      p.push(urgency === "urgent" ? "Your grievance is marked as urgent and will be looked at, but it does not shorten the normal processing of your application."
        : "A grievance is not needed before then.");
    } else if (v.state === "priority") {
      title = "Emergency: call the emergency number first";
      p.push("If you have not called yet, call <a href=\"tel:+64212227651\">+64 21 222 7651</a> now (24 hours, 7 days).");
      p.push("Your grievance is flagged for immediate attention.");
    } else if (v.state === "na" && v.key && NO_TIMELINE[v.key]) {
      title = "No published processing time for this service";
      p.push(esc(NO_TIMELINE[v.key]) + " Your grievance will be reviewed on its facts.");
    } else if (cat === "refund") {
      title = "Refund requests";
      p.push("Refund requests are examined on their facts. The published policy is that fees once received are not refunded, even if an application is withdrawn or a service is not provided.");
      p.push("If a refund is approved, the Consulate contacts you separately. Do not send bank account details by email.");
    } else if (cat === "no_appointment") {
      title = "Appointments";
      var s = val("f_sub");
      if (["Passport", "PCC", "Certificates, attestation or other services"].indexOf(s) >= 0) p.push("This service can also be applied for by courier, without an appointment, with a self-addressed prepaid return courier envelope that has tracking.");
      else if (s === "OCI" || s === "Visa") p.push("Visa and OCI applications are accepted by appointment only.");
      p.push("Appointment availability is checked against the booking system's records.");
    } else if (cat === "other") {
      title = "General grievances";
      p.push("General grievances are reviewed individually.");
    }
    return title ? { title: title, html: '<p class="auto-label">Automatic response</p><h3>' + title + "</h3>" + p.map(function (x) { return "<p>" + x + "</p>"; }).join("") } : null;
  }
  function showAuto(a) {
    all("[data-auto]").forEach(function (n) { n.hidden = !a; n.innerHTML = a ? a.html : ""; });
  }
  function showBanner(cls, title, body) {
    banner.className = "tl-banner tl-" + cls; banner.innerHTML = "<p><strong>" + title + "</strong></p><p>" + body + "</p>"; banner.hidden = false;
    if (cls !== "amber") urgencyBox.hidden = true;
  }
  function hideBanner() { banner.hidden = true; banner.innerHTML = ""; urgencyBox.hidden = true; verdict = { state: "pending", text: "Not checked" }; }

  /* ---------------------------------------------------------- files */
  function checkFiles(input) {
    var err = $("e_" + input.id), ok = $("ok_" + input.id);
    var files = Array.prototype.slice.call(input.files || []);
    var msg = "";
    if (files.length > 2) msg = "Choose up to 2 files here.";
    files.forEach(function (f) {
      if (!msg && f.size > 5 * 1024 * 1024) msg = '"' + f.name + '" is larger than 5 MB.';
      if (!msg && !/\.(jpe?g|png|pdf)$/i.test(f.name)) msg = '"' + f.name + '" is not a JPG, PNG or PDF file.';
    });
    if (ok) { ok.hidden = !files.length || !!msg; ok.textContent = files.length ? "Chosen: " + files.map(function (f) { return f.name; }).join(", ") : ""; }
    setError(input.id, msg);
    if (msg) input.value = "";
    return !msg;
  }


  /* --------------------------------------------- applicant and prior boxes */
  form.addEventListener("change", function (e) {
    if (e.target.name === "isapplicant") $("onbehalf").hidden = checked("isapplicant") !== "No";
    if (e.target.name === "prior") $("priorbox").hidden = checked("prior") !== "Yes";
  });

  /* ----------------------------------------------------------- validation */
  var errors = [];
  function setError(id, msg) {
    var e = $("e_" + id), n = $(id);
    if (e) { e.hidden = !msg; e.innerHTML = msg ? '<span class="vh">Error: </span>' + esc(msg) : ""; }
    if (n) {
      if (msg) n.setAttribute("aria-invalid", "true"); else n.removeAttribute("aria-invalid");
      var ids = (n.getAttribute("aria-describedby") || "").split(" ").filter(function (x) { return x && x !== "e_" + id; });
      if (msg) ids.push("e_" + id);
      if (ids.length) n.setAttribute("aria-describedby", ids.join(" ")); else n.removeAttribute("aria-describedby");
    }
    var w = $("w_" + id); if (w) w.classList.toggle("has-error", !!msg);
  }
  function need(id, ok, msg) {
    var n = $(id);
    if (!n || (n.closest && n.closest("[hidden]"))) { setError(id, ""); return; }
    setError(id, ok ? "" : msg);
    if (!ok) errors.push([id, msg]);
  }
  function pastDate(s) { var d = parseDate(s); return !!d && d <= today(); }

  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    errors = [];
    need("f_name", val("f_name").length >= 3, "Enter your full name");
    need("f_email", /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(val("f_email")), "Enter an email address in the correct format, like name@example.com");
    need("f_phone", val("f_phone").replace(/\D/g, "").length >= 7, "Enter a contact phone number");
    need("f_city", val("f_city").length >= 8, "Enter your postal address");
    if (checked("isapplicant") === "No") {
      need("f_appname", val("f_appname").length >= 3, "Enter the applicant's full name");
      need("f_relation", val("f_relation").length >= 2, "Enter your relationship to the applicant");
    }
    var cat = checked("cat");
    setError("cat_passport", "");
    $("e_cat").hidden = !!cat;
    if (!cat) { errors.push(["cat_passport", "Choose what your grievance is about"]); $("e_cat").innerHTML = '<span class="vh">Error: </span>Choose what your grievance is about'; }
    if (cat) {
      var c = CATS[cat];
      need("f_sub", val("f_sub") !== "", "Choose the service");
      need("f_visapp", val("f_visapp") !== "", "Choose the passport used for the visa application");
      need("f_miscpp", val("f_miscpp") !== "", "Choose the passport held by the applicant");
      if (c.ref && c.ref[2]) need("f_ref", val("f_ref").length >= 4, "Enter the reference number shown on your receipt or the portal");
      need("f_subdate", pastDate(val("f_subdate")), "Enter the date the Consulate received your application. It cannot be in the future");
      need("f_ackdate", pastDate(val("f_ackdate")), "Enter the date your online application was acknowledged. It cannot be in the future");
      need("f_mode", val("f_mode") !== "", "Choose how you submitted the application");
      need("f_status", val("f_status") !== "", "Choose the current status");
      need("f_issue", val("f_issue") !== "", cat === "no_appointment" ? "Choose whether there is a deadline" : "Choose the type of issue");
      if (cat === "refund") {
        need("f_paydate", pastDate(val("f_paydate")), "Enter the date of payment. It cannot be in the future");
        need("f_amount", /^\d+(\.\d{1,2})?$/.test(val("f_amount")), "Enter the amount paid, like 452.00");
        need("f_paymode", val("f_paymode") !== "", "Choose how you paid");
        need("f_payref", val("f_payref").length >= 3, "Enter the transaction or receipt reference");
      }
      if (cat === "no_appointment") {
        need("f_firsttry", pastDate(val("f_firsttry")), "Enter the date you first tried to book. It cannot be in the future");
        need("f_tries", val("f_tries") !== "", "Choose roughly how many times you have tried");
      }
      if (verdict.state === "within") {
        var u = checked("urgency");
        $("e_urgency").hidden = !!u;
        if (!u) { errors.push(["urg_yes", "Say whether the matter is urgent"]); $("e_urgency").innerHTML = '<span class="vh">Error: </span>Say whether the matter is urgent'; }
      }
    }
    need("f_desc", val("f_desc").length >= 30, "Describe your grievance in at least 30 characters");
    if (ONLINE) {
      if (cat && payNeeded()) need("f_pay", hasFiles("f_pay"), "Attach proof of payment, such as a screenshot of the bank transaction or your receipt");
      var inputs = all("#cform input[type=file]"), total = 0, count = 0;
      inputs.forEach(function (i) { Array.prototype.forEach.call(i.files || [], function (f) { total += f.size; count++; }); });
      var last = inputs.length ? inputs[inputs.length - 1].id : "";
      if (last) need(last, total <= 12 * 1024 * 1024 && count <= 5,
        count > 5 ? "Attach up to 5 documents in all" : "The documents together must be 12 MB or smaller. Leave out the largest: you can add it afterwards through this portal, giving your reference number as an earlier grievance");
    }
    var decl = $("declcard").hidden || ["d1", "d2", "d3"].every(function (id) { return $(id).checked; });
    $("e_decl").hidden = decl;
    if (!decl) { errors.push(["d1", "Tick all three declarations"]); $("e_decl").innerHTML = '<span class="vh">Error: </span>Tick all three declarations'; }

    var box = $("cf-errors");
    if (errors.length) {
      box.querySelector("ul").innerHTML = errors.map(function (e) { return '<li><a href="#' + e[0] + '">' + esc(e[1]) + "</a></li>"; }).join("");
      box.hidden = false; box.focus();
      return;
    }
    box.hidden = true;
    showResult(cat);
  });
  $("cf-errors").addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a"); if (!a) return;
    e.preventDefault(); var t = $(a.getAttribute("href").slice(1)); if (t) { t.focus(); t.scrollIntoView({ block: "center" }); }
  });

  /* ------------------------------------------- the email the applicant sends */
  var GRIEVANCES = "cons.auckland@mea.gov.in";
  /* online mode: assets/complaint-config.js sets {endpoint, live}; otherwise the form prepares an email */
  var CFG = window.CGI_COMPLAINT || {};
  var ONLINE = !!(CFG.endpoint && CFG.live);
  all("[data-mode]").forEach(function (n) { n.hidden = n.getAttribute("data-mode") !== (ONLINE ? "online" : "email"); });
  var EXTRA_PREFIX = /^(PCC purpose|Passport used|Passport held|Date the online application was acknowledged|Payment:|Booking:)/;
  /* what each upload box holds; the server accepts only these labels */
  var KIND = { f_shot: "Screenshot", f_pay: "Proof of payment", f_receipt: "Submission receipt", f_extra: "Other document" };
  function readFiles() {
    var list = [];
    all("#cform input[type=file]").forEach(function (i) { Array.prototype.forEach.call(i.files || [], function (f) { list.push([f, KIND[i.id] || "Other document"]); }); });
    return Promise.all(list.slice(0, 5).map(function (item) {
      var f = item[0];
      return new Promise(function (ok, fail) {
        var fr = new FileReader();
        fr.onload = function () { ok({ name: f.name, type: f.type, kind: item[1], data: String(fr.result).split(",")[1] || "" }); };
        fr.onerror = fail;
        fr.readAsDataURL(f);
      });
    }));
  }
  function uploadField(id, label, hint, multiple) {
    return '<div class="field" id="w_' + id + '"><label for="' + id + '">' + esc(label) + '</label>' +
      '<p class="hint" id="h_' + id + '">' + esc(hint) + ' PDF, JPG or PNG, up to 5 MB each.</p>' +
      '<p class="field-error" id="e_' + id + '" hidden></p>' +
      '<input type="file" id="' + id + '" name="' + id + '" accept=".pdf,.jpg,.jpeg,.png"' + (multiple ? " multiple" : "") + ' aria-describedby="h_' + id + '">' +
      '<p class="file-ok" id="ok_' + id + '" hidden></p></div>';
  }
  if (ONLINE) {
    var extraZone = $("extrazone");
    if (extraZone) extraZone.innerHTML = uploadField("f_extra", "Other supporting documents (optional)", "Up to 2 files.", true);
    form.addEventListener("change", function (e) { if (e.target && e.target.type === "file") checkFiles(e.target); });
  }
  function sendOnline(payload, fallback) {
    var box = $("sendingbox"); box.hidden = false; box.focus();
    readFiles().then(function (files) {
      payload.files = files;
      return fetch(CFG.endpoint, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload) });
    }).then(function (r) { return r.json(); }).then(function (res) {
      box.hidden = true;
      if (res && res.ok) {
        $("refno").textContent = res.ref;
        $("ackemail").textContent = payload.email;
        if (res.ack === false) {
          $("ackline").textContent = "We could not send you an acknowledgement email this time, but your grievance has been registered. Please write down your reference number.";
        }
        var ob = $("onlinebox"); ob.hidden = false; ob.focus();
        window.scrollTo({ top: ob.getBoundingClientRect().top + window.pageYOffset - 20, behavior: smooth() });
      } else {
        fallback("Your grievance was not submitted" + (res && res.error ? ": " + res.error : ".") + " Your answers are still on this page.");
      }
    }).catch(function () {
      box.hidden = true;
      fallback("Your grievance could not be submitted just now. Your answers are still on this page: please try again in a few minutes.");
    });
  }
  /* The portal is the only channel: when online submission fails, keep the answers on the page so the applicant can
     try again, instead of sending them elsewhere. */
  function failOnline(msg) {
    showAuto(null);
    form.hidden = false;
    var box = $("cf-errors");
    box.querySelector("ul").innerHTML = "<li>" + esc(msg) + "</li>";
    box.hidden = false; box.focus();
    window.scrollTo({ top: box.getBoundingClientRect().top + window.pageYOffset - 20, behavior: smooth() });
  }
  function showResult(cat) {
    var c = CATS[cat];
    var urgency = verdict.state === "within" ? checked("urgency") : "";
    form.hidden = true;
    if (verdict.state === "within" && urgency === "routine") {
      /* automatic response: still within the published time, so nothing is registered */
      $("waitdate").textContent = fmt(verdict.end);
      $("waittext").textContent = verdict.rule.text;
      var w = $("waitbox"); w.hidden = false; w.focus();
      window.scrollTo({ top: w.getBoundingClientRect().top + window.pageYOffset - 20, behavior: smooth() });
      return;
    }
    showAuto(autoAnswer(cat, urgency));
    var physEl = $("physical"), ackEl = $("ackbox");
    var physOn = !!physEl && !physEl.hidden, ackOn = !!ackEl && !ackEl.hidden;
    var subDate = physOn && val("f_subdate") ? dmy(parseDate(val("f_subdate"))) : "";
    var attach = all(".attach-note[data-attach]").map(function (n) { return n.getAttribute("data-attach"); });
    /* the email lists only what the applicant is told to attach, in the applicant's own voice */
    var mustAttach = all(".attach-note[data-required]").map(function (n) { return n.getAttribute("data-required"); });
    if (payNeeded() && mustAttach.indexOf("Proof of payment") < 0) mustAttach.push("Proof of payment");
    var subject = "Grievance: " + c.title + (val("f_ref") ? " - " + val("f_ref") : "") + " - " + val("f_name");
    var lines = [
      "Grievance about: " + c.title,
      val("f_sub") ? "Service: " + val("f_sub") : null,
      $("f_traffic") && $("f_traffic").checked ? "PCC purpose: traffic convictions, taxi licence or passenger endorsement" : null,
      val("f_visapp") ? "Passport used for the visa application: " + val("f_visapp") : null,
      val("f_miscpp") ? "Passport held by the applicant: " + val("f_miscpp") : null,
      val("f_ref") ? "Application or file number: " + val("f_ref") : null,
      subDate ? "Date the Consulate received the application: " + subDate : null,
      physOn && val("f_mode") ? "Mode of application: " + val("f_mode") + (val("f_tracking") ? " (courier tracking number " + val("f_tracking") + ")" : "") : null,
      ackOn && val("f_ackdate") ? "Date the online application was acknowledged: " + dmy(parseDate(val("f_ackdate"))) : null,
      val("f_status") ? "Current status shown online: " + val("f_status") : null,
      val("f_issue") ? "Issue: " + val("f_issue") : null,
      verdict.state !== "na" && verdict.state !== "pending" ? "Published processing time: " + verdict.text : null,
      verdict.state === "within" && urgency === "urgent" ? "Urgency: the matter is urgent (see the description)" : null,
      cat === "refund" ? "Payment: " + dmy(parseDate(val("f_paydate"))) + ", NZD " + val("f_amount") + ", " + val("f_paymode") + ", reference " + val("f_payref") + ". Asked by email before: " + checked("refprior") : null,
      cat === "no_appointment" ? "Booking: first tried " + dmy(parseDate(val("f_firsttry"))) + ", " + val("f_tries") + (val("f_urgdate") ? ", deadline " + dmy(parseDate(val("f_urgdate"))) : "") : null,
      "",
      "Name: " + val("f_name"),
      checked("isapplicant") === "No" ? "On behalf of: " + val("f_appname") + " (" + val("f_relation") + ")" : null,
      "Postal address: " + val("f_city"),
      "Phone: " + val("f_phone"),
      "Email: " + val("f_email"),
      checked("prior") === "Yes" ? "Earlier grievance or email: " + (val("f_priordate") ? dmy(parseDate(val("f_priordate"))) : "date not given") + (val("f_priorref") ? ", reference " + val("f_priorref") : "") : null,
      "",
      "Description:",
      val("f_desc"),
      mustAttach.length ? "" : null,
      mustAttach.length ? "Attached: " + mustAttach.join("; ") : null
    ].filter(function (x) { return x !== null; });
    var body = lines.join("\n");
    function finishEmail(warn) {
    var wb = $("sendwarn"); if (wb) { wb.hidden = !warn; wb.textContent = warn || ""; }
    $("mailbtn").href = "mailto:" + GRIEVANCES + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
    $("emailPayload").textContent = "To: " + GRIEVANCES + "\nSubject: " + subject + "\n\n" + body;
    var al = $("attachlist");
    /* online mode fell back to email: remind them of the files they had chosen, by name */
    var chosen = [];
    if (ONLINE) all("#cform input[type=file]").forEach(function (i) { Array.prototype.forEach.call(i.files || [], function (f) { chosen.push("The file you chose: " + f.name); }); });
    al.innerHTML = attach.concat(chosen).map(function (a) { return "<li>" + esc(a) + "</li>"; }).join("") + "<li>Any other supporting documents</li>";
    var s = $("successbox"); s.hidden = false; s.focus();
    window.scrollTo({ top: s.getBoundingClientRect().top + window.pageYOffset - 20, behavior: smooth() });
    }
    if (!ONLINE) { finishEmail(""); return; }
    sendOnline({
      category: c.title, service: val("f_sub"), issue: val("f_issue"), ref: val("f_ref"),
      subDate: subDate, mode: physOn ? val("f_mode") : "", tracking: physOn ? val("f_tracking") : "",
      timeline: verdict.state !== "na" && verdict.state !== "pending" ? verdict.text : "",
      /* the server repeats the timeline check itself from these, for the register and the acknowledgement */
      tlKey: verdict.key || "", tlStart: verdict.start ? iso(verdict.start) : "",
      urgent: verdict.state === "within" && urgency === "urgent", status: val("f_status"),
      name: val("f_name"), email: val("f_email"), phone: val("f_phone"), address: val("f_city"),
      onBehalf: checked("isapplicant") === "No" ? val("f_appname") + " (" + val("f_relation") + ")" : "",
      prior: checked("prior") === "Yes" ? (val("f_priordate") ? dmy(parseDate(val("f_priordate"))) : "date not given") + (val("f_priorref") ? ", reference " + val("f_priorref") : "") : "",
      description: val("f_desc"),
      extra: lines.filter(function (l) { return l && EXTRA_PREFIX.test(l); }).join("; "),
      summary: "Subject: " + subject + "\n\n" + body,
      website: val("f_website")
    }, failOnline);
  }
  $("copybtn").addEventListener("click", function () {
    var text = $("emailPayload").textContent, msg = $("copymsg");
    function done(ok) { msg.textContent = ok ? "Copied. Paste it into a new email to " + GRIEVANCES + "." : "Select the text below and copy it."; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
    } else { done(false); }
  });
  $("restart2").addEventListener("click", function () { window.location.reload(); });
  $("restart").addEventListener("click", function () { window.location.reload(); });
  if ($("restart3")) $("restart3").addEventListener("click", function () { window.location.reload(); });
})();
