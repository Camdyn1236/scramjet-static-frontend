import { cp, mkdir } from "node:fs/promises";
import { baremuxPath } from "@mercuryworkshop/bare-mux/node";
import { libcurlPath } from "@mercuryworkshop/libcurl-transport";
import { scramjetPath } from "@mercuryworkshop/scramjet/path";

await mkdir("public/scram", { recursive: true });
await mkdir("public/libcurl", { recursive: true });
await mkdir("public/baremux", { recursive: true });

await cp(scramjetPath, "public/scram", { recursive: true });
await cp(libcurlPath, "public/libcurl", { recursive: true });
await cp(baremuxPath, "public/baremux", { recursive: true });
