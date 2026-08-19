import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { baremuxPath } from "@mercuryworkshop/bare-mux/node";
import { libcurlPath } from "@mercuryworkshop/libcurl-transport";
import { scramjetPath } from "@mercuryworkshop/scramjet/path";

await mkdir("public/scram", { recursive: true });
await mkdir("public/libcurl", { recursive: true });
await mkdir("public/baremux", { recursive: true });

await cp(scramjetPath, "public/scram", { recursive: true });
await cp(libcurlPath, "public/libcurl", { recursive: true });
await cp(baremuxPath, "public/baremux", { recursive: true });
await cp(
	"node_modules/.pnpm/libcurl.js@0.7.4/node_modules/libcurl.js/libcurl.wasm",
	"public/libcurl/libcurl.wasm"
);

const libcurlModule = "public/libcurl/index.mjs";
const libcurlSource = await readFile(libcurlModule, "utf8");
await writeFile(
	libcurlModule,
	libcurlSource.replace(
		"export {\n  LibcurlClient as default\n};",
		'await libcurl.load_wasm("/libcurl/libcurl.wasm");\n\nexport {\n  LibcurlClient as default\n};'
	)
);
