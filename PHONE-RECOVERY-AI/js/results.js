/* ==========================================================================
   PHONE RECOVERY AI — results.js
   Pantalla de resultados: datos simulados del dispositivo y mapa Leaflet /
   OpenStreetMap con la ubicación FIJA de demostración en Huánuco, Perú.
   ========================================================================== */
(function () {
  "use strict";

  PRA.onReady(function (ctx) {
    if (!ctx.session || document.body.getAttribute("data-page") !== "results") return;

    var U = PRA.util;
    var $ = function (id) { return document.getElementById(id); };

    var requested = U.qs("id");
    var history = PRA.data.getHistory();
    var result = requested ? PRA.data.findHistory(requested) : history[0] || null;

    // Si no está en la caché local, se espera a la base de datos.
    if (!result && PRA.db && PRA.db.enabled) {
      PRA.db.whenSynced().then(function () {
        var h = PRA.data.getHistory();
        render(requested ? PRA.data.findHistory(requested) : h[0] || null);
      });
      return;
    }
    render(result);

    function render(result) {
    if (!result) {
      $("noResult").hidden = false;
      if (requested) {
        $("noResultText").textContent = "La simulación «" + requested + "» no existe en el historial de este navegador.";
        PRA.toast("No se encontró la simulación solicitada.", "warn");
      }
      return;
    }

    $("resultView").hidden = false;

    /* ---------- Datos ---------- */
    var d = result.device;
    var loc = result.location;
    var coords = loc.lat.toFixed(6) + ", " + loc.lng.toFixed(6);

    $("heroSub").textContent = d.brand + " " + d.model + " · «" + d.name + "» · " + loc.zone;
    $("resId").textContent = result.id;
    $("resDate").textContent = U.formatDate(result.createdAt);
    $("resDevice").textContent = d.brand + " " + d.model;
    $("resName").textContent = d.name;
    $("resImei").textContent = d.imeiMasked;
    $("resEmail").textContent = d.email;
    $("resLocation").textContent = loc.name;
    $("resCoords").textContent = coords;
    $("resAccuracy").textContent = "± " + loc.accuracy + " m (simulada)";
    $("resLastSeen").textContent = U.formatDate(result.lastSeen) + " (" + U.timeAgo(result.lastSeen) + ")";

    // Batería
    var bat = result.battery;
    var batColor = bat <= 20 ? "var(--danger)" : bat <= 45 ? "var(--warn)" : "var(--ok)";
    $("batteryBox").style.color = batColor;
    $("resBattery").textContent = bat + "%";
    $("resBattery").style.color = batColor;
    $("resBatteryState").textContent = bat <= 20 ? "nivel crítico (ficticio)" : bat <= 45 ? "nivel medio (ficticio)" : "nivel óptimo (ficticio)";
    setTimeout(function () { $("batteryLevel").style.width = bat + "%"; }, 250);

    // Señal
    var bars = $("signalBars").children;
    var labels = ["", "Débil", "Regular", "Buena", "Excelente"];
    for (var i = 0; i < bars.length; i++) {
      (function (bar, on, delay) { setTimeout(function () { bar.classList.toggle("on", on); }, delay); })(bars[i], i < result.signal.bars, 300 + i * 160);
    }
    $("resSignal").textContent = labels[result.signal.bars];
    $("resSignalDbm").textContent = result.signal.dbm + " dBm";
    $("resNetwork").textContent = result.signal.network;
    $("resOperator").textContent = result.signal.operator;

    // Registro del proceso
    var steps = (PRA.simulation && PRA.simulation.stages) ? PRA.simulation.stages.map(function (s) { return s.label; }) : [
      "Inicializando sistema", "Verificando datos ficticios", "Consultando base de datos de demostración",
      "Simulando conexión GPS", "Procesando ubicación", "Dispositivo localizado"
    ];
    var dur = result.durationMs || 9600;
    $("timeline").innerHTML = steps.map(function (label, idx) {
      var t = result.createdAt - dur + Math.round((dur / steps.length) * (idx + 1));
      return "<li><time>" + U.formatTime(t) + "</time>" + U.escapeHTML(label) + (idx === steps.length - 1 ? " (simulación)" : "") + "</li>";
    }).join("");

    $("mapHud").innerHTML =
      "LAT " + loc.lat.toFixed(6) + "<br>LNG " + loc.lng.toFixed(6) + "<br>PREC ±" + loc.accuracy + " m · DEMO";

    /* ---------- Mapa ---------- */
    var map = null;
    var marker = null;
    var shell = $("mapShell");

    function initMap() {
      if (typeof window.L === "undefined") {
        $("mapFallback").hidden = false;
        $("fallbackCoords").textContent = coords + " · " + loc.name;
        PRA.renderIcons($("mapFallback"));
        return;
      }
      var mapEl = $("map");
      mapEl.classList.add("map-dark");
      map = L.map(mapEl, { zoomControl: true, attributionControl: true, scrollWheelZoom: false }).setView([loc.lat, loc.lng], 15);

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · Ubicación simulada'
      }).addTo(map);

      // Círculo de precisión simulado (pulsa suavemente)
      var circle = L.circle([loc.lat, loc.lng], {
        radius: loc.accuracy * 4,
        color: "#00e5ff",
        weight: 1.5,
        fillColor: "#00e5ff",
        fillOpacity: 0.12,
        dashArray: "4 6"
      }).addTo(map);

      L.circle([loc.lat, loc.lng], {
        radius: loc.accuracy * 9,
        color: "#2f7bff",
        weight: 1,
        fill: false,
        opacity: 0.45
      }).addTo(map);

      var icon = L.divIcon({
        className: "",
        html: '<div class="gps-marker"><span class="wave"></span><span class="wave"></span><span class="wave"></span><span class="core"></span></div>',
        iconSize: [22, 22],
        iconAnchor: [11, 11],
        popupAnchor: [0, -12]
      });

      marker = L.marker([loc.lat, loc.lng], { icon: icon, title: d.name + " (ubicación simulada)" }).addTo(map);
      marker.bindPopup(
        "<strong>" + U.escapeHTML(d.name) + "</strong><br>" +
        U.escapeHTML(d.brand + " " + d.model) + "<br>" +
        U.escapeHTML(loc.name) + "<br>" +
        '<span style="font-family:var(--font-mono)">' + coords + "</span><br>" +
        '<span style="color:var(--warn)">⚠ Ubicación de demostración. No corresponde a la ubicación real de un teléfono.</span>'
      );
      setTimeout(function () { marker.openPopup(); }, 900);

      // Animación de "respiración" del círculo de precisión
      var base = loc.accuracy * 4;
      var t0 = performance.now();
      (function breathe(t) {
        if (!map) return;
        var k = 1 + 0.12 * Math.sin((t - t0) / 600);
        circle.setRadius(base * k);
        requestAnimationFrame(breathe);
      })(t0);

      map.on("focus", function () { map.scrollWheelZoom.enable(); });
      map.on("blur", function () { map.scrollWheelZoom.disable(); });
    }

    function recenter() {
      if (!map) { PRA.toast("El mapa no está disponible sin conexión.", "warn"); return; }
      map.flyTo([loc.lat, loc.lng], 16, { duration: 1.2 });
      setTimeout(function () { if (marker) marker.openPopup(); }, 1250);
    }

    function setExpanded(open) {
      shell.classList.toggle("is-expanded", open);
      document.body.classList.toggle("map-open", open);
      $("btnExpand").setAttribute("aria-label", open ? "Reducir mapa" : "Ampliar mapa");
      PRA.setIcon($("btnExpand").querySelector("[data-icon]"), open ? "x" : "maximize");
      $("btnExpand").hidden = open;
      if (map) {
        setTimeout(function () {
          map.invalidateSize();
          if (open) { map.scrollWheelZoom.enable(); recenter(); }
          else map.scrollWheelZoom.disable();
        }, 60);
      }
    }

    $("btnMap").addEventListener("click", function () {
      setExpanded(true);
      PRA.toast("Mapa ampliado. Pulsa Esc o la X para cerrarlo.", "info", "Ver mapa");
    });
    $("btnExpand").addEventListener("click", function () { setExpanded(!shell.classList.contains("is-expanded")); });
    $("btnMapClose").addEventListener("click", function () { setExpanded(false); });
    $("btnRecenter").addEventListener("click", recenter);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && shell.classList.contains("is-expanded")) setExpanded(false);
    });

    $("btnCopy").addEventListener("click", function () {
      var text = coords + " (ubicación simulada de demostración)";
      function ok() { PRA.toast("Coordenadas ficticias copiadas: " + coords, "success", "Copiado"); }
      function fallback() {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        var done = false;
        try { done = document.execCommand("copy"); } catch (e) { done = false; }
        document.body.removeChild(ta);
        if (done) ok(); else PRA.toast("No se pudo copiar. Coordenadas: " + coords, "warn");
      }
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(ok, fallback);
      else fallback();
    });

    initMap();
    }
  });
})();
