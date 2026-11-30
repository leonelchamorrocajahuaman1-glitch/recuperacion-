/* ==========================================================================
   PHONE RECOVERY AI — recovery.js
   Formulario de recuperación: validación local, vista previa, generación
   de IMEI ficticio y lanzamiento de la simulación. MODO DEMOSTRACIÓN.

   Ningún dato se envía a un servidor. La "contraseña anterior" es una
   clave ficticia (formato DEMO-####) que solo se valida y nunca se guarda.
   ========================================================================== */
(function () {
  "use strict";

  var BRANDS = {
    Samsung: ["Galaxy S24", "Galaxy S23", "Galaxy A55", "Galaxy A15", "Galaxy Z Flip5"],
    Apple: ["iPhone 15", "iPhone 15 Pro", "iPhone 14", "iPhone 13", "iPhone SE"],
    Xiaomi: ["Redmi Note 13", "Redmi 13C", "Xiaomi 14", "Poco X6"],
    Motorola: ["Moto G84", "Moto G54", "Edge 40", "Moto E13"],
    Huawei: ["P60 Pro", "Nova 11", "Y90"],
    Google: ["Pixel 8", "Pixel 8 Pro", "Pixel 7a"],
    OPPO: ["Reno 11", "A79", "Find X7"],
    Honor: ["Magic 6 Lite", "X8b", "90"],
    Otra: []
  };

  var DEMO_DOMAINS = ["demo.pra", "phonerecovery.ai", "example.com"];

  /* Dígito de control Luhn para IMEI */
  function luhnValid(num) {
    var sum = 0;
    for (var i = 0; i < num.length; i++) {
      var d = parseInt(num.charAt(num.length - 1 - i), 10);
      if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
      sum += d;
    }
    return sum % 10 === 0;
  }

  function luhnCheckDigit(partial) {
    for (var c = 0; c <= 9; c++) if (luhnValid(partial + c)) return String(c);
    return "0";
  }

  /* IMEI de prueba: prefijo 00 (reservado a pruebas) + 12 dígitos + control */
  function fakeIMEI() {
    var s = "00";
    for (var i = 0; i < 12; i++) s += Math.floor(Math.random() * 10);
    return s + luhnCheckDigit(s);
  }

  PRA.onReady(function (ctx) {
    if (!ctx.session || document.body.getAttribute("data-page") !== "recovery") return;

    var form = document.getElementById("recoveryForm");
    var f = {
      brand: document.getElementById("brand"),
      model: document.getElementById("model"),
      deviceName: document.getElementById("deviceName"),
      imei: document.getElementById("imei"),
      demoEmail: document.getElementById("demoEmail"),
      demoKey: document.getElementById("demoKey")
    };
    var modelList = document.getElementById("modelList");
    var saveDevice = document.getElementById("saveDevice");
    var imeiCount = document.getElementById("imeiCount");
    var progressText = document.getElementById("formProgressText");
    var searchBtn = document.getElementById("searchBtn");
    var touched = {};
    var prefilledDeviceId = null;

    /* ---------- Opciones de marca ---------- */
    Object.keys(BRANDS).forEach(function (b) {
      var opt = document.createElement("option");
      opt.value = b;
      opt.textContent = b === "Otra" ? "Otra marca" : b;
      f.brand.appendChild(opt);
    });

    function updateModels() {
      var models = BRANDS[f.brand.value] || [];
      modelList.innerHTML = models.map(function (m) { return '<option value="' + PRA.util.escapeHTML(m) + '"></option>'; }).join("");
      f.model.placeholder = models.length ? "Ej.: " + models[0] : "Escribe el modelo";
    }

    /* ---------- Reglas de validación ---------- */
    var rules = {
      brand: function (v) { return v ? "" : "Selecciona una marca."; },
      model: function (v) {
        v = v.trim();
        if (!v) return "Introduce el modelo del teléfono.";
        if (v.length < 2) return "El modelo debe tener al menos 2 caracteres.";
        if (!/^[\p{L}\p{N}\s.+\-()]+$/u.test(v)) return "Usa solo letras, números, espacios y . + - ( ).";
        return "";
      },
      deviceName: function (v) {
        v = v.trim();
        if (!v) return "Introduce un nombre para el dispositivo.";
        if (v.length < 3) return "El nombre debe tener al menos 3 caracteres.";
        if (!/^[\p{L}\p{N}\s.'\-_]+$/u.test(v)) return "Usa solo letras, números, espacios y . ' - _.";
        return "";
      },
      imei: function (v) {
        if (!v) return "Introduce un IMEI ficticio o genera uno.";
        if (!/^\d+$/.test(v)) return "El IMEI solo puede contener dígitos.";
        if (v.length !== 15) return "El IMEI debe tener exactamente 15 dígitos (" + v.length + "/15).";
        if (!luhnValid(v)) return "Dígito de control incorrecto. Pulsa el botón para generar un IMEI de prueba.";
        return "";
      },
      demoEmail: function (v) {
        v = v.trim().toLowerCase();
        if (!v) return "Introduce el correo de demostración.";
        if (!/^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/.test(v)) return "Formato de correo no válido.";
        var domain = v.split("@")[1];
        if (DEMO_DOMAINS.indexOf(domain) === -1) return "Usa un dominio de prueba: @demo.pra, @phonerecovery.ai o @example.com.";
        return "";
      },
      demoKey: function (v) {
        if (!v) return "Introduce la clave ficticia de prueba.";
        if (!/^DEMO-\d{4,8}$/.test(v)) return "Formato requerido: DEMO- seguido de 4 a 8 dígitos (ej.: DEMO-1234).";
        return "";
      }
    };

    function validateField(name, show) {
      var input = f[name];
      var msg = rules[name](input.value);
      var field = input.closest(".field");
      if (show) {
        field.classList.toggle("is-invalid", !!msg);
        field.classList.toggle("is-valid", !msg);
        field.querySelector(".field-error span:last-child").textContent = msg;
        input.setAttribute("aria-invalid", msg ? "true" : "false");
      }
      var check = document.querySelector('[data-check="' + name + '"]');
      if (check) check.classList.toggle("ok", !msg);
      return !msg;
    }

    function updateSummary() {
      var valid = Object.keys(rules).filter(function (k) { return validateField(k, !!touched[k]); }).length;
      progressText.textContent = valid + " de 6 campos válidos";
      progressText.className = valid === 6 ? "text-ok" : "text-muted";
      return valid;
    }

    function updatePreview() {
      document.getElementById("pvName").textContent = f.deviceName.value.trim() || "SIN NOMBRE";
      document.getElementById("pvModel").textContent = (f.brand.value || "Marca") + " · " + (f.model.value.trim() || "Modelo");
      var imei = f.imei.value;
      document.getElementById("pvImei").textContent = "IMEI " + (imei ? PRA.util.maskIMEI(imei) : "···············");
      imeiCount.textContent = imei.length + "/15";
    }

    function onChange(name) {
      return function () {
        if (name === "imei") {
          var clean = f.imei.value.replace(/\D/g, "").slice(0, 15);
          if (clean !== f.imei.value) f.imei.value = clean;
        }
        if (name === "demoKey") {
          var up = f.demoKey.value.toUpperCase().replace(/\s/g, "");
          if (up !== f.demoKey.value) f.demoKey.value = up;
        }
        if (name === "brand") { updateModels(); touched.brand = true; }
        updatePreview();
        updateSummary();
      };
    }

    Object.keys(f).forEach(function (name) {
      var evt = f[name].tagName === "SELECT" ? "change" : "input";
      f[name].addEventListener(evt, onChange(name));
      f[name].addEventListener("blur", function () {
        if (f[name].value) { touched[name] = true; validateField(name, true); }
      });
    });

    /* ---------- Botones auxiliares ---------- */
    document.getElementById("genImei").addEventListener("click", function () {
      f.imei.value = fakeIMEI();
      touched.imei = true;
      updatePreview();
      updateSummary();
      PRA.toast("IMEI de prueba generado: " + f.imei.value, "info", "IMEI ficticio");
    });

    var toggleKey = document.getElementById("toggleKey");
    toggleKey.addEventListener("click", function () {
      var show = f.demoKey.type === "password";
      f.demoKey.type = show ? "text" : "password";
      toggleKey.setAttribute("aria-label", show ? "Ocultar clave" : "Mostrar clave");
      PRA.setIcon(toggleKey.querySelector("[data-icon]"), show ? "eye-off" : "eye");
    });

    function fillValues(v) {
      f.brand.value = v.brand;
      updateModels();
      f.model.value = v.model;
      f.deviceName.value = v.name;
      f.imei.value = v.imei;
      f.demoEmail.value = v.email;
      f.demoKey.value = v.key || "";
      Object.keys(f).forEach(function (k) { touched[k] = !!f[k].value; });
      updatePreview();
      updateSummary();
    }

    document.getElementById("fillSample").addEventListener("click", function () {
      var samples = [
        { brand: "Samsung", model: "Galaxy A55", name: "Teléfono de Prueba", email: "estudiante@demo.pra" },
        { brand: "Apple", model: "iPhone 14", name: "iPhone Aula 2", email: "docente@example.com" },
        { brand: "Motorola", model: "Moto G84", name: "Moto Laboratorio", email: "lab@phonerecovery.ai" },
        { brand: "Google", model: "Pixel 8", name: "Pixel Demo", email: "pixel@demo.pra" }
      ];
      var s = samples[PRA.util.randInt(0, samples.length - 1)];
      s.imei = fakeIMEI();
      s.key = "DEMO-" + PRA.util.randInt(1000, 99999);
      prefilledDeviceId = null;
      fillValues(s);
      PRA.toast("Formulario completado con datos ficticios de ejemplo.", "info", "Datos de demostración");
    });

    function clearForm() {
      form.reset();
      saveDevice.checked = true;
      touched = {};
      prefilledDeviceId = null;
      updateModels();
      form.querySelectorAll(".field").forEach(function (fl) { fl.classList.remove("is-invalid", "is-valid"); });
      Object.keys(f).forEach(function (k) { f[k].removeAttribute("aria-invalid"); });
      updatePreview();
      updateSummary();
    }

    document.getElementById("clearForm").addEventListener("click", function () {
      clearForm();
      PRA.toast("Se limpiaron todos los campos.", "info", "Formulario");
      f.brand.focus();
    });

    /* ---------- Prerelleno desde el panel (?device=ID) ---------- */
    var deviceId = PRA.util.qs("device");
    if (deviceId) {
      var dev = PRA.data.getDevices().filter(function (d) { return d.id === deviceId; })[0];
      if (dev) {
        prefilledDeviceId = dev.id;
        fillValues({ brand: BRANDS[dev.brand] ? dev.brand : "Otra", model: dev.model, name: dev.name, imei: dev.imei, email: dev.email, key: "" });
        touched.demoKey = false;
        updateSummary();
        saveDevice.checked = false;
        PRA.toast("Datos de «" + dev.name + "» cargados. Introduce la clave ficticia para continuar.", "info", "Dispositivo registrado");
        setTimeout(function () { f.demoKey.focus(); }, 400);
      } else {
        PRA.toast("El dispositivo solicitado ya no existe en el registro.", "warn");
      }
    }

    /* ---------- Envío: validar y lanzar la simulación ---------- */
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      Object.keys(f).forEach(function (k) { touched[k] = true; });
      var valid = updateSummary();
      if (valid < 6) {
        var firstBad = Object.keys(f).filter(function (k) { return !validateField(k, true); })[0];
        if (firstBad) f[firstBad].focus();
        form.classList.remove("shake");
        void form.offsetWidth;
        form.classList.add("shake");
        PRA.toast("Revisa los " + (6 - valid) + " campo(s) marcados en rojo.", "error");
        return;
      }

      var device = {
        brand: f.brand.value,
        model: f.model.value.trim(),
        name: f.deviceName.value.trim(),
        imei: f.imei.value,
        email: f.demoEmail.value.trim().toLowerCase()
        // La clave ficticia NO se incluye ni se guarda.
      };

      // Se descarta la clave ficticia en cuanto se valida.
      f.demoKey.value = "";
      touched.demoKey = false;
      searchBtn.disabled = true;

      PRA.data.addActivity("Simulación iniciada para " + device.name + " (" + device.brand + " " + device.model + ")", "info");

      PRA.simulation.run(device, {
        onComplete: function (result) {
          PRA.data.addHistory(result);
          registerDevice(device);
          PRA.data.addActivity("Simulación " + result.id + " completada · " + device.name + " localizado (demo)", "ok");
          PRA.toast("Ubicación de demostración asignada a «" + device.name + "».", "success", "Dispositivo localizado (simulación)");
        },
        onCancel: function () {
          searchBtn.disabled = false;
          PRA.data.addActivity("Simulación cancelada por el operador", "warn");
          PRA.toast("La simulación se canceló. Los datos del formulario se conservan (salvo la clave ficticia).", "warn", "Simulación cancelada");
          updateSummary();
          f.demoKey.focus();
        },
        onRestart: function () {
          searchBtn.disabled = false;
          clearForm();
          window.scrollTo({ top: 0, behavior: "smooth" });
          PRA.toast("Formulario listo para una nueva búsqueda.", "info", "Nueva búsqueda");
        },
        onViewResults: function (result) {
          PRA.go("results.html?id=" + encodeURIComponent(result.id));
        }
      });
    });

    function registerDevice(device) {
      var devices = PRA.data.getDevices();
      var existing = devices.filter(function (d) {
        return d.id === prefilledDeviceId || d.imei === device.imei;
      })[0];
      if (existing) {
        existing.lastStatus = "Localizado";
        existing.name = device.name;
        existing.model = device.model;
        existing.brand = device.brand;
        existing.email = device.email;
        PRA.data.saveDevices(devices);
        return;
      }
      if (!saveDevice.checked) return;
      devices.unshift({
        id: PRA.util.uid("DEV"),
        brand: device.brand,
        model: device.model,
        name: device.name,
        imei: device.imei,
        email: device.email,
        createdAt: Date.now(),
        lastStatus: "Localizado"
      });
      PRA.data.saveDevices(devices);
      PRA.data.addActivity("Dispositivo registrado en el panel: " + device.name, "info");
    }

    updateModels();
    updatePreview();
    updateSummary();
  });

  // Exportado para pruebas manuales en consola
  PRA.imei = { luhnValid: luhnValid, fake: fakeIMEI };
})();
