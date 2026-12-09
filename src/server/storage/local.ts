import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import type { StorageProvider } from "./types";

/** Disco local, solo desarrollo. La carpeta queda fuera de /public. */
export function createLocalStorage(rootDir: string): StorageProvider {
  const root = path.resolve(rootDir);
  const resolveKey = (key: string) => {
    const full = path.resolve(root, key);
    // Defensa contra path traversal ("../").
    if (!full.startsWith(root + path.sep)) throw new Error("Invalid storage key");
    return full;
  };
  return {
    async put(key, data) {
      const full = resolveKey(key);
      await mkdir(path.dirname(full), { recursive: true });
      await writeFile(full, data, { flag: "wx" }); // nunca sobrescribe
      return { key, sizeBytes: data.byteLength, sha256: createHash("sha256").update(data).digest("hex") };
    },
    async get(key) {
      return new Uint8Array(await readFile(resolveKey(key)));
    },
    async delete(key) {
      await rm(resolveKey(key), { force: true });
    },
    async size(key) {
      return stat(resolveKey(key)).then((st) => st.size, () => null);
    },
    async list(prefix) {
      const dir = resolveKey(prefix.endsWith("/") ? prefix + "_" : prefix).replace(/[\\/]_$/, "");
      const files = await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => []);
      return files
        .filter((f) => f.isFile())
        .map((f) => path.relative(root, path.join(f.parentPath ?? (f as unknown as { path: string }).path, f.name)).split(path.sep).join("/"))
        .filter((k) => k.startsWith(prefix));
    },
    async signedUrl() {
      // En local los archivos se sirven a través de una ruta autenticada (fase de informes).
      throw new Error("Signed URLs are not available for local storage");
    },
  };
}
