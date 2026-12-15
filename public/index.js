"use strict";
/**
 * @type {HTMLFormElement}
 */
const form = document.getElementById("sj-form");
/**
 * @type {HTMLInputElement}
 */
const address = document.getElementById("sj-address");
/**
 * @type {HTMLInputElement}
 */
const searchEngine = document.getElementById("sj-search-engine");
/**
 * @type {HTMLParagraphElement}
 */
const error = document.getElementById("sj-error");
/**
 * @type {HTMLPreElement}
 */
const errorCode = document.getElementById("sj-error-code");
const loadingPanel = document.getElementById("loading-panel");
const loadingBar = document.getElementById("loading-bar");
const loadingStatus = document.getElementById("loading-status");

let scramjet;
let connection;
let runtimePromise;
let loadingTimer;
let loadingStartedAt;
let loadingDuration;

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
	loadingStartedAt = performance.now();
	loadingDuration = 20000 + Math.random() * 20000;
	loadingPanel.hidden = false;
	updateLoading(4);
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
	clearInterval(loadingTimer);
	const elapsed = performance.now() - loadingStartedAt;
	const remaining = Math.max(0, loadingDuration - elapsed);
	loadingBar.style.width = "96%";
	loadingStatus.textContent = `96% · Finishing in ${formatRemainingTime(
		Math.ceil(remaining / 1000)
	)}`;
	setTimeout(() => {
		updateLoading(100);
		document.getElementById("sj-frame").style.visibility = "visible";
		setTimeout(() => {
			loadingPanel.hidden = true;
		}, 700);
	}, remaining);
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
		runtimePromise = Promise.all([
			loadScript("/scram/scramjet.all.js"),
			loadScript("/baremux/index.js"),
		]);
	}

	await runtimePromise;
	const { ScramjetController } = $scramjetLoadController();
	scramjet = new ScramjetController({
		files: {
			wasm: "/scram/scramjet.wasm.wasm",
			all: "/scram/scramjet.all.js",
			sync: "/scram/scramjet.sync.js",
		},
	});
	scramjet.init();
	connection = new BareMux.BareMuxConnection("/baremux/worker.js");
}

form.addEventListener("submit", async (event) => {
	event.preventDefault();
	beginLoading();

	try {
		await Promise.all([registerSW(), loadRuntime()]);
	} catch (err) {
		clearInterval(loadingTimer);
		error.textContent = "Failed to register service worker.";
		errorCode.textContent = err.toString();
		throw err;
	}

	const url = search(address.value, searchEngine.value);

	let wispUrl = globalThis._CONFIG?.wispUrl;
	if (!wispUrl) {
		wispUrl =
			(location.protocol === "https:" ? "wss" : "ws") +
			"://" +
			location.host +
			"/wisp/";
	}
	if ((await connection.getTransport()) !== "/libcurl/index.mjs") {
		await connection.setTransport("/libcurl/index.mjs", [
			{ websocket: wispUrl },
		]);
	}
	const frame = scramjet.createFrame();
	frame.frame.id = "sj-frame";
	frame.frame.style.visibility = "hidden";
	frame.frame.addEventListener("load", finishLoading, { once: true });
	document.body.appendChild(frame.frame);
	frame.go(url);
});
