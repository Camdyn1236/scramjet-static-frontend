"use strict";

const form = document.getElementById("sj-form");
const address = document.getElementById("sj-address");
const searchEngine = document.getElementById("sj-search-engine");
const error = document.getElementById("sj-error");
const errorCode = document.getElementById("sj-error-code");
const loadingPanel = document.getElementById("loading-panel");
const loadingBar = document.getElementById("loading-bar");
const loadingStatus = document.getElementById("loading-status");
const homeButton = document.getElementById("home-button");
const settingsButton = document.getElementById("settings-button");
const settingsPanel = document.getElementById("settings-panel");
const closeSettingsButton = document.getElementById("close-settings");
const themeOptions = document.getElementById("theme-options");
const loadingSpeed = document.getElementById("loading-speed");
const searchEngineSetting = document.getElementById("search-engine");
const copyAddressButton = document.getElementById("copy-address");
const clearCacheButton = document.getElementById("clear-cache");
const resetSettingsButton = document.getElementById("reset-settings");
const settingsStatus = document.getElementById("settings-status");

let scramjet;
let connection;
let runtimePromise;
let currentFrame;
let loadingTimer;
let loadingFallbackTimer;
let loadingStartedAt;
let loadingDuration;
let loadingCompletionScheduled;

const SETTINGS_KEY = "golden-eagle-settings";
const defaultSettings = {
  theme: "midnight",
  loadingSpeed: "normal",
  searchEngine: "google",
};
const loadingRanges = {
  fast: [10000, 20000],
  normal: [20000, 40000],
  long: [30000, 50000],
};
const validThemes = new Set([
  "midnight",
  "ocean",
  "forest",
  "sunset",
  "lavender",
]);
const validLoadingSpeeds = new Set(["fast", "normal", "long"]);
const validSearchEngines = new Set(["google", "duckduckgo", "bing"]);
const searchTemplates = {
  google: "https://www.google.com/search?q=%s",
  duckduckgo: "https://duckduckgo.com/?q=%s",
  bing: "https://www.bing.com/search?q=%s",
};
let settings = loadSettings();

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY));
    if (!saved || typeof saved !== "object") return { ...defaultSettings };
    return {
      theme: validThemes.has(saved.theme) ? saved.theme : defaultSettings.theme,
      loadingSpeed: validLoadingSpeeds.has(saved.loadingSpeed)
        ? saved.loadingSpeed
        : defaultSettings.loadingSpeed,
      searchEngine: validSearchEngines.has(saved.searchEngine)
        ? saved.searchEngine
        : defaultSettings.searchEngine,
    };
  } catch (err) {
    console.warn("Could not load saved settings.", err);
    return { ...defaultSettings };
  }
}

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (err) {
    console.warn("Could not save settings.", err);
  }
}

function applySettings() {
  document.body.dataset.theme = settings.theme;
  loadingSpeed.value = settings.loadingSpeed;
  searchEngineSetting.value = settings.searchEngine;
  searchEngine.value = searchTemplates[settings.searchEngine];
  copyAddressButton.disabled = !address.value;
  themeOptions.querySelectorAll("[data-theme]").forEach((button) => {
    const selected = button.dataset.theme === settings.theme;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
}

function updateSetting(key, value) {
  settings = { ...settings, [key]: value };
  saveSettings();
  applySettings();
  settingsStatus.textContent = "Settings saved";
  setTimeout(() => {
    settingsStatus.textContent = "";
  }, 1400);
}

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
  const [minimum, maximum] = loadingRanges[settings.loadingSpeed];
  loadingDuration = minimum + Math.random() * (maximum - minimum);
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

form.addEventListener("submit", (event) => {
  event.preventDefault();
  void navigateTo(address.value);
});

document.querySelectorAll("[data-url]").forEach((button) => {
  button.addEventListener("click", () => {
    void navigateTo(button.dataset.url);
  });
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

function setSettingsOpen(open) {
  settingsPanel.hidden = !open;
  settingsButton.setAttribute("aria-expanded", String(open));
  if (open) {
    applySettings();
    closeSettingsButton.focus();
  }
}

settingsButton.addEventListener("click", () => {
  setSettingsOpen(settingsPanel.hidden);
});

closeSettingsButton.addEventListener("click", () => {
  setSettingsOpen(false);
  settingsButton.focus();
});

settingsPanel.addEventListener("click", (event) => {
  if (event.target === settingsPanel) setSettingsOpen(false);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !settingsPanel.hidden) {
    setSettingsOpen(false);
    settingsButton.focus();
  }
});

themeOptions.addEventListener("click", (event) => {
  const button = event.target.closest("[data-theme]");
  if (button) updateSetting("theme", button.dataset.theme);
});

loadingSpeed.addEventListener("change", () => {
  updateSetting("loadingSpeed", loadingSpeed.value);
});

searchEngineSetting.addEventListener("change", () => {
  updateSetting("searchEngine", searchEngineSetting.value);
});

copyAddressButton.addEventListener("click", async () => {
  if (!address.value) return;
  try {
    await navigator.clipboard.writeText(address.value);
    settingsStatus.textContent = "Address copied";
  } catch (err) {
    settingsStatus.textContent = "Could not copy address";
    console.error(err);
  }
});

clearCacheButton.addEventListener("click", async () => {
  if (!("caches" in window)) {
    settingsStatus.textContent = "Cached data is not available";
    return;
  }

  try {
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames.map((name) => caches.delete(name)));
    settingsStatus.textContent = "Cached proxy data cleared";
  } catch (err) {
    settingsStatus.textContent = "Could not clear cached data";
    console.error(err);
  }
});

resetSettingsButton.addEventListener("click", () => {
  settings = { ...defaultSettings };
  saveSettings();
  applySettings();
  settingsStatus.textContent = "Settings reset";
});

applySettings();
