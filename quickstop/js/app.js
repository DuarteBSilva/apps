import { render, bindEvents, toast } from "./ui.js";

window.QS_VERSION = "1.0.0";

bindEvents();
render();

// ---------- Service worker (offline + atualizações) ----------
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", async () => {
    try {
      const reg = await navigator.serviceWorker.register("./sw.js");
      const offerUpdate = (worker) =>
        toast("Nova versão disponível", {
          label: "Atualizar",
          sticky: true,
          onClick: () => worker.postMessage("skipWaiting"),
        });
      if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const w = reg.installing;
        w?.addEventListener("statechange", () => {
          if (w.state === "installed" && navigator.serviceWorker.controller) offerUpdate(w);
        });
      });
      let reloading = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (reloading) return;
        reloading = true;
        location.reload();
      });
    } catch (e) {
      console.warn("[QuickStop] Service worker não registado", e);
    }
  });
}

// ---------- Manter o ecrã ligado durante um jogo ----------
let wakeLock = null;
let wantWake = false;

async function syncWakeLock() {
  if (!("wakeLock" in navigator)) return;
  try {
    if (wantWake && document.visibilityState === "visible" && !wakeLock) {
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => (wakeLock = null));
    } else if (!wantWake && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch {
    wakeLock = null;
  }
}

window.addEventListener("qs:screen", (e) => {
  wantWake = e.detail.activeGame;
  syncWakeLock();
});
document.addEventListener("visibilitychange", syncWakeLock);
