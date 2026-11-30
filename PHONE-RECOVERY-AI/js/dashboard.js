/* ==========================================================================
   PHONE RECOVERY AI — dashboard.js
   Panel principal: indicadores, dispositivos registrados, historial,
   estado del sistema y panel de actividad. MODO DEMOSTRACIÓN.
   ========================================================================== */
(function () {
  "use strict";

  PRA.onReady(function (ctx) {
    if (!ctx.session || document.body.getAttribute("data-page") !== "dashboard") return;

    var U = PRA.util;
    var esc = U.escapeHTML;
    var showAll = false;
    var feedPaused = false;
    var feedTimer = null;

    var el = {
      sessionInfo: document.getElementById("sessionInfo"),
      statDevices: document.getElementById("statDevices"),
      statSearches: document.getElementById("statSearches"),
      statLocated: document.getElementById("statLocated"),
      statAvg: document.getElementById("statAvg"),
      trendDevices: document.getElementById("trendDevices"),
      trendSearches: document.getElementById("trendSearches"),
      trendLast: document.getElementById("trendLast"),
      deviceList: document.getElementById("deviceList"),
      historyBody: document.getElementById("historyBody"),
      historyEmpty: document.getElementById("historyEmpty"),
      historySearch: document.getElementById("historySearch"),
      toggleAll: document.getElementById("toggleAll"),
      clearHistory: document.getElementById("clearHistory"),
      resetDemo: document.getElementById("resetDemo"),
      runDiagnostic: document.getElementById("runDiagnostic"),
      statusList: document.getElementById("statusList"),
      feed: document.getElementById("activityFeed"),
      toggleFeed: document.getElementById("toggleFeed"),
      clearFeed: document.getElementById("clearFeed"),
      satInfo: document.getElementById("satInfo"),
      dbInfo: document.getElementById("dbInfo"),
      dbBadge: document.getElementById("dbBadge"),
      syncInfo: document.getElementById("syncInfo"),
      syncNow: document.getElementById("syncNow")
    };

    /* ---------- Contador animado ---------- */
    function countTo(node, value, suffix) {
      suffix = suffix || "";
      var start = parseFloat(node.getAttribute("data-value") || "0") || 0;
      var t0 = performance.now();
      var dur = 900;
      node.setAttribute("data-value", value);
      function frame(t) {
        var p = Math.min(1, (t - t0) / dur);
        var eased = 1 - Math.pow(1 - p, 3);
        var v = start + (value - start) * eased;
        node.textContent = (value % 1 === 0 ? Math.round(v) : v.toFixed(1)) + suffix;
        if (p < 1) requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    }

    /* ---------- Indicadores ---------- */
    function renderStats() {
      var devices = PRA.data.getDevices();
      var history = PRA.data.getHistory();
      var located = history.filter(function (h) { return /LOCALIZADO/.test(h.status); }).length;
      var avg = history.length
        ? history.reduce(function (s, h) { return s + (h.durationMs || 0); }, 0) / history.length / 1000
        : 0;

      countTo(el.statDevices, devices.length);
      countTo(el.statSearches, history.length);
      countTo(el.statLocated, located);
      countTo(el.statAvg, Math.round(avg * 10) / 10, " s");

      var dayAgo = Date.now() - 864e5;
      var today = history.filter(function (h) { return h.createdAt > dayAgo; }).length;
      el.trendSearches.textContent = "+" + today + " en 24 h";
      el.trendDevices.textContent = devices.length ? "activos" : "sin registros";
      el.trendLast.textContent = history.length ? U.timeAgo(history[0].createdAt) : "sin datos";
    }

    /* ---------- Dispositivos ---------- */
    function renderDevices() {
      var devices = PRA.data.getDevices();
      if (!devices.length) {
        el.deviceList.innerHTML =
          '<div class="empty-state" style="grid-column:1/-1"><span data-icon="phone"></span>' +
          "<p>No hay dispositivos registrados. Registra uno desde el formulario de recuperación o restaura los datos de demostración.</p></div>";
        PRA.renderIcons(el.deviceList);
        return;
      }
      el.deviceList.innerHTML = devices.map(function (d, i) {
        var statusClass = d.lastStatus === "Localizado" ? "badge-ok" : "badge-cyan";
        return (
          '<article class="device-card" style="animation-delay:' + i * 60 + 'ms">' +
          '<div class="device-head"><div class="device-icon"><span data-icon="phone"></span></div>' +
          '<div style="min-width:0;flex:1"><div class="device-name" title="' + esc(d.name) + '">' + esc(d.name) + "</div>" +
          '<div class="device-model">' + esc(d.brand + " · " + d.model) + "</div></div></div>" +
          '<dl class="device-meta"><dt>IMEI</dt><dd>' + esc(U.maskIMEI(d.imei)) + "</dd>" +
          "<dt>Correo</dt><dd>" + esc(d.email) + "</dd>" +
          "<dt>Estado</dt><dd><span class=\"badge " + statusClass + '">' + esc(d.lastStatus || "Protegido") + "</span></dd></dl>" +
          '<div class="device-actions">' +
          '<a class="btn btn-sm" href="recovery.html?device=' + encodeURIComponent(d.id) + '"><span data-icon="radar"></span>Buscar</a>' +
          '<button type="button" class="btn btn-danger btn-sm btn-icon" data-remove="' + esc(d.id) + '" aria-label="Eliminar ' + esc(d.name) + '"><span data-icon="trash"></span></button>' +
          "</div></article>"
        );
      }).join("");
      PRA.renderIcons(el.deviceList);
    }

    el.deviceList.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-remove]");
      if (!btn) return;
      var id = btn.getAttribute("data-remove");
      var devices = PRA.data.getDevices();
      var dev = devices.filter(function (d) { return d.id === id; })[0];
      if (!dev) return;
      PRA.confirm({
        title: "Eliminar dispositivo",
        message: "Se eliminará «" + dev.name + "» de los dispositivos registrados. El historial de simulaciones no se modifica.",
        confirmText: "Eliminar",
        icon: "trash",
        danger: true
      }).then(function (yes) {
        if (!yes) return;
        PRA.data.saveDevices(devices.filter(function (d) { return d.id !== id; }));
        PRA.data.addActivity("Dispositivo eliminado del registro: " + dev.name, "warn");
        PRA.toast("«" + dev.name + "» se eliminó del registro.", "success", "Dispositivo eliminado");
        refresh();
      });
    });

    el.resetDemo.addEventListener("click", function () {
      PRA.confirm({
        title: "Restaurar datos demo",
        message: "Se reemplazarán los dispositivos, el historial y la actividad por los datos de demostración precargados.",
        confirmText: "Restaurar",
        icon: "refresh"
      }).then(function (yes) {
        if (!yes) return;
        PRA.data.reset().then(function () { if (PRA.db.enabled) PRA.db.pull(); });
        PRA.toast("Se restauraron los datos de demostración precargados.", "success", "Datos restaurados");
        refresh();
      });
    });

    /* ---------- Historial ---------- */
    function renderHistory() {
      var term = el.historySearch.value.trim().toLowerCase();
      var history = PRA.data.getHistory();
      var rows = history.filter(function (h) {
        if (!term) return true;
        var hay = [h.id, h.device.brand, h.device.model, h.device.name, h.location.name].join(" ").toLowerCase();
        return hay.indexOf(term) !== -1;
      });
      var total = rows.length;
      if (!showAll && !term) rows = rows.slice(0, 5);

      el.historyEmpty.hidden = rows.length > 0;
      el.historyEmpty.querySelector("p").textContent = history.length
        ? "No hay simulaciones que coincidan con «" + el.historySearch.value.trim() + "»."
        : "Todavía no hay simulaciones en el historial.";
      el.historyBody.closest(".table-wrap").hidden = rows.length === 0;

      el.toggleAll.hidden = term !== "" || total <= 5;
      el.toggleAll.textContent = showAll ? "Ver menos" : "Ver todo (" + total + ")";
      el.toggleAll.setAttribute("aria-pressed", showAll ? "true" : "false");
      el.clearHistory.disabled = history.length === 0;

      el.historyBody.innerHTML = rows.map(function (h, i) {
        return (
          '<tr style="animation-delay:' + i * 40 + 'ms">' +
          '<td class="mono text-cyan">' + esc(h.id) + "</td>" +
          '<td class="cell-device"><strong>' + esc(h.device.name) + "</strong><small>" + esc(h.device.brand + " " + h.device.model) + "</small></td>" +
          '<td><span title="' + esc(U.formatDate(h.createdAt)) + '">' + esc(U.timeAgo(h.createdAt)) + "</span></td>" +
          '<td><span class="badge badge-ok">Localizado</span></td>' +
          '<td class="actions"><a class="btn btn-sm" href="results.html?id=' + encodeURIComponent(h.id) + '"><span data-icon="map"></span>Ver</a></td>' +
          "</tr>"
        );
      }).join("");
      PRA.renderIcons(el.historyBody);
    }

    el.historySearch.addEventListener("input", renderHistory);
    el.toggleAll.addEventListener("click", function () { showAll = !showAll; renderHistory(); });
    el.clearHistory.addEventListener("click", function () {
      PRA.confirm({
        title: "Borrar historial",
        message: "Se eliminarán todas las simulaciones guardadas en este navegador. Esta acción no se puede deshacer.",
        confirmText: "Borrar todo",
        icon: "trash",
        danger: true
      }).then(function (yes) {
        if (!yes) return;
        PRA.data.saveHistory([]);
        PRA.data.addActivity("Historial de simulaciones borrado", "warn");
        PRA.toast("El historial de simulaciones quedó vacío.", "success", "Historial borrado");
        refresh();
      });
    });

    /* ---------- Estado del sistema ---------- */
    function setMeter(id, pct, label) {
      document.getElementById("meter" + id).style.width = Math.max(4, Math.min(100, pct)) + "%";
      document.getElementById("val" + id).textContent = label;
    }

    function tickResources() {
      var cpu = U.randInt(14, 46);
      var mem = U.randInt(32, 58);
      var lat = U.randInt(8, 38);
      setMeter("Cpu", cpu, cpu + "%");
      setMeter("Mem", mem, mem + "%");
      setMeter("Lat", lat * 2, lat + "ms");
      el.satInfo.textContent = U.randInt(9, 14) + " satélites ficticios";
    }

    var diagnosing = false;
    el.runDiagnostic.addEventListener("click", function () {
      if (diagnosing) return;
      diagnosing = true;
      el.runDiagnostic.disabled = true;
      var items = Array.prototype.slice.call(el.statusList.querySelectorAll(".status-item")).filter(function (it) { return it.querySelector(".badge"); });
      if (PRA.db.enabled) PRA.db.pull();
      items.forEach(function (item) {
        var b = item.querySelector(".badge");
        item.setAttribute("data-prev", b.textContent + "|" + b.className);
        item.classList.add("is-checking");
        b.className = "badge badge-warn";
        b.textContent = "Probando";
      });
      PRA.toast("Ejecutando diagnóstico simulado de los módulos…", "info", "Diagnóstico");
      items.forEach(function (item, i) {
        setTimeout(function () {
          var prev = item.getAttribute("data-prev").split("|");
          var b = item.querySelector(".badge");
          b.textContent = prev[0];
          b.className = prev[1];
          item.classList.remove("is-checking");
          if (i === items.length - 1) {
            diagnosing = false;
            el.runDiagnostic.disabled = false;
            tickResources();
            PRA.data.addActivity("Diagnóstico del sistema completado: todos los módulos operativos", "ok");
            pushFeed({ text: "Diagnóstico completado: 5/5 módulos verificados", tone: "ok", at: Date.now() });
            PRA.toast("Todos los módulos simulados funcionan correctamente.", "success", "Diagnóstico completado");
          }
        }, 600 + i * 550);
      });
    });

    /* ---------- Base de datos ---------- */
    var DB_LABELS = {
      online: ["Online", "badge-ok"],
      connecting: ["Conectando", "badge-warn"],
      offline: ["Sin conexión", "badge-danger"],
      disabled: ["Desactivada", "badge-demo"]
    };

    function renderDb() {
      var st = PRA.db.status();
      var lbl = DB_LABELS[st] || DB_LABELS.connecting;
      var item = el.dbBadge.closest(".status-item");
      if (!item.classList.contains("is-checking")) {
        el.dbBadge.textContent = lbl[0];
        el.dbBadge.className = "badge " + lbl[1];
      }
      el.dbInfo.textContent = PRA.db.enabled ? "PostgreSQL · " + PRA.db.host.split(".")[0].slice(0, 8) + "…" : "solo localStorage";
      var last = PRA.store.get("pra.lastSync", 0);
      var pending = PRA.db.pending();
      el.syncInfo.textContent = (last ? "última: " + U.timeAgo(last) : "sin sincronizar") + (pending ? " · " + pending + " pendiente(s)" : "");
      el.syncNow.disabled = !PRA.db.enabled;
    }

    el.syncNow.addEventListener("click", function () {
      el.syncNow.classList.add("is-loading");
      PRA.db.pull().then(function (ok) {
        el.syncNow.classList.remove("is-loading");
        if (ok) PRA.toast("Datos sincronizados con la base de datos.", "success", "Sincronización");
      });
    });

    document.addEventListener("pra:dbstatus", renderDb);
    document.addEventListener("pra:synced", function () { refresh(); renderDb(); });
    setInterval(function () { if (PRA.db.enabled && !document.hidden) PRA.db.pull(); }, 30000);
    setInterval(renderDb, 15000);

    /* ---------- Panel de actividad ---------- */
    var LIVE_EVENTS = [
      ["Sincronización con satélite ficticio PRA-SAT-0{n}", "info"],
      ["Heartbeat del motor de simulación · {ms} ms", "info"],
      ["Caché de mosaicos OpenStreetMap verificada", "ok"],
      ["Canal cifrado simulado renovado", "ok"],
      ["Triangulación de prueba ejecutada en sandbox", "info"],
      ["Copia local del historial verificada", "ok"],
      ["Pico de latencia simulado: {ms} ms", "warn"]
    ];

    function feedItemHTML(item) {
      var tone = item.tone === "ok" ? "ok" : item.tone === "warn" ? "warn" : item.tone === "danger" ? "danger" : "";
      return (
        '<span class="activity-dot ' + tone + '"></span>' +
        '<span class="activity-text">' + esc(item.text) + "</span>" +
        '<time class="activity-time" datetime="' + new Date(item.at).toISOString() + '">' + esc(U.formatTime(item.at)) + " · " + esc(U.timeAgo(item.at)) + "</time>"
      );
    }

    function pushFeed(item) {
      var li = document.createElement("li");
      li.innerHTML = feedItemHTML(item);
      el.feed.insertBefore(li, el.feed.firstChild);
      while (el.feed.children.length > 40) el.feed.removeChild(el.feed.lastChild);
    }

    function renderFeed() {
      var items = PRA.data.getActivity();
      el.feed.innerHTML = items.length
        ? items.map(function (it) { return "<li>" + feedItemHTML(it) + "</li>"; }).join("")
        : "";
    }

    function scheduleLive() {
      clearTimeout(feedTimer);
      feedTimer = setTimeout(function () {
        if (!feedPaused) {
          var tpl = LIVE_EVENTS[U.randInt(0, LIVE_EVENTS.length - 1)];
          var text = tpl[0].replace("{n}", U.randInt(1, 9)).replace("{ms}", U.randInt(9, 120));
          pushFeed({ text: text, tone: tpl[1], at: Date.now() });
          tickResources();
        }
        scheduleLive();
      }, U.randInt(3500, 6500));
    }

    el.toggleFeed.addEventListener("click", function () {
      feedPaused = !feedPaused;
      el.toggleFeed.setAttribute("aria-pressed", feedPaused ? "true" : "false");
      el.toggleFeed.querySelector("span:last-child").textContent = feedPaused ? "Reanudar" : "Pausar";
      PRA.setIcon(el.toggleFeed.querySelector("[data-icon]"), feedPaused ? "play" : "pause");
      PRA.toast(feedPaused ? "Eventos en vivo en pausa." : "Eventos en vivo reanudados.", "info", "Panel de actividad");
    });

    el.clearFeed.addEventListener("click", function () {
      PRA.data.clearActivity();
      el.feed.innerHTML = "";
      PRA.toast("Se limpió el panel de actividad.", "success", "Actividad");
    });

    /* ---------- Sesión ---------- */
    function renderSession() {
      var s = PRA.session();
      if (!s) return;
      var mins = Math.max(0, Math.round((s.expiresAt - Date.now()) / 60000));
      el.sessionInfo.textContent = "Sesión iniciada " + U.timeAgo(s.createdAt) + " · expira en " + mins + " min";
    }

    function refresh() {
      renderStats();
      renderDevices();
      renderHistory();
      renderFeed();
    }

    refresh();
    renderDb();
    renderSession();
    setTimeout(tickResources, 300);
    setInterval(renderSession, 30000);
    scheduleLive();
  });
})();
