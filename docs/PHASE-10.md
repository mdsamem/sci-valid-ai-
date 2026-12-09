# Fase 10 — Despliegue en Netlify

Guía operativa: [`DEPLOY-NETLIFY.md`](DEPLOY-NETLIFY.md).

## Qué se construyó

Todo se activa por variables de entorno. Con los valores por defecto, la app sigue funcionando igual en un servidor Node.

| Pieza | Archivos |
|---|---|
| Subida directa navegador → R2/S3 (presign → PUT → complete) | `src/server/handlers/direct-upload.ts`, `src/app/api/uploads/{presign,complete}/route.ts`, `uploadPaperDirect` en `src/lib/api/client.ts`, `PdfDropzone` |
| Paso común de ingesta (mismas validaciones en ambos modos) | `ingestPdf` en `src/server/handlers/analyses.ts` |
| Background Function con token HMAC y reserva | `src/server/jobs/{background,token}.ts`, `netlify/functions-src/run-analysis-background.ts`, `createNetlifyJobRunner` |
| Reserva (lease) atómica del análisis | `systemClaim`/`systemRelease` en repositorios, columna `analyses.leaseUntil` |
| Rate limit compartido | `createStoreRateLimiter` + tabla `rate_limit_buckets` (`INSERT … ON CONFLICT`) |
| Empaquetado de la función (condición react-server) | `scripts/build-netlify-functions.mjs`, `npm run build:functions` |
| Configuración | `netlify.toml`, `binaryTargets` y `directUrl` en Prisma, nuevas variables en `.env.example` |

### Decisiones de seguridad

- **Función de fondo protegida con HMAC.** Su URL es pública. Sin el token, cualquiera podría disparar análisis y gastar créditos de OpenAI. El token incluye una marca de tiempo (vale 5 minutos), se liga al id del análisis y se compara en tiempo constante.
- **Subida directa con tipo y longitud firmados.** El bucket rechaza un cuerpo de otro tamaño. Además, `complete` consulta el tamaño con HEAD **antes** de descargar, así que nunca lee a memoria un objeto excesivo.
- **El id de usuario va dentro de la clave temporal** (`incoming/{userId}/{uploadId}.pdf`). Un usuario no puede completar la subida de otro, y no hace falta guardar estado entre pasos.
- **`incoming/` se borra siempre**, haya éxito o error. Una regla de ciclo de vida del bucket actúa como red de seguridad.
- **El PDF pasa exactamente por las mismas comprobaciones** que en la subida multipart: firma `%PDF`, inspección con pdf.js (JavaScript, acciones, adjuntos, cifrado, páginas, capa de texto) y deduplicación por SHA-256.

## Cómo se verificó (en el sandbox)

- **100 pruebas unitarias en verde**, 14 de ellas nuevas (`tests/unit/netlify.test.ts`):
  - Rate limit compartido entre dos "instancias".
  - Token válido, manipulado, caducado o de otro análisis.
  - Doble invocación simultánea (la segunda recibe 409).
  - Liberación de la reserva si el pipeline lanza un error.
  - Flujo presign → PUT → complete.
  - PDF falso y PDF con JavaScript rechazados por la vía directa.
  - Aislamiento entre usuarios, tamaño excesivo sin descarga y límite de subidas.
- **SQL del rate limit contra PostgreSQL 16 real:** reinicio de ventana correcto, y 40 conexiones simultáneas sobre la misma clave produjeron los contadores 1…40 sin pérdidas.
- **El script real `build:functions` empaqueta la función:**
  - `server-only` resuelve a vacío.
  - Solo quedan externos `@prisma/client` y `pdfjs-dist`.
  - Al ejecutar el bundle, rechaza peticiones sin token, con firma falsa o caducadas, y respeta la reserva.
- **Typecheck limpio** en todos los archivos tocados.

## Sin verificar (requiere tu cuenta)

- Despliegue real en Netlify: adaptador de Next.js, `included_files` del motor de Prisma para Lambda y pdf.js dentro de la función.
- `prisma migrate deploy` contra Neon.
- PUT real a R2 con la URL firmada y CORS.

Todo esto se prueba con la lista del apartado 4 de `DEPLOY-NETLIFY.md`.

## Pendiente o mejoras

- **Botón "Reanudar"** para análisis que quedaron en *Queued* o *Failed*. El pipeline ya es reanudable; falta el endpoint y el botón.
- **Prueba de contrato de `systemClaim`** contra Prisma en `tests/integration`.
- **Dominio propio y CSP** con `connect-src` limitado a la app y al endpoint de R2.

## Actualización: Netlify sin configuración (Netlify Database + Blobs)

En Netlify ya no se necesitan Neon, R2 ni secretos manuales. El build detecta `NETLIFY=true` y activa automáticamente:

- **Base de datos:** Netlify Database (`@netlify/database`). Las migraciones están en `netlify/database/migrations/` y la URL llega en `NETLIFY_DB_URL`.
- **Almacenamiento:** Netlify Blobs (`src/server/storage/blobs.ts`).
- **Subida por partes** de 3 MB (`/api/uploads/start`, `/chunk` y `/complete`). Cada parte exige un marcador creado por el mismo usuario y un tamaño exacto. Al completar se reúnen las partes y se aplican las mismas comprobaciones que en las otras vías.
- **Secreto HMAC** de la función de fondo, generado una sola vez en Blobs (`onlyIfNew`).

Las vías anteriores (R2 con URL firmada y `JOB_SECRET`) siguen disponibles si se definen sus variables.

**Pruebas:** 109 en verde. Hay 7 nuevas: valores automáticos, prioridad de lo explícito, URL de base de datos, secreto asíncrono, subida de 3 partes con un PDF real, rechazo de partes inválidas o ajenas, y rechazo de un archivo que no es PDF. El bundle de la función se ejecutó con `NETLIFY=true` y sin `JOB_SECRET`: genera el secreto y rechaza las llamadas sin token.

**Sin verificar todavía:** el aprovisionamiento real de Netlify Database y su aplicación del SQL de Prisma, y Blobs en producción. Se comprueba con el primer despliegue.
