// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

/*!
 * Tessera Widget — à intégrer dans l'application du client.
 *
 * Configuration (par ordre de priorité croissante) :
 *   1. window.TESSERA_CONFIG = { ... }  (défini AVANT le chargement du script)
 *   2. attributs data-* sur la balise <script>
 *   3. window.TesseraWidget.init({ ... })  (appelé après chargement)
 *
 * Exemple :
 *   window.TESSERA_CONFIG = {
 *     apiUrl: "https://tessera.mon-domaine.fr",  // serveur Tessera (obligatoire si data-api-url absent)
 *     projectKey: "...",                          // clé publique du projet
 *     buttonLabel: "Signaler un bug",
 *     primaryColor: "#4f46e5",
 *     position: "bottom-right",                   // bottom-right | bottom-left | top-right | top-left
 *     maskSelector: "[data-tessera-mask]",
 *     actions: { capture: true, mask: true, typeSelector: true, reporterFields: false, title: false },
 *     allowedTypes: ["BUG", "FEATURE", "QUESTION", "OTHER"],
 *     labels: { submit: "Envoyer", cancel: "Annuler", types: { BUG: "Bug", ... } }
 *   };
 *   <script src="https://tessera.mon-domaine.fr/widget.js" data-project-key="..." defer></script>
 *
 * Masquage des champs sensibles dans la capture :
 *   - attribut HTML `data-tessera-mask` sur les éléments à noircir
 *   - ou clic sur une zone en mode "Masquer des zones"
 */
(function () {
  "use strict";

  var script = document.currentScript;
  if (!script) return;

  var TYPE_LABELS = { BUG: "Bug", FEATURE: "Demande de feature", QUESTION: "Question", OTHER: "Autre" };

  var DEFAULTS = {
    apiUrl: null, // déduit de l'URL du script si absent
    projectKey: "",
    buttonLabel: "Signaler un bug",
    primaryColor: "#4f46e5",
    position: "bottom-right",
    maskSelector: "[data-tessera-mask]",
    html2canvasCdn: "https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js",
    actions: { capture: true, mask: true, typeSelector: true, reporterFields: false, title: false },
    allowedTypes: ["BUG", "FEATURE", "QUESTION", "OTHER"],
    labels: {},
  };

  var LABELS = {
    modalTitle: null, // défaut = buttonLabel
    modalSub: "Décrivez le problème. Une capture de la page sera jointe.",
    titleLabel: "Titre *",
    titlePlaceholder: "Résumé du problème",
    typeLabel: "Type",
    descLabel: "Description *",
    descPlaceholder: "Que s'est-il passé ? Étapes pour reproduire…",
    nameLabel: "Votre nom",
    namePlaceholder: "Optionnel",
    emailLabel: "Votre email",
    emailPlaceholder: "Optionnel",
    captureBtn: "Capturer la page",
    maskBtn: "Masquer des zones",
    removeShot: "Retirer la capture",
    hint: 'Les champs marqués <code>data-tessera-mask</code> sont automatiquement noircis. En mode "Masquer des zones", cliquez sur la page pour noircir une zone.',
    cancel: "Annuler",
    submit: "Envoyer le ticket",
    sending: "Envoi…",
    sentOk: "Ticket envoyé. Référence : #",
    errPrefix: "Échec : ",
    errNetwork:
      "serveur injoignable. Vérifiez que cette origine est autorisée pour le projet dans Tessera.",
    needFields: "Merci de renseigner un titre et une description.",
    captureRunning: "Capture en cours…",
    captureDone: "Capture jointe.",
    captureFail: "Échec de la capture d'écran. Vous pouvez envoyer le ticket sans capture.",
    maskModeOn: "Mode masquage actif : cliquez sur la page pour noircir une zone, recliquez pour annuler.",
    types: TYPE_LABELS,
  };

  function isPlainObject(v) {
    return v && typeof v === "object" && !Array.isArray(v);
  }
  function deepMerge(base, extra) {
    var out = {};
    for (var k in base) out[k] = base[k];
    for (var k2 in extra) {
      if (isPlainObject(out[k2]) && isPlainObject(extra[k2])) out[k2] = deepMerge(out[k2], extra[k2]);
      else out[k2] = extra[k2];
    }
    return out;
  }

  var attr = function (name) {
    return script.getAttribute(name);
  };

  var cfg = deepMerge(DEFAULTS, (window.TESSERA_CONFIG && typeof window.TESSERA_CONFIG === "object") ? window.TESSERA_CONFIG : {});

  // Les attributs data-* sur la balise <script> priment sur TESSERA_CONFIG
  if (attr("data-project-key")) cfg.projectKey = attr("data-project-key");
  if (attr("data-api-url")) cfg.apiUrl = attr("data-api-url");
  if (attr("data-button-label")) cfg.buttonLabel = attr("data-button-label");
  if (attr("data-primary-color")) cfg.primaryColor = attr("data-primary-color");
  if (attr("data-position")) cfg.position = attr("data-position");
  if (attr("data-mask-selector")) cfg.maskSelector = attr("data-mask-selector");
  if (attr("data-html2canvas-cdn")) cfg.html2canvasCdn = attr("data-html2canvas-cdn");
  if (attr("data-allowed-types")) {
    cfg.allowedTypes = attr("data-allowed-types").split(",").map(function (s) { return s.trim().toUpperCase(); }).filter(Boolean);
  }
  if (attr("data-actions")) {
    var enabled = attr("data-actions").split(",").map(function (s) { return s.trim(); }).filter(Boolean);
    cfg.actions = {
      capture: enabled.indexOf("capture") !== -1,
      mask: enabled.indexOf("mask") !== -1,
      typeSelector: enabled.indexOf("typeSelector") !== -1,
      reporterFields: enabled.indexOf("reporterFields") !== -1,
      title: enabled.indexOf("title") !== -1,
    };
  }
  if (!cfg.apiUrl) cfg.apiUrl = script.src.replace(/\/widget\.js(\?.*)?$/, "").replace(/\/$/, "");
  cfg.labels = deepMerge(LABELS, cfg.labels || {});

  if (!cfg.projectKey) {
    console.error("[Tessera] projectKey manquant (data-project-key ou TESSERA_CONFIG.projectKey)");
    return;
  }

  /* ---------- Styles (Shadow DOM) ---------- */
  function buildCss() {
    return [
      ":host { all: initial; }",
      ".tw-btn { position: fixed; z-index: 2147483000; display: flex; align-items: center; gap: 8px;",
      "  padding: 10px 16px; border: none; border-radius: 999px; background: " + cfg.primaryColor + "; color: #fff;",
      "  font: 600 14px/1.2 ui-sans-serif, system-ui, sans-serif; cursor: pointer;",
      "  box-shadow: 0 4px 14px rgba(0,0,0,.25); transition: transform .12s ease; }",
      ".tw-btn:hover { transform: translateY(-1px); }",
      ".tw-br { right: 20px; bottom: 20px; } .tw-bl { left: 20px; bottom: 20px; }",
      ".tw-tr { right: 20px; top: 20px; } .tw-tl { left: 20px; top: 20px; }",
      ".tw-overlay { position: fixed; inset: 0; z-index: 2147483001; background: rgba(15,23,42,.55);",
      "  display: flex; align-items: center; justify-content: center; font: 14px/1.5 ui-sans-serif, system-ui, sans-serif; }",
      ".tw-modal { width: min(480px, calc(100vw - 32px)); max-height: calc(100vh - 64px); overflow-y: auto;",
      "  background: #fff; border-radius: 16px; box-shadow: 0 20px 60px rgba(0,0,0,.35); padding: 20px; color: #0f172a; }",
      ".tw-modal h2 { margin: 0 0 4px; font-size: 18px; font-weight: 700; }",
      ".tw-modal .tw-sub { margin: 0 0 16px; font-size: 12px; color: #64748b; }",
      ".tw-field { margin-bottom: 12px; }",
      ".tw-field label { display: block; margin-bottom: 4px; font-size: 12px; font-weight: 600; color: #475569; }",
      ".tw-field input, .tw-field select, .tw-field textarea { width: 100%; box-sizing: border-box;",
      "  padding: 8px 10px; border: 1px solid #cbd5e1; border-radius: 8px; font: inherit; color: inherit; background: #fff; }",
      ".tw-field textarea { resize: vertical; min-height: 90px; }",
      ".tw-field input:focus, .tw-field select:focus, .tw-field textarea:focus { outline: 2px solid " + cfg.primaryColor + "33; border-color: " + cfg.primaryColor + "; }",
      ".tw-row { display: flex; gap: 8px; } .tw-row .tw-field { flex: 1; }",
      ".tw-shot { border: 1px dashed #cbd5e1; border-radius: 10px; padding: 10px; text-align: center; background: #f8fafc; }",
      ".tw-shot img { max-width: 100%; max-height: 180px; border-radius: 6px; margin-top: 8px; }",
      ".tw-shot .tw-shot-actions { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }",
      ".tw-btn2 { padding: 7px 12px; border-radius: 8px; border: 1px solid #cbd5e1; background: #fff; cursor: pointer; font: 600 12px ui-sans-serif, system-ui, sans-serif; color: #334155; }",
      ".tw-btn2:hover { background: #f1f5f9; }",
      ".tw-btn2.tw-active { background: #fee2e2; border-color: #ef4444; color: #b91c1c; }",
      ".tw-primary { padding: 9px 16px; border: none; border-radius: 8px; background: " + cfg.primaryColor + "; color: #fff; cursor: pointer; font: 600 14px ui-sans-serif, system-ui, sans-serif; }",
      ".tw-primary:disabled { opacity: .5; cursor: default; }",
      ".tw-cancel { padding: 9px 16px; border: 1px solid #cbd5e1; border-radius: 8px; background: #fff; cursor: pointer; font: 600 14px ui-sans-serif, system-ui, sans-serif; color: #475569; }",
      ".tw-footer { display: flex; gap: 8px; justify-content: flex-end; margin-top: 16px; }",
      ".tw-msg { margin-top: 10px; padding: 8px 12px; border-radius: 8px; font-size: 13px; }",
      ".tw-msg.ok { background: #dcfce7; color: #166534; }",
      ".tw-msg.err { background: #fee2e2; color: #991b1b; }",
      ".tw-hint { font-size: 11px; color: #94a3b8; margin-top: 6px; text-align: left; }",
    ].join("\n");
  }

  /* ---------- Conteneur Shadow DOM ---------- */
  var host = document.createElement("div");
  host.id = "tessera-widget-root";
  var shadow = host.attachShadow({ mode: "open" });
  var styleEl = document.createElement("style");
  styleEl.textContent = buildCss();
  shadow.appendChild(styleEl);
  document.documentElement.appendChild(host);

  var posClass = { "bottom-right": "tw-br", "bottom-left": "tw-bl", "top-right": "tw-tr", "top-left": "tw-tl" }[cfg.position] || "tw-br";

  var button = document.createElement("button");
  button.className = "tw-btn " + posClass;
  button.type = "button";
  button.textContent = cfg.buttonLabel;
  shadow.appendChild(button);

  /* ---------- Modale ---------- */
  function typeOptions() {
    return cfg.allowedTypes
      .filter(function (t) { return TYPE_LABELS[t]; })
      .map(function (t) {
        return '<option value="' + t + '">' + escapeHtml(cfg.labels.types[t] || TYPE_LABELS[t]) + "</option>";
      })
      .join("");
  }

  var overlay = document.createElement("div");
  overlay.className = "tw-overlay";
  overlay.style.display = "none";
  overlay.innerHTML =
    '<div class="tw-modal" role="dialog" aria-modal="true">' +
    '  <h2 class="tw-title"></h2>' +
    '  <p class="tw-sub"></p>' +
    '  <div class="tw-field tw-f-title"><label class="tw-l-title"></label><input name="title" required maxlength="200" /></div>' +
    '  <div class="tw-field tw-f-type"><label class="tw-l-type"></label><select name="type">' + typeOptions() + "</select></div>" +
    '  <div class="tw-field"><label class="tw-l-desc"></label><textarea name="description" required maxlength="10000"></textarea></div>' +
    '  <div class="tw-row tw-f-reporter"><div class="tw-field"><label class="tw-l-name"></label><input name="reporterName" maxlength="100" /></div>' +
    '  <div class="tw-field"><label class="tw-l-email"></label><input name="reporterEmail" type="email" maxlength="200" /></div></div>' +
    '  <div class="tw-shot tw-f-shot"><div class="tw-shot-actions">' +
    '    <button type="button" class="tw-btn2 tw-b-capture" data-act="capture"></button>' +
    '    <button type="button" class="tw-btn2 tw-b-mask" data-act="mask"></button>' +
    '    <button type="button" class="tw-btn2 tw-b-clear" data-act="clear-shot" style="display:none"></button>' +
    "  </div><div class='tw-preview'></div>" +
    '  <p class="tw-hint tw-hint-text"></p>' +
    "  </div>" +
    '  <div class="tw-footer"><button type="button" class="tw-cancel" data-act="close"></button>' +
    '  <button type="button" class="tw-primary" data-act="submit"></button></div>' +
    '  <div class="tw-msg" style="display:none"></div>' +
    "</div>";
  shadow.appendChild(overlay);

  var modal = overlay.firstElementChild;
  var msgEl = modal.querySelector(".tw-msg");
  var previewEl = modal.querySelector(".tw-preview");
  var clearBtn = modal.querySelector(".tw-b-clear");
  var maskBtn = modal.querySelector(".tw-b-mask");
  var captureBtn = modal.querySelector(".tw-b-capture");
  var submitBtn = modal.querySelector('[data-act="submit"]');

  var screenshotBlob = null;
  var screenshotName = "capture.png";
  var maskMode = false;
  var html2canvasLoading = null;

  function applyLabels() {
    var L = cfg.labels;
    modal.querySelector(".tw-title").textContent = L.modalTitle || cfg.buttonLabel;
    modal.querySelector(".tw-sub").textContent = L.modalSub;
    modal.querySelector(".tw-l-title").textContent = L.titleLabel;
    modal.querySelector('[name="title"]').placeholder = L.titlePlaceholder;
    modal.querySelector(".tw-l-type").textContent = L.typeLabel;
    modal.querySelector(".tw-l-desc").textContent = L.descLabel;
    modal.querySelector('[name="description"]').placeholder = L.descPlaceholder;
    modal.querySelector(".tw-l-name").textContent = L.nameLabel;
    modal.querySelector('[name="reporterName"]').placeholder = L.namePlaceholder;
    modal.querySelector(".tw-l-email").textContent = L.emailLabel;
    modal.querySelector('[name="reporterEmail"]').placeholder = L.emailPlaceholder;
    captureBtn.textContent = L.captureBtn;
    maskBtn.textContent = L.maskBtn;
    clearBtn.textContent = L.removeShot;
    modal.querySelector(".tw-hint-text").innerHTML = L.hint;
    modal.querySelector(".tw-cancel").textContent = L.cancel;
    submitBtn.textContent = L.submit;
    button.textContent = cfg.buttonLabel;
  }

  function applyActions() {
    captureBtn.style.display = cfg.actions.capture ? "" : "none";
    maskBtn.style.display = cfg.actions.mask ? "" : "none";
    modal.querySelector(".tw-f-type").style.display = cfg.actions.typeSelector ? "" : "none";
    modal.querySelector(".tw-f-reporter").style.display = cfg.actions.reporterFields ? "" : "none";
    modal.querySelector(".tw-f-title").style.display = cfg.actions.title ? "" : "none";
    modal.querySelector(".tw-f-shot").style.display = cfg.actions.capture || cfg.actions.mask ? "" : "none";
    // Met à jour les options de type si allowedTypes a changé
    var sel = modal.querySelector('[name="type"]');
    sel.innerHTML = typeOptions();
  }

  function applyConfig() {
    styleEl.textContent = buildCss();
    button.textContent = cfg.buttonLabel;
    applyLabels();
    applyActions();
  }
  applyConfig();

  function showMsg(text, ok) {
    msgEl.textContent = text;
    msgEl.className = "tw-msg " + (ok ? "ok" : "err");
    msgEl.style.display = "block";
  }
  function hideMsg() {
    msgEl.style.display = "none";
  }

  function openModal() {
    overlay.style.display = "flex";
    hideMsg();
  }
  function closeModal() {
    overlay.style.display = "none";
    setMaskMode(false);
  }

  button.addEventListener("click", openModal);
  overlay.addEventListener("click", function (e) {
    if (e.target === overlay) closeModal();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && overlay.style.display === "flex") closeModal();
  });

  /* ---------- Mode masquage ---------- */
  var USER_MASK_ATTR = "data-tessera-masked";
  function setMaskMode(on) {
    maskMode = on;
    maskBtn.classList.toggle("tw-active", on);
    if (on) showMsg(cfg.labels.maskModeOn, true);
    else hideMsg();
  }
  document.addEventListener(
    "click",
    function (e) {
      if (!maskMode) return;
      if (overlay.style.display !== "flex") return;
      if (host.contains(e.target)) return;
      var el = e.target;
      if (!el || el.nodeType !== 1) return;
      e.preventDefault();
      e.stopPropagation();
      if (el.hasAttribute(USER_MASK_ATTR)) {
        el.removeAttribute(USER_MASK_ATTR);
        el.style.background = el.style.getPropertyValue("__tesseraBg") || "";
      } else {
        el.setAttribute(USER_MASK_ATTR, "");
        el.style.setProperty("__tesseraBg", el.style.background || "");
        el.style.background = "#000";
      }
    },
    true
  );

  /* ---------- Capture d'écran ---------- */
  function loadHtml2canvas() {
    if (window.html2canvas) return Promise.resolve(window.html2canvas);
    if (html2canvasLoading) return html2canvasLoading;
    html2canvasLoading = new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = cfg.html2canvasCdn;
      s.onload = function () { resolve(window.html2canvas); };
      s.onerror = function () { reject(new Error("Impossible de charger html2canvas")); };
      document.head.appendChild(s);
    });
    return html2canvasLoading;
  }

  function collectMaskedElements() {
    var els = [];
    try {
      var list = document.querySelectorAll(cfg.maskSelector + ", [" + USER_MASK_ATTR + "]");
      for (var i = 0; i < list.length; i++) els.push(list[i]);
    } catch (_) {}
    return els;
  }

  function blacken(el) {
    el.__tesseraSaved = { background: el.style.background, backgroundImage: el.style.backgroundImage, color: el.style.color, boxShadow: el.style.boxShadow };
    el.style.background = "#000";
    el.style.backgroundImage = "none";
    el.style.color = "transparent";
    el.style.boxShadow = "none";
  }
  function restore(el) {
    var s = el.__tesseraSaved;
    if (!s) return;
    el.style.background = s.background;
    el.style.backgroundImage = s.backgroundImage;
    el.style.color = s.color;
    el.style.boxShadow = s.boxShadow;
    el.__tesseraSaved = null;
  }

  // Pendant la capture : masque aussi les ENFANTS des éléments tagués
  // (html2canvas respecte visibility:hidden). La règle est retirée après capture.
  var MASK_STYLE_ID = "tessera-mask-capture-style";
  function injectMaskStyle() {
    if (document.getElementById(MASK_STYLE_ID)) return;
    var st = document.createElement("style");
    st.id = MASK_STYLE_ID;
    st.textContent =
      cfg.maskSelector + " *, [" + USER_MASK_ATTR + "] * { visibility: hidden !important; }";
    document.head.appendChild(st);
  }
  function removeMaskStyle() {
    var st = document.getElementById(MASK_STYLE_ID);
    if (st) st.remove();
  }

  async function capture() {
    showMsg(cfg.labels.captureRunning, true);
    try {
      var h2c = await loadHtml2canvas();
      var masked = collectMaskedElements();
      masked.forEach(blacken);
      injectMaskStyle(); // masque les enfants des blocs tagués pendant la capture
      var canvas;
      try {
        canvas = await h2c(document.body, {
          scale: 1,
          useCORS: true,
          allowTaint: true,
          logging: false,
          backgroundColor: "#ffffff",
        });
      } finally {
        masked.forEach(restore);
        removeMaskStyle();
      }
      screenshotBlob = await new Promise(function (resolve) {
        canvas.toBlob(function (b) { resolve(b); }, "image/png");
      });
      if (!screenshotBlob) throw new Error("Capture vide");
      screenshotName = "capture-" + new Date().toISOString().replace(/[:.]/g, "-") + ".png";
      previewEl.innerHTML = "";
      var img = document.createElement("img");
      img.src = URL.createObjectURL(screenshotBlob);
      img.alt = "Aperçu de la capture";
      previewEl.appendChild(img);
      clearBtn.style.display = "";
      showMsg(cfg.labels.captureDone, true);
    } catch (err) {
      console.error("[Tessera] capture:", err);
      showMsg(cfg.labels.captureFail, false);
    }
  }

  /* ---------- Envoi ---------- */
  async function submit() {
    hideMsg();
    var description = modal.querySelector('[name="description"]').value.trim();
    var title = modal.querySelector('[name="title"]').value.trim();
    if (cfg.actions.title && !title) {
      showMsg(cfg.labels.needFields, false);
      return;
    }
    if (!description) {
      showMsg(cfg.labels.needFields, false);
      return;
    }
    // Titre auto-généré si le champ est masqué : "host/path · date"
    if (!cfg.actions.title) {
      title = window.location.host + window.location.pathname + " · " + new Date().toLocaleString("fr-FR");
    }
    submitBtn.disabled = true;
    submitBtn.textContent = cfg.labels.sending;
    try {
      var fd = new FormData();
      fd.append("title", title);
      fd.append("description", description);
      fd.append("type", modal.querySelector('[name="type"]').value || "BUG");
      fd.append("url", window.location.href);
      fd.append("viewport", window.innerWidth + "x" + window.innerHeight);
      if (cfg.actions.reporterFields) {
        fd.append("reporterName", modal.querySelector('[name="reporterName"]').value.trim());
        fd.append("reporterEmail", modal.querySelector('[name="reporterEmail"]').value.trim());
      }
      var logs = collectConsoleLogs();
      if (logs) fd.append("consoleLogs", logs);
      if (screenshotBlob && cfg.actions.capture) fd.append("screenshot", screenshotBlob, screenshotName);

      var res = await fetch(cfg.apiUrl + "/api/public/tickets", {
        method: "POST",
        headers: { "x-embed-key": cfg.projectKey },
        body: fd,
      });
      var json = await res.json().catch(function () { return {}; });
      if (!res.ok) throw new Error(json.error || "Erreur " + res.status);
      showMsg(cfg.labels.sentOk + (json.shortId || json.id || ""), true);
      setTimeout(closeModal, 1600);
      if (cfg.actions.title) modal.querySelector('[name="title"]').value = "";
      modal.querySelector('[name="description"]').value = "";
      screenshotBlob = null;
      previewEl.innerHTML = "";
      clearBtn.style.display = "none";
    } catch (err) {
      var detail = err && err.name === "TypeError" ? cfg.labels.errNetwork : (err && err.message) || cfg.labels.errNetwork;
      showMsg(cfg.labels.errPrefix + detail, false);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = cfg.labels.submit;
    }
  }

  /* ---------- Logs console ---------- */
  var consoleBuffer = [];
  var origLog = console.log, origWarn = console.warn, origError = console.error;
  function pushLog(level, args) {
    try {
      var line = "[" + level + "] " + Array.prototype.map.call(args, function (a) {
        return typeof a === "string" ? a : JSON.stringify(a);
      }).join(" ");
      consoleBuffer.push(line.slice(0, 500));
      if (consoleBuffer.length > 100) consoleBuffer.shift();
    } catch (_) {}
  }
  console.log = function () { pushLog("log", arguments); origLog.apply(console, arguments); };
  console.warn = function () { pushLog("warn", arguments); origWarn.apply(console, arguments); };
  console.error = function () { pushLog("error", arguments); origError.apply(console, arguments); };
  function collectConsoleLogs() {
    return consoleBuffer.length ? consoleBuffer.join("\n").slice(0, 20000) : "";
  }

  /* ---------- Clics ---------- */
  modal.addEventListener("click", function (e) {
    var act = e.target && e.target.getAttribute && e.target.getAttribute("data-act");
    if (!act) return;
    if (act === "close") closeModal();
    else if (act === "capture" && cfg.actions.capture) capture();
    else if (act === "mask" && cfg.actions.mask) setMaskMode(!maskMode);
    else if (act === "clear-shot") {
      screenshotBlob = null;
      previewEl.innerHTML = "";
      clearBtn.style.display = "none";
      hideMsg();
    } else if (act === "submit") submit();
  });

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // API publique : init(partialConfig), open(), close()
  window.TesseraWidget = {
    init: function (extra) {
      cfg = deepMerge(cfg, extra || {});
      cfg.labels = deepMerge(LABELS, cfg.labels || {});
      applyConfig();
    },
    open: openModal,
    close: closeModal,
  };
})();
