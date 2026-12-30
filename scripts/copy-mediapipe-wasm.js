import { copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const frontendDirectory = resolve(scriptDirectory, "..");
const source = resolve(
  frontendDirectory,
  "node_modules/@mediapipe/tasks-vision/wasm",
);
const destination = resolve(frontendDirectory, "public/wasm");
const wasmFiles = [
  "vision_wasm_internal.js",
  "vision_wasm_internal.wasm",
  "vision_wasm_module_internal.js",
  "vision_wasm_module_internal.wasm",
];

if (!existsSync(source)) {
  throw new Error(`MediaPipe WASM files were not found at ${source}`);
}

mkdirSync(resolve(frontendDirectory, "public"), { recursive: true });
rmSync(destination, { recursive: true, force: true });
mkdirSync(destination, { recursive: true });
for (const file of wasmFiles) {
  const sourceFile = resolve(source, file);
  if (!existsSync(sourceFile)) {
    throw new Error(`Required MediaPipe WASM file was not found: ${sourceFile}`);
  }
  copyFileSync(sourceFile, resolve(destination, file));
}

console.log(`Copied ${wasmFiles.length} MediaPipe vision WASM files into frontend/public/wasm`);
