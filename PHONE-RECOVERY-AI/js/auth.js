/* ==========================================================================
   PHONE RECOVERY AI — auth.js
   Núcleo compartido: sesión de demostración, almacenamiento local, iconos,
   notificaciones, transiciones entre páginas y datos precargados.

   MODO DEMOSTRACIÓN: no existe servidor. Todo se valida y se guarda en el
   navegador (localStorage). Las credenciales son ficticias y no se envían
   a ningún sitio.
   ========================================================================== */
(function () {
  "use strict";

  /* ---------- Configuración de la demostración ---------- */
  var DEMO_USER = {
    email: "demo@phonerecovery.ai",
    password: "DEMO-2026",
    name: "Operador Demo",
    role: "Analista de recuperación · Nivel 2"
  };

  /* Punto fijo de demostración en Huánuco, Perú (NO es la ubicación de ningún teléfono). */
  var DEMO_LOCATION = {
    name: "Centro de Huánuco — Punto de demostración",
    zone: "Cercado de Huánuco, Huánuco, Perú",
    lat: -9.9298,
    lng: -76.2397
  };

  var KEYS = {
    session: "pra.session",
    devices: "pra.devices",
    history: "pra.history",
    activity: "pra.activity",
    seeded: "pra.seeded",
    flash: "pra.flash"
  };

  var SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 horas
  var MAX_HISTORY = 50;
  var MAX_ACTIVITY = 60;

  /* ---------- Almacenamiento seguro ---------- */
  var memory = {};
  var store = {
    get: function (key, fallback) {
      try {
        var raw = window.localStorage.getItem(key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (e) {
        return Object.prototype.hasOwnProperty.call(memory, key) ? memory[key] : fallback;
      }
    },
    set: function (key, value) {
      memory[key] = value;
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch (e) {
        return false;
      }
    },
    remove: function (key) {
      delete memory[key];
      try { window.localStorage.removeItem(key); } catch (e) { /* sin acceso */ }
    }
  };

  /* ---------- Utilidades ---------- */
  function uid(prefix) {
    var rnd = Math.random().toString(36).slice(2, 8).toUpperCase();
    return (prefix || "ID") + "-" + Date.now().toString(36).toUpperCase().slice(-5) + rnd;
  }

  function escapeHTML(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function pad(n) { return n < 10 ? "0" + n : String(n); }

  function formatDate(ts) {
    var d = new Date(ts);
    return pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + "/" + d.getFullYear() + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }

  function formatTime(ts) {
    var d = new Date(ts);
    return pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
  }

  function timeAgo(ts) {
    var diff = Math.max(0, Date.now() - ts);
    var m = Math.floor(diff / 60000);
    if (m < 1) return "hace unos segundos";
    if (m < 60) return "hace " + m + " min";
    var h = Math.floor(m / 60);
    if (h < 24) return "hace " + h + " h";
    var d = Math.floor(h / 24);
    return "hace " + d + (d === 1 ? " día" : " días");
  }

  function maskIMEI(imei) {
    var s = String(imei || "");
    if (s.length < 8) return s;
    return s.slice(0, 4) + "••••••" + s.slice(-4);
  }

  function initials(name) {
    return String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(function (p) { return p[0]; }).join("").toUpperCase();
  }

  function randInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }

  function qs(name) {
    try { return new URLSearchParams(window.location.search).get(name); } catch (e) { return null; }
  }

  /* ---------- Iconos (SVG en línea, compatibles con file://) ---------- */
  var ICONS = {
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    "shield-check": '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/>',
    phone: '<rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/>',
    pin: '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
    radar: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12l6-6"/><circle cx="12" cy="12" r="1"/>',
    clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    history: '<path d="M3 3v5h5"/><path d="M3.05 13A9 9 0 1 0 6 5.3L3 8"/><path d="M12 7v5l4 2"/>',
    activity: '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    info: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
    x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
    "eye-off": '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>',
    battery: '<rect x="1" y="6" width="18" height="12" rx="2"/><line x1="23" y1="13" x2="23" y2="11"/><line x1="5" y1="10" x2="5" y2="14"/><line x1="9" y1="10" x2="9" y2="14"/>',
    signal: '<line x1="3" y1="21" x2="3" y2="17"/><line x1="9" y1="21" x2="9" y2="13"/><line x1="15" y1="21" x2="15" y2="9"/><line x1="21" y1="21" x2="21" y2="4"/>',
    cpu: '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><line x1="9" y1="1" x2="9" y2="4"/><line x1="15" y1="1" x2="15" y2="4"/><line x1="9" y1="20" x2="9" y2="23"/><line x1="15" y1="20" x2="15" y2="23"/><line x1="20" y1="9" x2="23" y2="9"/><line x1="20" y1="14" x2="23" y2="14"/><line x1="1" y1="9" x2="4" y2="9"/><line x1="1" y1="14" x2="4" y2="14"/>',
    server: '<rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><line x1="6" y1="6" x2="6.01" y2="6"/><line x1="6" y1="18" x2="6.01" y2="18"/>',
    database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>',
    satellite: '<circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48-.01a6 6 0 0 1 0-8.49m11.31-2.82a10 10 0 0 1 0 14.14m-14.14 0a10 10 0 0 1 0-14.14"/>',
    wifi: '<path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/>',
    zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    mail: '<path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/>',
    key: '<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    refresh: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
    map: '<polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/>',
    "arrow-left": '<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>',
    grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
    crosshair: '<circle cx="12" cy="12" r="10"/><line x1="22" y1="12" x2="18" y2="12"/><line x1="6" y1="12" x2="2" y2="12"/><line x1="12" y1="6" x2="12" y2="2"/><line x1="12" y1="22" x2="12" y2="18"/>',
    maximize: '<path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    fingerprint: '<path d="M12 11v3"/><path d="M8.5 7.5a6 6 0 0 1 9.5 4.9V14"/><path d="M6.3 10a6 6 0 0 0-.3 2c0 1.5.3 3 .9 4.3"/><path d="M4 7.5A9.9 9.9 0 0 1 21.8 12v1"/><path d="M9.5 12a2.5 2.5 0 0 1 5 0v2a8 8 0 0 1-1.4 4.6"/><path d="M12 14a10 10 0 0 1-2.2 6.3"/>',
    pause: '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>',
    play: '<polygon points="5 3 19 12 5 21 5 3"/>',
    target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    globe: '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
    terminal: '<polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/>',
    shuffle: '<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/>',
    menu: '<line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/>',
    tag: '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>',
    hash: '<line x1="4" y1="9" x2="20" y2="9"/><line x1="4" y1="15" x2="20" y2="15"/><line x1="10" y1="3" x2="8" y2="21"/><line x1="16" y1="3" x2="14" y2="21"/>',
    eraser: '<path d="M20 20H7L3 16a1.5 1.5 0 0 1 0-2.1L13.9 3a1.5 1.5 0 0 1 2.1 0L21 8a1.5 1.5 0 0 1 0 2.1L11 20"/><line x1="6" y1="11" x2="13" y2="18"/>'
  };

  function iconSVG(name) {
    var body = ICONS[name] || ICONS.info;
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + body + "</svg>";
  }

  function renderIcons(root) {
    (root || document).querySelectorAll("[data-icon]").forEach(function (el) {
      var name = el.getAttribute("data-icon");
      if (el.getAttribute("data-icon-rendered") === name) return;
      el.innerHTML = iconSVG(name);
      el.setAttribute("data-icon-rendered", name);
    });
  }

  function setIcon(el, name) {
    if (!el) return;
    el.setAttribute("data-icon", name);
    el.removeAttribute("data-icon-rendered");
    renderIcons(el.parentNode || document);
  }

  /* ---------- Notificaciones visuales ---------- */
  function getToastStack() {
    var stack = document.getElementById("toastStack");
    if (!stack) {
      stack = document.createElement("div");
      stack.id = "toastStack";
      stack.className = "toast-stack";
      document.body.appendChild(stack);
    }
    stack.setAttribute("aria-live", "polite");
    return stack;
  }

  var TOAST_ICONS = { info: "info", success: "check", warn: "alert", error: "alert" };
  var TOAST_TITLES = { info: "Información", success: "Operación completada", warn: "Atención", error: "Error de validación" };

  function toast(message, type, title, duration) {
    type = TOAST_ICONS[type] ? type : "info";
    duration = duration || 4200;
    var stack = getToastStack();
    var el = document.createElement("div");
    el.className = "toast toast-" + type;
    el.setAttribute("role", type === "error" ? "alert" : "status");
    el.innerHTML =
      '<span data-icon="' + TOAST_ICONS[type] + '"></span>' +
      '<div><div class="toast-title">' + escapeHTML(title || TOAST_TITLES[type]) + '</div><div class="toast-msg">' + escapeHTML(message) + "</div></div>" +
      '<button type="button" class="toast-close" aria-label="Cerrar notificación"><span data-icon="x"></span></button>' +
      '<span class="toast-timer" style="animation-duration:' + duration + 'ms"></span>';
    renderIcons(el);
    stack.appendChild(el);

    var timer = setTimeout(close, duration);
    function close() {
      clearTimeout(timer);
      if (el.classList.contains("leaving")) return;
      el.classList.add("leaving");
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 300);
    }
    el.querySelector(".toast-close").addEventListener("click", close);
    while (stack.children.length > 4) stack.removeChild(stack.firstChild);
    return close;
  }

  /* Mensaje que sobrevive a un cambio de página */
  function flash(message, type, title) { store.set(KEYS.flash, { message: message, type: type, title: title }); }
  function consumeFlash() {
    var f = store.get(KEYS.flash, null);
    if (f) {
      store.remove(KEYS.flash);
      setTimeout(function () { toast(f.message, f.type, f.title); }, 350);
    }
  }

  /* ---------- Modal de confirmación ---------- */
  function confirmDialog(opts) {
    return new Promise(function (resolve) {
      var overlay = document.createElement("div");
      overlay.className = "overlay";
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-modal", "true");
      overlay.innerHTML =
        '<div class="glass hud modal-box">' +
        '<div class="modal-icon"><span data-icon="' + (opts.icon || "alert") + '"></span></div>' +
        "<h3>" + escapeHTML(opts.title || "¿Confirmar acción?") + "</h3>" +
        "<p>" + escapeHTML(opts.message || "") + "</p>" +
        '<div class="modal-actions">' +
        '<button type="button" class="btn btn-ghost" data-answer="no">' + escapeHTML(opts.cancelText || "Cancelar") + "</button>" +
        '<button type="button" class="btn ' + (opts.danger ? "btn-danger" : "btn-primary") + '" data-answer="yes">' + escapeHTML(opts.confirmText || "Confirmar") + "</button>" +
        "</div></div>";
      renderIcons(overlay);
      document.body.appendChild(overlay);
      var yes = overlay.querySelector('[data-answer="yes"]');
      yes.focus();

      function done(answer) {
        document.removeEventListener("keydown", onKey);
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
        resolve(answer);
      }
      function onKey(e) { if (e.key === "Escape") done(false); }
      document.addEventListener("keydown", onKey);
      overlay.addEventListener("click", function (e) {
        var btn = e.target.closest("[data-answer]");
        if (btn) done(btn.getAttribute("data-answer") === "yes");
        else if (e.target === overlay) done(false);
      });
    });
  }

  /* ---------- Transiciones entre páginas ---------- */
  function go(url) {
    document.body.classList.add("page-leave");
    setTimeout(function () { window.location.href = url; }, 280);
  }

  function bindTransitions() {
    document.addEventListener("click", function (e) {
      var a = e.target.closest("a[href]");
      if (!a || a.target === "_blank" || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
      var href = a.getAttribute("href");
      if (!href || href.charAt(0) === "#" || /^(https?:|mailto:|tel:)/i.test(href)) return;
      if (!/\.html(\?|#|$)/.test(href)) return;
      e.preventDefault();
      go(href);
    });
    // Al volver con el botón "atrás" del navegador (bfcache)
    window.addEventListener("pageshow", function () {
      document.body.classList.remove("page-leave");
      document.body.classList.add("page-ready");
    });
  }

  /* ---------- Registro de actividad ---------- */
  function addActivity(text, tone) {
    var list = store.get(KEYS.activity, []);
    var item = { id: uid("ACT"), text: text, tone: tone || "info", at: Date.now() };
    list.unshift(item);
    store.set(KEYS.activity, list.slice(0, MAX_ACTIVITY));
    if (PRA.db) PRA.db.api.insertActivity(item);
    return item;
  }

  /* ---------- Datos de demostración precargados ---------- */
  function demoDevices() {
    var now = Date.now();
    return [
      { id: "DEV-DEMO01", brand: "Samsung", model: "Galaxy S24", name: "Galaxy de Prueba", imei: "001010123456780", email: "operador@demo.pra", createdAt: now - 6 * 864e5, lastStatus: "Localizado" },
      { id: "DEV-DEMO02", brand: "Apple", model: "iPhone 15", name: "iPhone Laboratorio", imei: "001010987654322", email: "laboratorio@demo.pra", createdAt: now - 4 * 864e5, lastStatus: "Protegido" },
      { id: "DEV-DEMO03", brand: "Xiaomi", model: "Redmi Note 13", name: "Redmi Aula 3", imei: "001010555000114", email: "aula3@demo.pra", createdAt: now - 2 * 864e5, lastStatus: "Localizado" }
    ];
  }

  function demoHistory() {
    var now = Date.now();
    function entry(id, dev, minutesAgo, battery, bars, dbm, net, acc) {
      var created = now - minutesAgo * 60000;
      return {
        id: id,
        createdAt: created,
        status: "DISPOSITIVO LOCALIZADO (SIMULACIÓN)",
        device: { brand: dev.brand, model: dev.model, name: dev.name, imeiMasked: maskIMEI(dev.imei), email: dev.email },
        location: { name: DEMO_LOCATION.name, zone: DEMO_LOCATION.zone, lat: DEMO_LOCATION.lat, lng: DEMO_LOCATION.lng, accuracy: acc },
        battery: battery,
        signal: { bars: bars, dbm: dbm, network: net, operator: "RedDemo Móvil (ficticio)" },
        lastSeen: created - randInt(4, 40) * 60000,
        durationMs: 9400,
        demo: true
      };
    }
    var d = demoDevices();
    return [
      entry("SIM-DEMO3", d[2], 95, 64, 3, -84, "4G LTE", 32),
      entry("SIM-DEMO2", d[0], 60 * 26, 41, 2, -97, "4G", 55),
      entry("SIM-DEMO1", d[1], 60 * 70, 88, 4, -71, "5G NR", 18)
    ];
  }

  function seedDemoData(force) {
    if (!force && store.get(KEYS.seeded, false)) return;
    var devices = demoDevices();
    var history = demoHistory();
    var activity = [
      { id: uid("ACT"), text: "Datos de demostración restaurados", tone: "info", at: Date.now() },
      { id: uid("ACT"), text: "Simulación SIM-DEMO3 completada · Redmi Aula 3", tone: "ok", at: Date.now() - 95 * 60000 }
    ];
    store.set(KEYS.devices, devices);
    store.set(KEYS.history, history);
    store.set(KEYS.activity, activity);
    store.set(KEYS.seeded, true);
    // Restaurar también en la base de datos (solo si se pidió explícitamente).
    if (force && PRA.db && PRA.db.enabled) return PRA.db.api.resetDemo(devices, history, activity);
  }

  /* Compara dos listas por id y devuelve lo nuevo/cambiado y lo eliminado. */
  function diffById(oldList, newList) {
    var oldMap = {};
    oldList.forEach(function (x) { oldMap[x.id] = JSON.stringify(x); });
    var seen = {};
    var changed = newList.filter(function (x) {
      seen[x.id] = true;
      return oldMap[x.id] !== JSON.stringify(x);
    });
    var removed = oldList.filter(function (x) { return !seen[x.id]; }).map(function (x) { return x.id; });
    return { changed: changed, removed: removed };
  }

  var data = {
    getDevices: function () { return store.get(KEYS.devices, []); },
    /* Guarda en caché local y envía a la base de datos solo las diferencias. */
    saveDevices: function (list) {
      var diff = diffById(data.getDevices(), list);
      store.set(KEYS.devices, list);
      if (!PRA.db) return;
      diff.removed.forEach(function (id) { PRA.db.api.deleteDevice(id); });
      PRA.db.api.upsertDevices(diff.changed);
    },
    getHistory: function () { return store.get(KEYS.history, []); },
    saveHistory: function (list) {
      // El diff se hace antes de recortar: recortar la caché no borra nada de la base de datos.
      var diff = diffById(data.getHistory(), list);
      list = list.slice(0, MAX_HISTORY);
      store.set(KEYS.history, list);
      if (!PRA.db) return;
      if (!list.length && diff.removed.length) PRA.db.api.clearSimulations();
      else diff.removed.forEach(function (id) { PRA.db.api.deleteSimulation(id); });
      diff.changed.forEach(function (h) { PRA.db.api.insertSimulation(h); });
    },
    addHistory: function (entry) {
      var list = data.getHistory();
      list.unshift(entry);
      data.saveHistory(list);
    },
    findHistory: function (id) {
      return data.getHistory().filter(function (h) { return h.id === id; })[0] || null;
    },
    getActivity: function () { return store.get(KEYS.activity, []); },
    addActivity: addActivity,
    clearActivity: function () {
      store.set(KEYS.activity, []);
      if (PRA.db) PRA.db.api.clearActivity();
    },
    reset: function () { return Promise.resolve(seedDemoData(true)); }
  };

  /* ---------- Sesión de demostración ---------- */
  function getSession() {
    var s = store.get(KEYS.session, null);
    if (!s || !s.expiresAt || s.expiresAt < Date.now()) {
      if (s) store.remove(KEYS.session);
      return null;
    }
    return s;
  }

  function createSession() {
    var now = Date.now();
    var session = {
      token: uid("TKN"),
      email: DEMO_USER.email,
      name: DEMO_USER.name,
      role: DEMO_USER.role,
      createdAt: now,
      expiresAt: now + SESSION_TTL_MS
    };
    var ok = store.set(KEYS.session, session);
    return { session: session, persisted: ok };
  }

  function logout() {
    store.remove(KEYS.session);
    addActivity("Sesión cerrada por el operador", "warn");
    flash("La sesión de demostración se cerró correctamente.", "success", "Sesión cerrada");
    go("index.html");
  }

  /* Comprueba las credenciales SOLO contra los datos ficticios locales. */
  function checkCredentials(email, password) {
    return String(email).trim().toLowerCase() === DEMO_USER.email && String(password) === DEMO_USER.password;
  }

  /* ---------- Cabecera común de las páginas protegidas ---------- */
  function initHeader(session) {
    document.querySelectorAll("[data-user-name]").forEach(function (el) { el.textContent = session.name; });
    document.querySelectorAll("[data-user-role]").forEach(function (el) { el.textContent = session.role; });
    document.querySelectorAll("[data-user-initials]").forEach(function (el) { el.textContent = initials(session.name); });

    var page = document.body.getAttribute("data-page");
    document.querySelectorAll(".nav-link[data-nav]").forEach(function (link) {
      if (link.getAttribute("data-nav") === page) {
        link.classList.add("is-active");
        link.setAttribute("aria-current", "page");
      }
    });

    document.querySelectorAll('[data-action="logout"]').forEach(function (btn) {
      btn.addEventListener("click", function () {
        confirmDialog({
          title: "Cerrar sesión",
          message: "Se cerrará la sesión de demostración. Tu historial de simulaciones permanecerá guardado en este navegador.",
          confirmText: "Cerrar sesión",
          icon: "logout",
          danger: true
        }).then(function (yes) { if (yes) logout(); });
      });
    });

    var toggle = document.querySelector(".menu-toggle");
    var nav = document.getElementById("mainNav");
    if (toggle && nav) {
      toggle.addEventListener("click", function () {
        var open = nav.classList.toggle("is-open");
        toggle.setAttribute("aria-expanded", open ? "true" : "false");
        setIcon(toggle.querySelector("[data-icon]"), open ? "x" : "menu");
      });
      nav.addEventListener("click", function (e) {
        if (e.target.closest("a") && nav.classList.contains("is-open")) toggle.click();
      });
    }

    var clocks = document.querySelectorAll("[data-clock]");
    if (clocks.length) {
      var tick = function () {
        var t = formatTime(Date.now()) + " · UTC-5";
        clocks.forEach(function (c) { c.textContent = t; });
      };
      tick();
      setInterval(tick, 1000);
    }

    // Expiración de la sesión mientras la página está abierta
    setInterval(function () {
      if (!getSession()) {
        flash("La sesión de demostración expiró. Vuelve a iniciar sesión.", "warn", "Sesión expirada");
        go("index.html");
      }
    }, 30000);
  }

  /* ---------- API pública ---------- */
  var PRA = {
    DEMO_USER: { email: DEMO_USER.email, password: DEMO_USER.password, name: DEMO_USER.name },
    DEMO_LOCATION: DEMO_LOCATION,
    store: store,
    data: data,
    toast: toast,
    flash: flash,
    confirm: confirmDialog,
    go: go,
    renderIcons: renderIcons,
    setIcon: setIcon,
    session: getSession,
    util: {
      uid: uid, escapeHTML: escapeHTML, formatDate: formatDate, formatTime: formatTime,
      timeAgo: timeAgo, maskIMEI: maskIMEI, randInt: randInt, qs: qs, pad: pad
    }
  };
  window.PRA = PRA;

  /* ---------- Página de inicio de sesión ---------- */
  function initLogin() {
    if (getSession()) {
      go("dashboard.html");
      return;
    }

    var form = document.getElementById("loginForm");
    var email = document.getElementById("loginEmail");
    var pass = document.getElementById("loginPassword");
    var alertBox = document.getElementById("loginAlert");
    var alertText = document.getElementById("loginAlertText");
    var submit = document.getElementById("loginSubmit");
    var togglePass = document.getElementById("togglePassword");
    var fillDemo = document.getElementById("fillDemo");
    var meter = document.querySelectorAll("#secMeter i");
    var secLabel = document.getElementById("secLabel");

    function setField(input, ok, msg) {
      var field = input.closest(".field");
      field.classList.toggle("is-invalid", !ok);
      field.classList.toggle("is-valid", ok);
      var err = field.querySelector(".field-error span:last-child");
      if (err && msg) err.textContent = msg;
    }

    function validateEmail() {
      var v = email.value.trim();
      if (!v) { setField(email, false, "Introduce el correo de demostración."); return false; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { setField(email, false, "Formato de correo no válido."); return false; }
      setField(email, true);
      return true;
    }
    function validatePass() {
      var v = pass.value;
      if (!v) { setField(pass, false, "Introduce la clave de demostración."); return false; }
      if (v.length < 6) { setField(pass, false, "La clave debe tener al menos 6 caracteres."); return false; }
      setField(pass, true);
      return true;
    }

    function updateMeter() {
      var score = 0;
      if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim())) score++;
      if (pass.value.length >= 6) score++;
      if (checkCredentials(email.value, pass.value)) score += 2;
      meter.forEach(function (bar, i) { bar.classList.toggle("on", i < score + 1); });
      secLabel.textContent = score >= 4 ? "Credenciales de demostración reconocidas" : "Entorno aislado · sin conexión a servidores";
    }

    function hideAlert() { alertBox.classList.remove("show"); }

    email.addEventListener("input", function () { hideAlert(); updateMeter(); if (email.closest(".field").classList.contains("is-invalid")) validateEmail(); });
    pass.addEventListener("input", function () { hideAlert(); updateMeter(); if (pass.closest(".field").classList.contains("is-invalid")) validatePass(); });
    email.addEventListener("blur", function () { if (email.value) validateEmail(); });
    pass.addEventListener("blur", function () { if (pass.value) validatePass(); });

    togglePass.addEventListener("click", function () {
      var show = pass.type === "password";
      pass.type = show ? "text" : "password";
      togglePass.setAttribute("aria-label", show ? "Ocultar clave" : "Mostrar clave");
      setIcon(togglePass.querySelector("[data-icon]"), show ? "eye-off" : "eye");
    });

    fillDemo.addEventListener("click", function () {
      email.value = DEMO_USER.email;
      pass.value = DEMO_USER.password;
      validateEmail();
      validatePass();
      updateMeter();
      hideAlert();
      toast("Se cargaron las credenciales ficticias de demostración.", "info", "Credenciales demo");
      submit.focus();
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var okE = validateEmail();
      var okP = validatePass();
      if (!okE || !okP) {
        form.classList.remove("shake");
        void form.offsetWidth;
        form.classList.add("shake");
        return;
      }
      if (!checkCredentials(email.value, pass.value)) {
        // Se registra solo el evento; nunca el correo ni la clave escritos.
        addActivity("Intento de acceso rechazado (credenciales no reconocidas)", "danger");
        alertText.textContent = "Credenciales no reconocidas. Este sistema solo acepta las credenciales ficticias de demostración indicadas abajo. No introduzcas contraseñas reales.";
        alertBox.classList.add("show");
        setField(pass, false, "Clave de demostración incorrecta.");
        pass.value = "";
        updateMeter();
        form.classList.remove("shake");
        void form.offsetWidth;
        form.classList.add("shake");
        return;
      }
      runAuthAnimation();
    });

    function runAuthAnimation() {
      var overlay = document.getElementById("authOverlay");
      var steps = overlay.querySelectorAll(".step-list li");
      var bar = document.getElementById("authProgress");
      var rings = overlay.querySelector(".auth-rings");
      var title = document.getElementById("authTitle");
      submit.classList.add("is-loading");
      overlay.hidden = false;
      // Descarga los datos de la base de datos mientras dura la animación.
      var syncing = PRA.db && PRA.db.enabled ? PRA.db.pull() : Promise.resolve();
      var i = 0;
      var stepTime = 650;

      function next() {
        if (i > 0) steps[i - 1].classList.replace("active", "done");
        if (i < steps.length) {
          steps[i].classList.add("active");
          bar.style.width = Math.round(((i + 1) / steps.length) * 100) + "%";
          i++;
          setTimeout(next, stepTime);
          return;
        }
        rings.classList.add("done");
        setIcon(rings.querySelector(".auth-core [data-icon]"), "shield-check");
        title.textContent = "ACCESO CONCEDIDO";

        var result = createSession();
        addActivity("Inicio de sesión de demostración: " + DEMO_USER.name, "ok");
        if (!result.persisted) {
          toast("El navegador bloquea el almacenamiento local; la sesión no se conservará entre páginas.", "warn");
        }
        flash("Bienvenido al centro de recuperación, " + DEMO_USER.name + ".", "success", "Acceso concedido");
        // Espera la primera sincronización (máx. 3 s) antes de abrir el panel.
        var timeout = new Promise(function (r) { setTimeout(r, 3000); });
        Promise.race([syncing, timeout]).then(function () {
          if (!store.get(KEYS.seeded, false)) seedDemoData(false);
          setTimeout(function () { go("dashboard.html"); }, 300);
        });
      }
      next();
    }

    updateMeter();
  }

  /* ---------- Arranque ---------- */
  /* Ajusta la altura real del aviso de demostración (puede ocupar varias líneas). */
  function syncBannerHeight() {
    var banner = document.querySelector(".demo-banner");
    if (banner) document.documentElement.style.setProperty("--banner-h", banner.offsetHeight + "px");
  }

  function boot() {
    renderIcons(document);
    syncBannerHeight();
    window.addEventListener("resize", syncBannerHeight);
    bindTransitions();
    requestAnimationFrame(function () { document.body.classList.add("page-ready"); });

    var isProtected = document.body.getAttribute("data-protected") === "true";
    if (isProtected) {
      var s = getSession();
      if (!s) {
        flash("Inicia sesión con las credenciales de demostración para continuar.", "warn", "Acceso restringido");
        window.location.replace("index.html");
        return;
      }
      initHeader(s);
      if (PRA.db && PRA.db.enabled) {
        PRA.db.pull().then(function (ok) {
          if (!ok && !store.get(KEYS.seeded, false)) { seedDemoData(false); document.dispatchEvent(new CustomEvent("pra:synced")); }
        });
      } else if (!store.get(KEYS.seeded, false)) {
        seedDemoData(false);
      }
    }

    consumeFlash();

    if (document.body.getAttribute("data-page") === "login") initLogin();

    document.dispatchEvent(new CustomEvent("pra:ready", { detail: { session: getSession() } }));
    PRA.ready = true;
  }

  PRA.onReady = function (fn) {
    if (PRA.ready) fn({ session: getSession() });
    else document.addEventListener("pra:ready", function (e) { fn(e.detail); });
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
