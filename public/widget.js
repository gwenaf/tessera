// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

/*!
 * Tessera Widget — à intégrer dans l'application du client :
 *   <script src="https://tessera.ton-domaine.fr/widget.js"
 *           data-project-key="CLE_PUBLIQUE"
 *           data-button-label="Signaler un bug"
 *           data-primary-color="#4f46e5"
 *           defer></script>
 *
 * Masquage des champs sensibles dans la capture :
 *   - attribut HTML `data-tessera-mask` sur les éléments à noircir
 *   - ou clic sur une zone en mode "masquer" dans la modale
 */
(function () {
  "use strict";

  var script = document.currentScript;
  if (!script) return;

  var cfg = {
    key: script.getAttribute("data-project-key") || "",
    apiUrl: (script.getAttribute("data-api-url") || script.src.replace(/\/widget\.js(\?.*)?$/, "")).replace(/\/$/, ""),
    buttonLabel: script.getAttribute("data-button-label") || "Signaler un bug",
    color: script.getAttribute("data-primary-color") || "#4f46e5",
    position: script.getAttribute("data-position") || "bottom-right",
    maskSelector: script.getAttribute("data-mask-selector") || "[data-tessera-mask]",
    html2canvasCdn:
      script.getAttribute("data-html2canvas-cdn") ||
      "https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js",
  };

  if (!cfg.key) {
    console.error("[Tessera] data-project-key manquant sur le script widget.js");
    return;
  }

  /* ---------- Styles (Shadow DOM pour isoler le widget du site hôte) ---------- */
  var css = [
    ":host { all: initial; }",
    ".tw-btn { position: fixed; z-index: 2147483000; display: flex; align-items: center; gap: 8px;",
    "  padding: 10px 16px; border: none; border-radius: 999px; background: " + cfg.color + "; color: #fff;",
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
    ".tw-field input:focus, .tw-field select:focus, .tw-field textarea:focus { outline: 2px solid " + cfg.color + "33; border-color: " + cfg.color + "; }",
    ".tw-row { display: flex; gap: 8px; } .tw-row .tw-field { flex: 1; }",
    ".tw-shot { border: 1px dashed #cbd5e1; border-radius: 10px; padding: 10px; text-align: center; background: #f8fafc; }",
    ".tw-shot img { max-width: 100%; max-height: 180px; border-radius: 6px; margin-top: 8px; }",
    ".tw-shot .tw-shot-actions { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }",
    ".tw-btn2 { padding: 7px 12px; border-radius: 8px; border: 1px solid #cbd5e1; background: #fff; cursor: pointer; font: 600 12px ui-sans-serif, system-ui, sans-serif; color: #334155; }",
    ".tw-btn2:hover { background: #f1f5f9; }",
    ".tw-btn2.tw-active { background: #fee2e2; border-color: #ef4444; color: #b91c1c; }",
    ".tw-primary { padding: 9px 16px; border: none; border-radius: 8px; background: " + cfg.color + "; color: #fff; cursor: pointer; font: 600 14px ui-sans-serif, system-ui, sans-serif; }",
    ".tw-primary:disabled { opacity: .5; cursor: default; }",
    ".tw-cancel { padding: 9px 16px; border: 1px solid #cbd5e1; border-radius: 8px; background: #fff; cursor: pointer; font: 600 14px ui-sans-serif, system-ui, sans-serif; color: #475569; }",
    ".tw-footer { display: flex; gap: 8px; justify-content: flex-end; margin-top: 16px; }",
    ".tw-msg { margin-top: 10px; padding: 8px 12px; border-radius: 8px; font-size: 13px; }",
    ".tw-msg.ok { background: #dcfce7; color: #166534; }",
    ".tw-msg.err { background: #fee2e2; color: #991b1b; }",
    ".tw-hint { font-size: 11px; color: #94a3b8; margin-top: 6px; text-align: left; }",
  ].join("\n");

  /* ---------- Conteneur Shadow DOM ---------- */
  var host = document.createElement("div");
  host.id = "tessera-widget-root";
  var shadow = host.attachShadow({ mode: "open" });
  var styleEl = document.createElement("style");
  styleEl.textContent = css;
  shadow.appendChild(styleEl);
  document.documentElement.appendChild(host);

  var posClass = { "bottom-right": "tw-br", "bottom-left": "tw-bl", "top-right": "tw-tr", "top-left": "tw-tl" }[cfg.position] || "tw-br";

  var button = document.createElement("button");
  button.className = "tw-btn " + posClass;
  button.type = "button";
  button.innerHTML = "<span></span>";
  button.lastChild.textContent = cfg.buttonLabel;
  shadow.appendChild(button);

  /* ---------- Modale ---------- */
  var overlay = document.createElement("div");
  overlay.className = "tw-overlay";
  overlay.style.display = "none";
  overlay.innerHTML =
    '<div class="tw-modal" role="dialog" aria-modal="true">' +
    "  <h2>" + escapeHtml(cfg.buttonLabel) + "</h2>" +
    '  <p class="tw-sub">Décrivez le problème. Une capture de la page sera jointe.</p>' +
    '  <div class="tw-field"><label>Titre *</label><input name="title" required maxlength="200" placeholder="Résumé du problème" /></div>' +
    '  <div class="tw-field"><label>Type</label><select name="type">' +
    '    <option value="BUG">Bug</option><option value="FEATURE">Demande de feature</option>' +
    '    <option value="QUESTION">Question</option><option value="OTHER">Autre</option>' +
    "  </select></div>" +
    '  <div class="tw-field"><label>Description *</label><textarea name="description" required maxlength="10000" placeholder="Que s\'est-il passé ? Étapes pour reproduire…"></textarea></div>' +
    '  <div class="tw-row"><div class="tw-field"><label>Votre nom</label><input name="reporterName" maxlength="100" placeholder="Optionnel" /></div>' +
    '  <div class="tw-field"><label>Votre email</label><input name="reporterEmail" type="email" maxlength="200" placeholder="Optionnel" /></div></div>' +
    '  <div class="tw-shot"><div class="tw-shot-actions">' +
    '    <button type="button" class="tw-btn2" data-act="capture">Capturer la page</button>' +
    '    <button type="button" class="tw-btn2" data-act="mask">Masquer des zones</button>' +
    '    <button type="button" class="tw-btn2" data-act="clear-shot" style="display:none">Retirer la capture</button>' +
    "  </div><div class='tw-preview'></div>" +
    '  <p class="tw-hint">Les champs marqués <code>data-tessera-mask</code> sont automatiquement noircis. En mode "Masquer des zones", cliquez sur la page pour noircir une zone.</p>' +
    "  </div>" +
    '  <div class="tw-footer"><button type="button" class="tw-cancel" data-act="close">Annuler</button>' +
    '  <button type="button" class="tw-primary" data-act="submit">Envoyer le ticket</button></div>' +
    '  <div class="tw-msg" style="display:none"></div>' +
    "</div>";
  shadow.appendChild(overlay);

  var modal = overlay.firstElementChild;
  var msgEl = modal.querySelector(".tw-msg");
  var previewEl = modal.querySelector(".tw-preview");
  var clearBtn = modal.querySelector('[data-act="clear-shot"]');
  var maskBtn = modal.querySelector('[data-act="mask"]');
  var submitBtn = modal.querySelector('[data-act="submit"]');

  var screenshotBlob = null; // Blob PNG
  var screenshotName = "capture.png";
  var maskMode = false;
  var html2canvasLoading = null;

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

  /* ---------- Mode masquage (clic sur la page = noircir la zone) ---------- */
  var USER_MASK_ATTR = "data-tessera-masked";
  function setMaskMode(on) {
    maskMode = on;
    maskBtn.classList.toggle("tw-active", on);
    if (on) showMsg("Mode masquage actif : cliquez sur la page pour noircir une zone, recliquez pour annuler.", true);
    else hideMsg();
  }
  document.addEventListener(
    "click",
    function (e) {
      if (!maskMode || !overlay.contains(e.target) === false) return;
      if (overlay.style.display !== "flex") return;
      if (host.contains(e.target)) return; // clics dans le widget lui-même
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

  /* ---------- Capture d'écran via html2canvas (CDN, chargé à la demande) ---------- */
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
    el.__tesseraSaved = {
      background: el.style.background,
      backgroundImage: el.style.backgroundImage,
      color: el.style.color,
      boxShadow: el.style.boxShadow,
    };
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

  async function capture() {
    showMsg("Capture en cours…", true);
    try {
      var h2c = await loadHtml2canvas();
      var masked = collectMaskedElements();
      masked.forEach(blacken);
      try {
        var canvas = await h2c(document.body, {
          scale: 1,
          useCORS: true,
          allowTaint: true,
          logging: false,
          backgroundColor: "#ffffff",
          ignoreElements: function (el) {
            return el.hasAttribute && (el.hasAttribute(USER_MASK_ATTR) || !!el.closest(cfg.maskSelector)) && el.tagName === "SCRIPT";
          },
        });
      } finally {
        masked.forEach(restore);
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
      showMsg("Capture jointe.", true);
    } catch (err) {
      console.error("[Tessera] capture:", err);
      showMsg("Échec de la capture d'écran. Vous pouvez envoyer le ticket sans capture.", false);
    }
  }

  /* ---------- Envoi ---------- */
  async function submit() {
    hideMsg();
    var title = modal.querySelector('[name="title"]').value.trim();
    var description = modal.querySelector('[name="description"]').value.trim();
    if (!title || !description) {
      showMsg("Merci de renseigner un titre et une description.", false);
      return;
    }
    submitBtn.disabled = true;
    submitBtn.textContent = "Envoi…";
    try {
      var fd = new FormData();
      fd.append("title", title);
      fd.append("description", description);
      fd.append("type", modal.querySelector('[name="type"]').value);
      fd.append("url", window.location.href);
      fd.append("viewport", window.innerWidth + "x" + window.innerHeight);
      fd.append("reporterName", modal.querySelector('[name="reporterName"]').value.trim());
      fd.append("reporterEmail", modal.querySelector('[name="reporterEmail"]').value.trim());
      var logs = collectConsoleLogs();
      if (logs) fd.append("consoleLogs", logs);
      if (screenshotBlob) fd.append("screenshot", screenshotBlob, screenshotName);

      var res = await fetch(cfg.apiUrl + "/api/public/tickets", {
        method: "POST",
        headers: { "x-embed-key": cfg.key },
        body: fd,
      });
      var json = await res.json().catch(function () { return {}; });
      if (!res.ok) throw new Error(json.error || "Erreur " + res.status);
      showMsg("Ticket envoyé. Référence : #" + (json.shortId || json.id || ""), true);
      setTimeout(closeModal, 1600);
      modal.querySelector('[name="title"]').value = "";
      modal.querySelector('[name="description"]').value = "";
      screenshotBlob = null;
      previewEl.innerHTML = "";
      clearBtn.style.display = "none";
    } catch (err) {
      showMsg("Échec de l'envoi : " + err.message, false);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Envoyer le ticket";
    }
  }

  /* ---------- Capture des logs console (dernières entrées) ---------- */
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

  /* ---------- Délégation des clics ---------- */
  modal.addEventListener("click", function (e) {
    var act = e.target && e.target.getAttribute && e.target.getAttribute("data-act");
    if (!act) return;
    if (act === "close") closeModal();
    else if (act === "capture") capture();
    else if (act === "mask") setMaskMode(!maskMode);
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

  // API publique minimale : window.TesseraWidget.open()
  window.TesseraWidget = { open: openModal, close: closeModal };
})();
