// Empaqueta las funciones de Netlify desde netlify/functions-src/ a
// netlify/functions/ (carpeta que Netlify despliega).
//
// Por qué un paso propio: el código del servidor importa "server-only", que
// solo resuelve a un módulo vacío con la condición "react-server" (así lo
// hace Next.js). El empaquetador de Netlify no permite fijar condiciones.
import { build } from "esbuild";
import { readdirSync } from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const srcDir = path.join(root, "netlify/functions-src");
const entries = readdirSync(srcDir).filter((f) => f.endsWith(".ts")).map((f) => path.join(srcDir, f));

await build({
  entryPoints: entries,
  outdir: path.join(root, "netlify/functions"),
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  conditions: ["react-server"],
  define: { "process.env.SCIVALID_PLATFORM": JSON.stringify(process.env.NETLIFY === "true" ? "netlify" : "node") },
  tsconfig: path.join(root, "tsconfig.json"),
  // Paquetes con binarios o archivos auxiliares: Netlify los incluye desde
  // node_modules (ver external_node_modules / included_files en netlify.toml).
  external: ["@prisma/client", ".prisma/client", "pdfjs-dist"],
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  logLevel: "info",
});
