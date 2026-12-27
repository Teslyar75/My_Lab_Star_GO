(() => {
  const MAX_POINTS = 180;
  let currentLogSource = "all";
  let logsOpen = false;
  let lastLogID = 0;
  let latestPoints = [];

  const el = {
    radios: Array.from(document.querySelectorAll('input[name="dbMode"]')),
    webModeRadios: Array.from(document.querySelectorAll('input[name="webMode"]')),
    serverStatus: document.getElementById("serverStatus"),
    webCard: document.getElementById("webCard"),
    webBadge: document.getElementById("webBadge"),
    webStatus: document.getElementById("webStatus"),
    webOpenBtn: document.getElementById("webOpenBtn"),
    mobileCard: document.getElementById("mobileCard"),
    mobileBadge: document.getElementById("mobileBadge"),
    mobileStatus: document.getElementById("mobileStatus"),
    mobileQrCard: document.getElementById("mobileQrCard"),
    mobileQrImg: document.getElementById("mobileQrImg"),
    mobileQrUrl: document.getElementById("mobileQrUrl"),
    mobileQrCopyBtn: document.getElementById("mobileQrCopyBtn"),
    mobileQrLan: document.getElementById("mobileQrLan"),
    pcSummary: document.getElementById("pcSummary"),
    logsToggleBtn: document.getElementById("logsToggleBtn"),
    stopAllBtn: document.getElementById("stopAllBtn"),
    cpuPcVal: document.getElementById("cpuPcVal"),
    cpuSrvVal: document.getElementById("cpuSrvVal"),
    cpuAppVal: document.getElementById("cpuAppVal"),
    ramPcVal: document.getElementById("ramPcVal"),
    ramSrvVal: document.getElementById("ramSrvVal"),
    ramAppVal: document.getElementById("ramAppVal"),
    cpuChart: document.getElementById("cpuChart"),
    ramChart: document.getElementById("ramChart"),
    logDrawer: document.getElementById("logDrawer"),
    logBody: document.getElementById("logBody"),
    logTabs: Array.from(document.querySelectorAll(".log-tab")),
    clearLogsBtn: document.getElementById("clearLogsBtn"),
    closeLogsBtn: document.getElementById("closeLogsBtn"),
  };

  async function api(method, path, body) {
    const opts = { method, headers: {} };
    if (body !== undefined) {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(path, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || "Ошибка запроса");
    }
    return data;
  }

  function applyStatus(st) {
    const serverBusy = st.server.state === "running" || st.server.state === "starting";
    el.radios.forEach((r) => {
      r.checked = r.value === st.dbMode;
      r.disabled = serverBusy;
      const label = r.closest(".radio-option");
      if (label) label.classList.toggle("disabled", serverBusy);
    });

    // Server status text
    el.serverStatus.className = "status-line";
    if (st.server.state === "running") {
      el.serverStatus.textContent = "Запущен на " + (st.server.url || "http://localhost:8080");
      el.serverStatus.classList.add("ok");
    } else if (st.server.state === "starting") {
      el.serverStatus.textContent = st.server.message || "Запускается...";
      el.serverStatus.classList.add("warn");
    } else if (st.server.state === "error") {
      el.serverStatus.textContent = st.server.error || "Ошибка запуска сервера";
      el.serverStatus.classList.add("err");
    } else {
      el.serverStatus.textContent = "Не запущен — поднимется вместе с приложением";
    }

    // Web mode switch (locked while the web app is running or starting)
    const webBusy = st.web.state === "running" || st.web.state === "starting";
    el.webModeRadios.forEach((r) => {
      r.checked = r.value === (st.webMode || "dist");
      r.disabled = webBusy;
      const label = r.closest(".web-mode-option");
      if (label) label.classList.toggle("disabled", webBusy);
    });

    // Web card
    applyCardState(el.webCard, el.webBadge, el.webStatus, st.web, "web");
    el.webOpenBtn.classList.toggle("hidden", st.web.state !== "running");

    // Mobile card
    applyCardState(el.mobileCard, el.mobileBadge, el.mobileStatus, st.mobile, "mobile");
    updateMobileQr(st);

    // Stop all button
    const anyActive =
      serverBusy ||
      st.web.state === "running" ||
      st.web.state === "starting" ||
      st.mobile.state === "running" ||
      st.mobile.state === "starting";
    el.stopAllBtn.disabled = !anyActive;
  }

  let shownQrUrl = "";

  function updateMobileQr(st) {
    const mob = st.mobile || {};
    const url = mob.state === "running" && mob.url ? mob.url : "";
    if (!url) {
      el.mobileQrCard.classList.add("hidden");
      if (shownQrUrl) {
        shownQrUrl = "";
        el.mobileQrImg.removeAttribute("src");
      }
      return;
    }
    if (url !== shownQrUrl) {
      shownQrUrl = url;
      el.mobileQrImg.src = "/api/mobile/qr?u=" + encodeURIComponent(url);
      el.mobileQrUrl.textContent = url;
    }
    el.mobileQrLan.textContent = st.lanApiUrl ? st.lanApiUrl : "";
    el.mobileQrCard.classList.remove("hidden");
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise((resolve, reject) => {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy") ? resolve() : reject(new Error("copy failed"));
      } catch (e) {
        reject(e);
      } finally {
        document.body.removeChild(ta);
      }
    });
  }

  el.mobileQrCopyBtn.addEventListener("click", () => {
    if (!shownQrUrl) return;
    copyText(shownQrUrl)
      .then(() => {
        el.mobileQrCopyBtn.textContent = "Скопировано";
      })
      .catch(() => {
        el.mobileQrCopyBtn.textContent = "Не удалось";
      })
      .finally(() => {
        setTimeout(() => {
          el.mobileQrCopyBtn.textContent = "Копировать";
        }, 1500);
      });
  });

  function applyCardState(card, badge, statusEl, svc, kind) {
    card.classList.remove("starting", "running", "error");
    statusEl.className = "status-line";
    badge.textContent = "";

    if (svc.state === "running") {
      card.classList.add("running");
      badge.textContent = "Остановить";
      statusEl.classList.add("ok");
      if (kind === "web") {
        statusEl.textContent = svc.message || "Запущено — " + (svc.url || "http://localhost:5173");
      } else {
        statusEl.textContent = svc.url ? "Запущено (Expo) — " + svc.url : "Запущено (Expo)";
      }
    } else if (svc.state === "starting") {
      card.classList.add("starting");
      badge.textContent = "Остановить";
      statusEl.classList.add("warn");
      statusEl.textContent = svc.message || "Запускается...";
    } else if (svc.state === "error") {
      card.classList.add("error");
      statusEl.classList.add("err");
      statusEl.textContent = svc.error || "Ошибка запуска";
    } else {
      statusEl.textContent = "Не запущено";
    }
  }

  function applyMetrics(data) {
    const points = Array.isArray(data.points) ? data.points : [];
    latestPoints = points;
    const latest = data.latest || (points.length ? points[points.length - 1] : null);

    if (latest) {
      const cpuPc = Math.round(latest.systemCpu || 0);
      const cpuSrv = Math.round(latest.serverCpu || 0);
      const cpuApp = Math.round(latest.appsCpu || 0);
      el.cpuPcVal.textContent = cpuPc + "%";
      el.cpuSrvVal.textContent = cpuSrv + "%";
      el.cpuAppVal.textContent = cpuApp + "%";

      const ramPc = (latest.systemRamGb || 0).toFixed(1);
      const ramSrv = (latest.serverRamGb || 0).toFixed(1);
      const ramApp = (latest.appsRamGb || 0).toFixed(1);
      const freeRam = (latest.freeRamGb || 0).toFixed(1);
      const totalRam = (latest.totalRamGb || 0).toFixed(1);

      el.ramPcVal.textContent = ramPc + " ГБ";
      el.ramSrvVal.textContent = ramSrv + " ГБ";
      el.ramAppVal.textContent = ramApp + " ГБ";

      el.pcSummary.textContent =
        "Компьютер: процессор " +
        cpuPc +
        "%, свободно " +
        freeRam +
        " из " +
        totalRam +
        " ГБ памяти";
    }

    drawCharts(points);
  }

  function drawCharts(points) {
    drawLineChart(el.cpuChart, points, {
      maxY: 100,
      ticks: [0, 50, 100],
      series: [
        { key: "systemCpu", color: "#3b82f6" },
        { key: "serverCpu", color: "#e06c4b" },
        { key: "appsCpu", color: "#34d399" },
      ],
    });

    const totalRam = points.length ? points[points.length - 1].totalRamGb || 8 : 8;
    const maxRam = niceRamMax(totalRam);
    const step = maxRam <= 8 ? 2 : maxRam <= 16 ? 4 : maxRam <= 32 ? 8 : Math.ceil(maxRam / 4);
    const ramTicks = [];
    for (let v = 0; v <= maxRam; v += step) {
      ramTicks.push(v);
    }

    drawLineChart(el.ramChart, points, {
      maxY: maxRam,
      ticks: ramTicks,
      series: [
        { key: "systemRamGb", color: "#3b82f6" },
        { key: "serverRamGb", color: "#e06c4b" },
        { key: "appsRamGb", color: "#34d399" },
      ],
    });
  }

  function niceRamMax(total) {
    if (total <= 6) return 6;
    if (total <= 8) return 8;
    if (total <= 12) return 12;
    if (total <= 16) return 16;
    if (total <= 32) return 32;
    return Math.ceil(total / 8) * 8;
  }

  function drawLineChart(canvas, points, cfg) {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    const w = Math.round(rect.width * dpr);
    const h = Math.round(rect.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, rect.width, rect.height);

    const padLeft = 32;
    const padRight = 6;
    const padTop = 8;
    const padBottom = 22;
    const plotW = rect.width - padLeft - padRight;
    const plotH = rect.height - padTop - padBottom;

    // Horizontal grid & Y-axis labels
    ctx.font = '11.5px "Segoe UI", sans-serif';
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";

    for (const tick of cfg.ticks) {
      const ratio = tick / cfg.maxY;
      const y = padTop + plotH * (1 - ratio);

      ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padLeft, Math.round(y) + 0.5);
      ctx.lineTo(padLeft + plotW, Math.round(y) + 0.5);
      ctx.stroke();

      ctx.fillStyle = "#7b8fa3";
      ctx.fillText(String(tick), padLeft - 8, y);
    }

    // X-axis labels
    ctx.fillStyle = "#7b8fa3";
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    ctx.fillText("3 мин назад", padLeft, padTop + plotH + 6);
    ctx.textAlign = "right";
    ctx.fillText("сейчас", padLeft + plotW, padTop + plotH + 6);

    // Plot series right-aligned to "сейчас"
    const count = points.length;
    if (count > 0) {
      const offsetSlots = Math.max(0, MAX_POINTS - count);
      for (const s of cfg.series) {
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 1.8;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.beginPath();

        for (let i = 0; i < count; i++) {
          const slot = offsetSlots + i;
          const x = padLeft + (slot / (MAX_POINTS - 1)) * plotW;
          const rawVal = Number(points[i][s.key] || 0);
          const clamped = Math.max(0, Math.min(cfg.maxY, rawVal));
          const y = padTop + plotH * (1 - clamped / cfg.maxY);
          if (i === 0) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
        }
        if (count === 1) {
          // Draw a short visible segment for the very first point
          const rawVal = Number(points[0][s.key] || 0);
          const clamped = Math.max(0, Math.min(cfg.maxY, rawVal));
          const y = padTop + plotH * (1 - clamped / cfg.maxY);
          ctx.moveTo(padLeft + plotW - 4, y);
          ctx.lineTo(padLeft + plotW, y);
        }
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  function renderLogs(entries) {
    if (!entries || entries.length === 0) {
      el.logBody.innerHTML = '<div class="log-empty">Пока нет записей...</div>';
      lastLogID = 0;
      return;
    }
    const newestID = entries[entries.length - 1].id;
    if (newestID === lastLogID && el.logBody.childElementCount === entries.length) {
      return;
    }
    const nearBottom =
      el.logBody.scrollHeight - el.logBody.scrollTop - el.logBody.clientHeight < 48;

    const frag = document.createDocumentFragment();
    for (const item of entries) {
      const div = document.createElement("div");
      div.className = "log-line";

      const t = document.createElement("span");
      t.className = "log-time";
      t.textContent = item.time;

      const s = document.createElement("span");
      s.className = "log-src " + item.source;
      s.textContent =
        item.source === "server"
          ? "[Сервер]"
          : item.source === "web"
          ? "[Веб]"
          : "[Мобильное]";

      const msg = document.createElement("span");
      msg.textContent = item.text;

      div.appendChild(t);
      div.appendChild(s);
      div.appendChild(msg);
      frag.appendChild(div);
    }
    el.logBody.innerHTML = "";
    el.logBody.appendChild(frag);
    lastLogID = newestID;

    if (nearBottom) {
      el.logBody.scrollTop = el.logBody.scrollHeight;
    }
  }

  async function poll() {
    try {
      const [status, metrics] = await Promise.all([
        api("GET", "/api/status"),
        api("GET", "/api/metrics"),
      ]);
      applyStatus(status);
      applyMetrics(metrics);

      if (logsOpen) {
        const logs = await api("GET", "/api/logs?source=" + encodeURIComponent(currentLogSource));
        renderLogs(logs.entries);
      }
    } catch (err) {
      console.error("poll error:", err);
    }
  }

  // Event listeners
  el.radios.forEach((r) => {
    r.addEventListener("change", async () => {
      if (!r.checked) return;
      try {
        const st = await api("POST", "/api/db-mode", { mode: r.value });
        applyStatus(st);
      } catch (err) {
        el.serverStatus.textContent = err.message;
        el.serverStatus.className = "status-line err";
        poll();
      }
    });
  });

  el.webCard.addEventListener("click", async () => {
    try {
      const res = await api("POST", "/api/app/web/toggle");
      if (res.status) applyStatus(res.status);
    } catch (err) {
      el.webStatus.textContent = err.message;
      el.webStatus.className = "status-line err";
    }
  });

  el.mobileCard.addEventListener("click", async () => {
    try {
      const res = await api("POST", "/api/app/mobile/toggle");
      if (res.status) applyStatus(res.status);
    } catch (err) {
      el.mobileStatus.textContent = err.message;
      el.mobileStatus.className = "status-line err";
    }
  });

  el.webModeRadios.forEach((radio) => {
    radio.addEventListener("change", async () => {
      if (!radio.checked) return;
      try {
        const st = await api("POST", "/api/web-mode", { mode: radio.value });
        applyStatus(st);
      } catch (err) {
        el.webStatus.textContent = err.message;
        el.webStatus.className = "status-line err";
        poll();
      }
    });
  });

  el.webOpenBtn.addEventListener("click", async (e) => {
    e.stopPropagation();
    try {
      await api("POST", "/api/app/web/open");
    } catch (_) {}
  });

  el.stopAllBtn.addEventListener("click", async () => {
    try {
      const st = await api("POST", "/api/stop-all");
      applyStatus(st);
    } catch (_) {}
  });

  function setLogsOpen(open) {
    logsOpen = open;
    el.logDrawer.classList.toggle("hidden", !open);
    el.logsToggleBtn.classList.toggle("active", open);
    if (open) {
      lastLogID = 0;
      api("GET", "/api/logs?source=" + encodeURIComponent(currentLogSource))
        .then((logs) => {
          renderLogs(logs.entries);
          el.logBody.scrollTop = el.logBody.scrollHeight;
        })
        .catch(() => {});
    }
  }

  el.logsToggleBtn.addEventListener("click", () => setLogsOpen(!logsOpen));
  el.closeLogsBtn.addEventListener("click", () => setLogsOpen(false));

  el.logTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      currentLogSource = tab.dataset.source || "all";
      el.logTabs.forEach((t) => t.classList.toggle("active", t === tab));
      lastLogID = 0;
      api("GET", "/api/logs?source=" + encodeURIComponent(currentLogSource))
        .then((logs) => {
          renderLogs(logs.entries);
          el.logBody.scrollTop = el.logBody.scrollHeight;
        })
        .catch(() => {});
    });
  });

  el.clearLogsBtn.addEventListener("click", async () => {
    try {
      await api("POST", "/api/logs/clear?source=" + encodeURIComponent(currentLogSource));
      lastLogID = 0;
      renderLogs([]);
    } catch (_) {}
  });

  window.addEventListener("resize", () => {
    drawCharts(latestPoints);
  });

  poll();
  setInterval(poll, 1000);
})();
