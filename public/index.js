"use strict";

const form = document.getElementById("sj-form");
const address = document.getElementById("sj-address");
const searchEngine = document.getElementById("sj-search-engine");
const error = document.getElementById("sj-error");
const errorCode = document.getElementById("sj-error-code");
const loadingPanel = document.getElementById("loading-panel");
const loadingBar = document.getElementById("loading-bar");
const loadingStatus = document.getElementById("loading-status");
const backButton = document.getElementById("back-button");
const forwardButton = document.getElementById("forward-button");
const reloadButton = document.getElementById("reload-button");
const homeButton = document.getElementById("home-button");

let scramjet;
let connection;
let runtimePromise;
let currentFrame;
let loadingTimer;
let loadingFallbackTimer;
let loadingStartedAt;
let loadingDuration;
let loadingCompletionScheduled;

function formatRemainingTime(seconds) {
  if (seconds >= 60)
    return `about ${Math.ceil(seconds / 60)} minute(s) remaining`;
  return `about ${Math.max(1, seconds)} second(s) remaining`;
}

function updateLoading(progress) {
  const elapsedSeconds = (performance.now() - loadingStartedAt) / 1000;
  const remainingSeconds = Math.ceil(
    Math.max(0, loadingDuration / 1000 - elapsedSeconds),
  );
  loadingBar.style.width = `${progress}%`;
  loadingStatus.textContent =
    progress >= 99
      ? "100% · Complete"
      : `${Math.round(progress)}% · ${formatRemainingTime(remainingSeconds)}`;
}

function beginLoading() {
  clearInterval(loadingTimer);
  clearTimeout(loadingFallbackTimer);
  loadingStartedAt = performance.now();
  loadingDuration = 20000 + Math.random() * 20000;
  loadingCompletionScheduled = false;
  loadingPanel.hidden = false;
  updateLoading(4);
  loadingFallbackTimer = setTimeout(finishLoading, loadingDuration);
  loadingTimer = setInterval(() => {
    const elapsed = performance.now() - loadingStartedAt;
    const progress = Math.min(
      92,
      4 + Math.sqrt(elapsed / loadingDuration) * 88,
    );
    updateLoading(progress);
  }, 500);
}

function finishLoading() {
  if (loadingCompletionScheduled) return;
  loadingCompletionScheduled = true;
  clearInterval(loadingTimer);
  clearTimeout(loadingFallbackTimer);
  const elapsed = performance.now() - loadingStartedAt;
  const remaining = Math.max(0, loadingDuration - elapsed);
  loadingBar.style.width = "96%";
  loadingStatus.textContent = `96% · Finishing in ${formatRemainingTime(
    Math.ceil(remaining / 1000),
  )}`;
  setTimeout(() => {
    updateLoading(100);
    currentFrame.frame.style.visibility = "visible";
    setTimeout(() => {
      loadingPanel.hidden = true;
    }, 700);
  }, remaining);
}

function attachNavigationCompletion() {
  currentFrame.frame.addEventListener("load", finishLoading, { once: true });
  currentFrame.addEventListener("navigate", finishLoading, { once: true });
}

function showLoadingError(err) {
  clearInterval(loadingTimer);
  clearTimeout(loadingFallbackTimer);
  loadingPanel.hidden = true;
  error.textContent = "Failed to load the proxy.";
  errorCode.textContent = err.toString();
  console.error(err);
}

function loadScript(source) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = source;
    script.onload = resolve;
    script.onerror = () => reject(new Error(`Failed to load ${source}`));
    document.head.appendChild(script);
  });
}

async function loadRuntime() {
  if (!runtimePromise) {
    runtimePromise = (async () => {
      await Promise.all([
        loadScript("/scram/scramjet.all.js"),
        loadScript("/baremux/index.js"),
      ]);
      const { ScramjetController } = $scramjetLoadController();
      scramjet = new ScramjetController({
        files: {
          wasm: "/scram/scramjet.wasm.wasm",
          all: "/scram/scramjet.all.js",
          sync: "/scram/scramjet.sync.js",
        },
      });
      await scramjet.init();
      connection = new BareMux.BareMuxConnection("/baremux/worker.js");
    })();
  }

  await runtimePromise;
}

async function ensureTransport() {
  if ((await connection.getTransport()) !== "/libcurl/index.mjs") {
    const wispUrl =
      globalThis._CONFIG?.wispUrl ??
      (location.protocol === "https:" ? "wss" : "ws") +
        "://" +
        location.host +
        "/wisp/";
    await connection.setTransport("/libcurl/index.mjs", [
      { websocket: wispUrl },
    ]);
  }
}

function enableBrowserControls() {
  backButton.disabled = false;
  forwardButton.disabled = false;
  reloadButton.disabled = false;
  homeButton.disabled = false;
}

function createProxyFrame() {
  currentFrame = scramjet.createFrame();
  currentFrame.frame.id = "sj-frame";
  currentFrame.frame.style.visibility = "hidden";
  currentFrame.addEventListener("urlchange", (event) => {
    address.value = event.url;
  });
  document.body.appendChild(currentFrame.frame);
  enableBrowserControls();
}

async function prepareProxy() {
  await Promise.all([registerSW(), loadRuntime()]);
  await ensureTransport();
  if (!currentFrame) createProxyFrame();
}

async function navigateTo(input) {
  const target = input.trim();
  if (!target) return;

  beginLoading();
  error.textContent = "";
  errorCode.textContent = "";

  try {
    await prepareProxy();
    const url = search(target, searchEngine.value);
    address.value = url;
    document.body.classList.add("browsing");
    currentFrame.frame.style.visibility = "hidden";
    attachNavigationCompletion();
    currentFrame.go(url);
  } catch (err) {
    showLoadingError(err);
  }
}

function runFrameAction(action) {
  if (!currentFrame) return;

  beginLoading();
  currentFrame.frame.style.visibility = "hidden";
  attachNavigationCompletion();

  try {
    action();
  } catch (err) {
    showLoadingError(err);
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  void navigateTo(address.value);
});

document.querySelectorAll("[data-url]").forEach((button) => {
  button.addEventListener("click", () => {
    void navigateTo(button.dataset.url);
  });
});

backButton.addEventListener("click", () => {
  runFrameAction(() => currentFrame.back());
});

forwardButton.addEventListener("click", () => {
  runFrameAction(() => currentFrame.forward());
});

reloadButton.addEventListener("click", () => {
  runFrameAction(() => currentFrame.reload());
});

homeButton.addEventListener("click", () => {
  if (!currentFrame) return;
  clearInterval(loadingTimer);
  loadingPanel.hidden = true;
  currentFrame.frame.style.visibility = "hidden";
  document.body.classList.remove("browsing");
  address.value = "";
  address.focus();
});
