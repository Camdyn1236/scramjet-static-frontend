import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { baremuxPath } from "@mercuryworkshop/bare-mux/node";
import { libcurlPath } from "@mercuryworkshop/libcurl-transport";
import { scramjetPath } from "@mercuryworkshop/scramjet/path";

const require = createRequire(import.meta.url);
const libcurlTransportDirectory = dirname(
	require.resolve("@mercuryworkshop/libcurl-transport"),
);
const libcurlWasm = require.resolve("libcurl.js/libcurl.wasm", {
	paths: [libcurlTransportDirectory],
});

await mkdir("public/scram", { recursive: true });
await mkdir("public/libcurl", { recursive: true });
await mkdir("public/baremux", { recursive: true });

await cp(scramjetPath, "public/scram", { recursive: true });
await cp(libcurlPath, "public/libcurl", { recursive: true });
await cp(baremuxPath, "public/baremux", { recursive: true });
await cp(libcurlWasm, "public/libcurl/libcurl.wasm");

const libcurlModule = "public/libcurl/index.mjs";
const libcurlSource = await readFile(libcurlModule, "utf8");
await writeFile(
	libcurlModule,
	libcurlSource.replace(
		"export {\n  LibcurlClient as default\n};",
		'await libcurl.load_wasm("/libcurl/libcurl.wasm");\n\nexport {\n  LibcurlClient as default\n};'
	)
);
