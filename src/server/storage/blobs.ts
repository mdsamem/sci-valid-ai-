// Almacenamiento en Netlify Blobs. Sin configuración ni claves: Netlify
// inyecta el contexto en las funciones. Los objetos no tienen URL pública;
// solo se leen desde el servidor.
import { getStore } from "@netlify/blobs";
import { randomBytes, createHash } from "node:crypto";
import type { StorageProvider } from "./types";

type Meta = { size?: number; contentType?: string; sha256?: string };

export function createBlobsStorage(storeName = "papers"): StorageProvider {
  // Consistencia fuerte: se lee justo después de escribir (subida por partes).
  const store = () => getStore({ name: storeName, consistency: "strong" });
  const toArrayBuffer = (u: Uint8Array) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;

  return {
    async put(key, data, contentType) {
      const sha256 = createHash("sha256").update(data).digest("hex");
      await store().set(key, toArrayBuffer(data), { metadata: { size: data.byteLength, contentType, sha256 } satisfies Meta });
      return { key, sizeBytes: data.byteLength, sha256 };
    },
    async get(key) {
      const v = await store().get(key, { type: "arrayBuffer" });
      if (!v) throw new Error(`Object not found: ${key}`);
      return new Uint8Array(v);
    },
    async delete(key) {
      await store().delete(key);
    },
    async size(key) {
      const m = await store().getMetadata(key);
      if (!m) return null;
      const size = (m.metadata as Meta).size;
      return typeof size === "number" ? size : null;
    },
    async signedUrl() {
      throw new Error("Netlify Blobs has no public URLs; serve files through an authenticated route.");
    },
    async list(prefix) {
      const { blobs } = await store().list({ prefix });
      return blobs.map((b) => b.key);
    },
    async secret(name) {
      // Se crea una sola vez (onlyIfNew) y la comparten todas las funciones.
      const key = `system/secrets/${name}`;
      await store().set(key, randomBytes(32).toString("hex"), { onlyIfNew: true });
      const v = await store().get(key, { type: "text" });
      if (!v) throw new Error(`Could not read secret ${name}`);
      return v;
    },
  };
}
