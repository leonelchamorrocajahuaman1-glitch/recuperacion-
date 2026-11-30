/* ==========================================================================
   PHONE RECOVERY AI — db.js
   Capa de base de datos: sincroniza dispositivos, simulaciones y actividad
   con Supabase (API REST de PostgreSQL) usando fetch, sin librerías.

   - localStorage actúa como caché: la interfaz se pinta al instante y se
     actualiza cuando llegan los datos de la base de datos.
   - Si no hay conexión, las escrituras quedan en una cola local y se envían
     en la siguiente sincronización.
   - NUNCA se envían contraseñas: las tablas no tienen columnas para ellas.
   ========================================================================== */
(function () {
  "use strict";

  if (!window.PRA) return;

  var CFG = window.PRA_CONFIG || {};
  var enabled = !!(CFG.supabaseUrl && CFG.supabaseKey);
  var BASE = enabled ? CFG.supabaseUrl.replace(/\/+$/, "") + "/rest/v1/" : "";
  var QUEUE_KEY = "pra.dbqueue";
  var store = PRA.store;

  var status = enabled ? "connecting" : "disabled";
  var lastError = "";
  var warned = false;
  var firstSync = null;
  var resolveFirst;
  firstSync = new Promise(function (r) { resolveFirst = r; });
  if (!enabled) resolveFirst(false);

  function setStatus(s, err) {
    status = s;
    lastError = err || "";
    document.dispatchEvent(new CustomEvent("pra:dbstatus", { detail: { status: s, error: lastError } }));
  }

  /* ---------- Petición HTTP a la API REST ---------- */
  function request(method, path, body, prefer) {
    var headers = { apikey: CFG.supabaseKey, Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (prefer) headers.Prefer = prefer;
    return fetch(BASE + path, {
      method: method,
      headers: headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: "no-store",
      keepalive: method !== "GET" // termina aunque se cambie de página
    }).then(function (res) {
      if (!res.ok) {
        return res.text().then(function (t) {
          var e = new Error("HTTP " + res.status + ": " + t.slice(0, 200));
          e.httpStatus = res.status;
          throw e;
        });
      }
      if (res.status === 204) return null;
      return res.text().then(function (t) { return t ? JSON.parse(t) : null; });
    });
  }

  /* ---------- Conversión fila <-> objeto local ---------- */
  function iso(ts) { return new Date(ts || Date.now()).toISOString(); }
  function ms(v) { var t = Date.parse(v); return isNaN(t) ? Date.now() : t; }

  var map = {
    deviceToRow: function (d) {
      return {
        id: d.id, brand: d.brand, model: d.model, name: d.name, imei: d.imei,
        email: String(d.email).toLowerCase(), last_status: d.lastStatus || "Protegido", created_at: iso(d.createdAt)
      };
    },
    deviceFromRow: function (r) {
      return {
        id: r.id, brand: r.brand, model: r.model, name: r.name, imei: r.imei,
        email: r.email, lastStatus: r.last_status, createdAt: ms(r.created_at)
      };
    },
    simToRow: function (h) {
      return {
        id: h.id, status: h.status, brand: h.device.brand, model: h.device.model, device_name: h.device.name,
        imei_masked: h.device.imeiMasked, email: String(h.device.email).toLowerCase(),
        location_name: h.location.name, zone: h.location.zone, lat: h.location.lat, lng: h.location.lng,
        accuracy_m: h.location.accuracy, battery: h.battery, signal_bars: h.signal.bars, signal_dbm: h.signal.dbm,
        network: h.signal.network, operator: h.signal.operator, last_seen: iso(h.lastSeen),
        duration_ms: Math.round(h.durationMs || 0), created_at: iso(h.createdAt)
      };
    },
    simFromRow: function (r) {
      return {
        id: r.id,
        createdAt: ms(r.created_at),
        status: r.status,
        device: { brand: r.brand, model: r.model, name: r.device_name, imeiMasked: r.imei_masked, email: r.email },
        location: { name: r.location_name, zone: r.zone, lat: r.lat, lng: r.lng, accuracy: r.accuracy_m },
        battery: r.battery,
        signal: { bars: r.signal_bars, dbm: r.signal_dbm, network: r.network, operator: r.operator },
        lastSeen: ms(r.last_seen),
        durationMs: r.duration_ms,
        demo: true
      };
    },
    activityToRow: function (a) {
      return { id: a.id, text: String(a.text).slice(0, 200), tone: a.tone || "info", created_at: iso(a.at) };
    },
    activityFromRow: function (r) {
      return { id: r.id, text: r.text, tone: r.tone, at: ms(r.created_at) };
    }
  };

  /* ---------- Cola de escrituras pendientes ---------- */
  function getQueue() { return store.get(QUEUE_KEY, []); }
  function setQueue(q) { store.set(QUEUE_KEY, q.slice(-200)); }

  function exec(op) {
    return request(op.method, op.path, op.body, op.prefer);
  }

  /* Envía una operación; si falla por red se encola para reintentar. */
  function send(op) {
    if (!enabled) return Promise.resolve(false);
    if (getQueue().length) {
      // Mantener el orden: si hay pendientes, encolar y vaciar la cola.
      setQueue(getQueue().concat([op]));
      return flush();
    }
    return exec(op).then(function () {
      if (status !== "online") setStatus("online");
      return true;
    }, function (err) { return handleError(op, err); });
  }

  function handleError(op, err) {
    if (err.httpStatus && err.httpStatus >= 400 && err.httpStatus < 500) {
      // Datos rechazados por la base de datos (validación): no reintentar.
      console.warn("[PRA db] Operación rechazada:", op.method, op.path, err.message);
      PRA.toast("La base de datos rechazó un registro (datos no válidos). Se conserva solo en este navegador.", "warn", "Base de datos");
      return false;
    }
    setQueue(getQueue().concat([op]));
    setStatus("offline", err.message);
    if (!warned) {
      warned = true;
      PRA.toast("Sin conexión con la base de datos. Los cambios se guardan en este navegador y se enviarán al reconectar.", "warn", "Modo sin conexión");
    }
    return false;
  }

  var flushing = null;
  function flush() {
    if (!enabled) return Promise.resolve(true);
    if (flushing) return flushing;
    flushing = (function next() {
      var q = getQueue();
      if (!q.length) return Promise.resolve(true);
      return exec(q[0]).then(function () {
        setQueue(getQueue().slice(1));
        return next();
      }, function (err) {
        if (err.httpStatus && err.httpStatus >= 400 && err.httpStatus < 500) {
          console.warn("[PRA db] Operación descartada:", q[0].method, q[0].path, err.message);
          setQueue(getQueue().slice(1));
          return next();
        }
        setStatus("offline", err.message);
        return false;
      });
    })().then(function (r) { flushing = null; return r; }, function () { flushing = null; return false; });
    return flushing;
  }

  /* ---------- Lectura completa (base de datos -> caché local) ---------- */
  var pulling = null;
  function pull() {
    if (!enabled) return Promise.resolve(false);
    if (pulling) return pulling;
    if (status !== "online") setStatus("connecting");
    pulling = flush().then(function (flushed) {
      if (flushed === false) throw new Error("cola pendiente");
      return Promise.all([
        request("GET", "pra_devices?select=*&order=created_at.desc&limit=100"),
        request("GET", "pra_simulations?select=*&order=created_at.desc&limit=50"),
        request("GET", "pra_activity?select=*&order=created_at.desc&limit=60")
      ]);
    }).then(function (res) {
      store.set("pra.devices", (res[0] || []).map(map.deviceFromRow));
      store.set("pra.history", (res[1] || []).map(map.simFromRow));
      store.set("pra.activity", (res[2] || []).map(map.activityFromRow));
      store.set("pra.seeded", true);
      store.set("pra.lastSync", Date.now());
      warned = false;
      setStatus("online");
      document.dispatchEvent(new CustomEvent("pra:synced"));
      resolveFirst(true);
      return true;
    }).catch(function (err) {
      setStatus("offline", err.message);
      if (!warned) {
        warned = true;
        PRA.toast("No se pudo conectar con la base de datos. Se muestran los datos guardados en este navegador.", "warn", "Modo sin conexión");
      }
      resolveFirst(false);
      return false;
    }).then(function (r) { pulling = null; return r; });
    return pulling;
  }

  /* ---------- Operaciones de escritura ---------- */
  var UPSERT = "resolution=merge-duplicates,return=minimal";
  var INSERT_ONCE = "resolution=ignore-duplicates,return=minimal";
  function enc(v) { return encodeURIComponent(v); }

  var api = {
    upsertDevices: function (list) {
      if (!list.length) return Promise.resolve(true);
      return send({ method: "POST", path: "pra_devices?on_conflict=id", body: list.map(map.deviceToRow), prefer: UPSERT });
    },
    deleteDevice: function (id) {
      return send({ method: "DELETE", path: "pra_devices?id=eq." + enc(id), prefer: "return=minimal" });
    },
    insertSimulation: function (h) {
      return send({ method: "POST", path: "pra_simulations?on_conflict=id", body: [map.simToRow(h)], prefer: INSERT_ONCE });
    },
    deleteSimulation: function (id) {
      return send({ method: "DELETE", path: "pra_simulations?id=eq." + enc(id), prefer: "return=minimal" });
    },
    clearSimulations: function () {
      return send({ method: "DELETE", path: "pra_simulations?id=not.is.null", prefer: "return=minimal" });
    },
    insertActivity: function (a) {
      return send({ method: "POST", path: "pra_activity?on_conflict=id", body: [map.activityToRow(a)], prefer: INSERT_ONCE });
    },
    clearActivity: function () {
      return send({ method: "DELETE", path: "pra_activity?id=not.is.null", prefer: "return=minimal" });
    },
    /* Reemplaza todo por los datos de demostración */
    resetDemo: function (devices, history, activity) {
      return Promise.all([
        send({ method: "DELETE", path: "pra_devices?id=not.is.null", prefer: "return=minimal" }),
        send({ method: "DELETE", path: "pra_simulations?id=not.is.null", prefer: "return=minimal" }),
        send({ method: "DELETE", path: "pra_activity?id=not.is.null", prefer: "return=minimal" })
      ]).then(function () {
        return Promise.all([
          send({ method: "POST", path: "pra_devices?on_conflict=id", body: devices.map(map.deviceToRow), prefer: UPSERT }),
          send({ method: "POST", path: "pra_simulations?on_conflict=id", body: history.map(map.simToRow), prefer: INSERT_ONCE }),
          send({ method: "POST", path: "pra_activity?on_conflict=id", body: activity.map(map.activityToRow), prefer: INSERT_ONCE })
        ]);
      });
    }
  };

  window.addEventListener("online", function () { if (enabled) pull(); });

  PRA.db = {
    enabled: enabled,
    status: function () { return status; },
    lastError: function () { return lastError; },
    pending: function () { return getQueue().length; },
    pull: pull,
    flush: flush,
    whenSynced: function () { return firstSync; },
    api: api,
    host: enabled ? CFG.supabaseUrl.replace(/^https?:\/\//, "") : ""
  };
})();
