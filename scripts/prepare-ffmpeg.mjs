#!/usr/bin/env bun
/**
 * Copies the ffmpeg-static binary into src-tauri/binaries/ffmpeg-<target-triple>[.exe]
 * so Tauri can bundle it as a sidecar (`bundle.externalBin`).
 *
 * Usage:
 *   bun scripts/prepare-ffmpeg.mjs                       # host target
 *   bun scripts/prepare-ffmpeg.mjs --target x86_64-apple-darwin
 *
 * When the requested target arch/platform differs from the host, the matching
 * ffmpeg-static build is downloaded (ffmpeg-static honours npm_config_arch/platform).
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, "..");
const ffmpegStaticDir = path.dirname(require.resolve("ffmpeg-static/package.json"));

function hostTriple() {
  const out = execFileSync("rustc", ["-vV"], { encoding: "utf8" });
  const m = /^host:\s*(\S+)/m.exec(out);
  if (!m) throw new Error("Could not read host triple from `rustc -vV`.");
  return m[1];
}

function nodePlatformArch(triple) {
  const arch = triple.startsWith("aarch64") ? "arm64" : triple.startsWith("x86_64") ? "x64" : triple.startsWith("i686") ? "ia32" : null;
  const platform = triple.includes("apple-darwin") ? "darwin" : triple.includes("windows") ? "win32" : triple.includes("linux") ? "linux" : null;
  if (!arch || !platform) throw new Error(`Unsupported target triple: ${triple}`);
  return { arch, platform };
}

const argIdx = process.argv.indexOf("--target");
const target = (argIdx > -1 ? process.argv[argIdx + 1] : process.env.TAURI_TARGET_TRIPLE) || hostTriple();
const { arch, platform } = nodePlatformArch(target);
const exe = platform === "win32" ? ".exe" : "";
const src = path.join(ffmpegStaticDir, `ffmpeg${exe}`);
const dest = path.join(root, "src-tauri", "binaries", `ffmpeg-${target}${exe}`);

const stampFile = path.join(ffmpegStaticDir, ".nextconvert-target");
const currentStamp = fs.existsSync(stampFile) ? fs.readFileSync(stampFile, "utf8").trim() : `${process.platform}-${process.arch}`;
const wanted = `${platform}-${arch}`;

if (!fs.existsSync(src) || currentStamp !== wanted) {
  console.log(`[prepare-ffmpeg] downloading ffmpeg for ${wanted}…`);
  execFileSync(process.execPath, [path.join(ffmpegStaticDir, "install.js")], {
    cwd: ffmpegStaticDir,
    stdio: "inherit",
    env: { ...process.env, npm_config_arch: arch, npm_config_platform: platform },
  });
  fs.writeFileSync(stampFile, wanted);
}

if (!fs.existsSync(src)) throw new Error(`ffmpeg binary not found at ${src}`);

fs.mkdirSync(path.dirname(dest), { recursive: true });
const upToDate = fs.existsSync(dest) && fs.statSync(dest).size === fs.statSync(src).size;
if (!upToDate) {
  fs.copyFileSync(src, dest);
  fs.chmodSync(dest, 0o755);
}
console.log(`[prepare-ffmpeg] ${upToDate ? "up to date" : "copied"}: ${path.relative(root, dest)}`);
