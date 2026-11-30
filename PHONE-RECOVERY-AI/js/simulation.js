/* ==========================================================================
   PHONE RECOVERY AI — simulation.js
   Motor de simulación del escaneo: etapas, barra de progreso, mensajes
   dinámicos y generación de un resultado FICTICIO.

   Este módulo no rastrea teléfonos reales ni realiza peticiones de red.
   La ubicación resultante es siempre el punto fijo de demostración de
   Huánuco, Perú (PRA.DEMO_LOCATION).
   ========================================================================== */
(function () {
  "use strict";

  if (!window.PRA) return;
  var U = PRA.util;

  var STAGES = [
    {
      label: "Inicializando sistema",
      duration: 1500,
      logs: ["Cargando motor de simulación v2.6…", "Modo sandbox activo · red externa deshabilitada", "Módulos de demostración listos"]
    },
    {
      label: "Verificando datos ficticios",
      duration: 1700,
      logs: ["Comprobando formato de IMEI (Luhn)… OK", "Validando dominio de correo de prueba… OK", "Clave ficticia verificada localmente · no almacenada"]
    },
    {
      label: "Consultando base de datos de demostración",
      duration: 1800,
      logs: ["Consultando registro local «pra.devices»…", "Coincidencia simulada encontrada", "Recuperando último reporte ficticio"]
    },
    {
      label: "Simulando conexión GPS",
      duration: 2000,
      logs: ["Enlazando constelación de satélites ficticios…", "Señal simulada adquirida", "Calculando triangulación de prueba"]
    },
    {
      label: "Procesando ubicación",
      duration: 1700,
      logs: ["Aplicando filtro de precisión simulado…", "Proyectando coordenadas sobre OpenStreetMap", "Asignando punto fijo de demostración: Huánuco, Perú"]
    },
    {
      label: "Dispositivo localizado",
      duration: 900,
      logs: ["DISPOSITIVO LOCALIZADO (SIMULACIÓN)"]
    }
  ];

  var NETWORKS = ["4G LTE", "4G", "5G NR", "3G HSPA+"];

  function signalFromDbm(dbm) {
    if (dbm >= -75) return 4;
    if (dbm >= -88) return 3;
    if (dbm >= -100) return 2;
    return 1;
  }

  /* Genera un resultado ficticio a partir de los datos del formulario. */
  function buildResult(device, durationMs) {
    var now = Date.now();
    var loc = PRA.DEMO_LOCATION;
    var dbm = U.randInt(-108, -64);
    return {
      id: "SIM-" + now.toString(36).toUpperCase().slice(-6),
      createdAt: now,
      status: "DISPOSITIVO LOCALIZADO (SIMULACIÓN)",
      device: {
        brand: device.brand,
        model: device.model,
        name: device.name,
        imeiMasked: U.maskIMEI(device.imei),
        email: device.email
      },
      location: {
        name: loc.name,
        zone: loc.zone,
        lat: loc.lat,
        lng: loc.lng,
        accuracy: U.randInt(15, 65)
      },
      battery: U.randInt(9, 97),
      signal: {
        bars: signalFromDbm(dbm),
        dbm: dbm,
        network: NETWORKS[U.randInt(0, NETWORKS.length - 1)],
        operator: "RedDemo Móvil (ficticio)"
      },
      lastSeen: now - U.randInt(2, 90) * 60000,
      durationMs: durationMs || 0,
      demo: true
    };
  }

  /* Ejecuta la animación de escaneo en el overlay #simOverlay. */
  function run(device, callbacks) {
    callbacks = callbacks || {};
    var overlay = document.getElementById("simOverlay");
    var box = document.getElementById("simBox");
    var bar = document.getElementById("simProgress");
    var pct = document.getElementById("simPercent");
    var current = document.getElementById("simCurrent");
    var title = document.getElementById("simTitle");
    var stagesEl = document.getElementById("simStages");
    var term = document.getElementById("simTerminal");
    var latEl = document.getElementById("simLat");
    var lngEl = document.getElementById("simLng");
    var satEl = document.getElementById("simSat");
    var cancelBtn = document.getElementById("simCancel");
    var resultsBtn = document.getElementById("simResults");

    var target = PRA.DEMO_LOCATION;
    var total = STAGES.reduce(function (s, st) { return s + st.duration; }, 0);
    var bounds = [];
    var acc = 0;
    STAGES.forEach(function (st) { bounds.push({ start: acc, end: acc + st.duration }); acc += st.duration; });

    var emitted = STAGES.map(function () { return 0; });
    var activeStage = -1;
    var startTime = 0;
    var rafId = 0;
    var finished = false;
    var cancelled = false;
    var result = null;

    // Reinicio visual
    box.classList.remove("is-done", "found-flash");
    title.textContent = "ESCANEO EN CURSO";
    current.textContent = "Preparando…";
    bar.style.width = "0%";
    pct.textContent = "0%";
    latEl.textContent = "--.------";
    lngEl.textContent = "--.------";
    satEl.textContent = "0 / 24";
    term.innerHTML = "";
    resultsBtn.hidden = true;
    cancelBtn.innerHTML = '<span data-icon="x"></span>Cancelar';
    stagesEl.innerHTML = STAGES.map(function (st, i) {
      return '<li><span class="step-mark"><span data-icon="check"></span></span><span><span class="stage-num">0' + (i + 1) + ".</span> " + U.escapeHTML(st.label) + "</span></li>";
    }).join("");
    PRA.renderIcons(overlay);
    overlay.hidden = false;
    document.body.style.overflow = "hidden";

    function log(text, tone) {
      var line = document.createElement("div");
      line.className = "line" + (tone ? " " + tone : "");
      line.innerHTML = '<span class="t">[' + U.formatTime(Date.now()) + "]</span> " + U.escapeHTML(text);
      var cursor = term.querySelector(".cursor");
      if (cursor) cursor.parentNode.removeChild(cursor);
      term.appendChild(line);
      var c = document.createElement("span");
      c.className = "cursor";
      line.appendChild(document.createTextNode(" "));
      line.appendChild(c);
      term.scrollTop = term.scrollHeight;
    }

    function setStage(index) {
      var items = stagesEl.children;
      for (var i = 0; i < items.length; i++) {
        items[i].classList.toggle("done", i < index);
        items[i].classList.toggle("active", i === index);
      }
      current.textContent = (index + 1) + "/6 · " + STAGES[index].label + "…";
    }

    function fmtCoord(v) { return (v >= 0 ? "+" : "") + v.toFixed(6); }

    function frame(now) {
      if (cancelled) return;
      if (!startTime) startTime = now;
      var elapsed = now - startTime;
      var progress = Math.min(1, elapsed / total);

      // Etapa activa
      var idx = 0;
      while (idx < bounds.length - 1 && elapsed >= bounds[idx].end) idx++;
      if (idx !== activeStage) {
        activeStage = idx;
        setStage(idx);
      }

      // Mensajes dinámicos de la etapa
      var st = STAGES[idx];
      var local = Math.min(1, (elapsed - bounds[idx].start) / st.duration);
      var shouldHave = Math.min(st.logs.length, Math.floor(local * st.logs.length) + 1);
      while (emitted[idx] < shouldHave) {
        var isLast = idx === STAGES.length - 1;
        log(st.logs[emitted[idx]], isLast ? "ok" : emitted[idx] === st.logs.length - 1 ? "ok" : "");
        emitted[idx]++;
      }

      // Barra y porcentaje
      bar.style.width = (progress * 100).toFixed(1) + "%";
      pct.textContent = Math.floor(progress * 100) + "%";

      // Coordenadas que convergen al punto de demostración
      if (idx >= 3) {
        var gpsStart = bounds[3].start;
        var gpsEnd = bounds[4].end;
        var conv = Math.min(1, (elapsed - gpsStart) / (gpsEnd - gpsStart));
        var noise = (1 - conv) * 0.6;
        latEl.textContent = fmtCoord(target.lat + (Math.random() - 0.5) * noise);
        lngEl.textContent = fmtCoord(target.lng + (Math.random() - 0.5) * noise);
        satEl.textContent = Math.min(12, 3 + Math.floor(conv * 10)) + " / 24";
      }

      if (progress < 1) {
        rafId = requestAnimationFrame(frame);
      } else {
        complete(Math.round(elapsed));
      }
    }

    function complete(elapsed) {
      finished = true;
      for (var i = 0; i < stagesEl.children.length; i++) {
        stagesEl.children[i].classList.remove("active");
        stagesEl.children[i].classList.add("done");
      }
      latEl.textContent = fmtCoord(target.lat);
      lngEl.textContent = fmtCoord(target.lng);
      satEl.textContent = "12 / 24";
      pct.textContent = "100%";
      bar.style.width = "100%";
      box.classList.add("is-done", "found-flash");
      title.textContent = "DISPOSITIVO LOCALIZADO";
      current.textContent = "Simulación completada · ubicación de demostración asignada.";

      result = buildResult(device, elapsed);
      log("Resultado " + result.id + " guardado en el historial local", "ok");

      resultsBtn.hidden = false;
      cancelBtn.innerHTML = '<span data-icon="refresh"></span>Nueva búsqueda';
      PRA.renderIcons(cancelBtn);
      resultsBtn.focus();

      if (callbacks.onComplete) callbacks.onComplete(result);
    }

    function close() {
      overlay.hidden = true;
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey);
      cancelBtn.removeEventListener("click", onCancel);
      resultsBtn.removeEventListener("click", onResults);
    }

    function onCancel() {
      if (!finished) {
        cancelled = true;
        cancelAnimationFrame(rafId);
        close();
        if (callbacks.onCancel) callbacks.onCancel();
      } else {
        close();
        if (callbacks.onRestart) callbacks.onRestart(result);
      }
    }

    function onResults() {
      if (!result) return;
      if (callbacks.onViewResults) callbacks.onViewResults(result);
    }

    function onKey(e) {
      if (e.key === "Escape") onCancel();
    }

    cancelBtn.addEventListener("click", onCancel);
    resultsBtn.addEventListener("click", onResults);
    document.addEventListener("keydown", onKey);

    log("Solicitud de simulación para «" + device.name + "» (" + device.brand + " " + device.model + ")");
    rafId = requestAnimationFrame(frame);

    return { cancel: onCancel };
  }

  PRA.simulation = { run: run, buildResult: buildResult, stages: STAGES };
})();
