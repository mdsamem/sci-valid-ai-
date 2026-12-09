# Fase 4 — Backend

## Qué incluye
| Pieza | Archivo(s) | Notas |
|---|---|---|
| Variables de entorno validadas | `src/server/config/env.ts` | Falla al arrancar si falta algo; nunca expone claves. |
| Contraseñas | `src/server/auth/password.ts` | `scrypt` de Node (N=2^15, r=8, p=1), formato autodescrito, comparación en tiempo constante, hash "señuelo" para no revelar si un email existe. |
| Sesiones | `src/server/auth/session.ts`, tabla `sessions` | Token de 32 bytes en cookie `HttpOnly; SameSite=Lax` (`Secure` y prefijo `__Host-` en producción). En BD solo el SHA-256. 30 días, renovación deslizante. Logout real (borra la fila). |
| Límite de intentos | `src/server/auth/rate-limit.ts` | Login 5/15 min por IP+email; registro 5/h por IP; subidas 20/h por usuario. En memoria (un servidor). |
| CSRF | `src/server/http.ts` → `isSameOrigin` | Toda petición con cookie que cambia estado exige Origin/Referer propio. |
| Protección de rutas | `src/middleware.ts` + `src/app/(app)/layout.tsx` | Middleware optimista (cookie) + validación real en el layout. `?next=` saneado contra redirecciones abiertas. |
| Repositorios | `src/server/repositories/{types,prisma,memory}.ts` | Cada lectura de usuario recibe `userId`. Recursos ajenos ⇒ 404. |
| Almacenamiento | `src/server/storage/{local,s3}.ts` | Local (dev) con defensa de path traversal y sin sobrescritura; S3/R2 privado con URL firmada `attachment`. Clave propia: el nombre original nunca toca el disco. |
| Inspección de PDF | `src/server/pdf/inspect.ts` | pdf.js en servidor: rechaza cifrados, dañados, >MAX páginas, JavaScript (documento y página, también dentro de object streams), acciones Launch, adjuntos y PDFs sin capa de texto. |
| Subida | `POST /api/papers/upload` | Auth → origen → límite → tamaño por cabecera → multipart → tipo → firma → inspección → duplicado (mismo SHA-256 del mismo usuario devuelve su análisis) → guardar → transacción BD → encolar → 202. Si la BD falla se borra el archivo. |
| Estado | `GET /api/analyses/:id/status` | Solo el dueño. Renueva la cookie si toca. |
| Pipeline | `src/server/pipeline/{runAnalysis,jobRunner}.ts` | Reanudable; pasos no implementados ⇒ `SKIPPED` con motivo; un fallo ⇒ `FAILED` con mensaje para el usuario y detalle solo en logs. |
| Auth API | `POST /api/register`, `/api/auth/login`, `/api/auth/logout` | Registro inicia sesión directamente. |
| Informe de análisis reales | `analyses/[id]/(report)/data.ts`, `src/server/mappers/analysis-view.ts` | Muestra lo que exista; secciones sin evaluar dicen "Not assessed". Aviso "No AI model connected" en análisis sin modelo: nada se simula. |

Los handlers usan `Request`/`Response` estándar: se prueban en Node sin levantar Next.

## Decisiones
- **Sin Auth.js** para email+contraseña: su proveedor Credentials solo admite JWT (no revocables). OAuth se añadirá con la tabla `accounts`.
- **Subidas reales sin modelo conectado no reciben datos DEMO.** Los datos de ejemplo quedan solo en los registros `demo*`. Poner un 82/100 de ejemplo sobre el PDF de un usuario se confundiría con un resultado.
- **InlineJobRunner** sirve con `next start` en un servidor propio. Para serverless (Vercel) hace falta una cola; el pipeline ya es reanudable.

## Cómo probar
```bash
cp .env.example .env.local      # DATABASE_URL de una PostgreSQL vacía
npm install
npx prisma migrate dev --name init
npm run dev
```
1. `/dashboard` sin sesión → redirige a `/login?next=%2Fdashboard`.
2. Regístrate → entras al dashboard. Cierra sesión desde la barra lateral.
3. New Analysis → sube `tests/fixtures/js.pdf` (rechazado) y `tests/fixtures/ok.pdf` → pantalla de progreso real → informe con "No AI model connected".
4. `npm test` (unitarias + backend) y `npm run test:e2e` (navegador contra la app).

## Verificado aquí
- 32 pruebas: contraseñas, sesiones (caducidad/renovación/token falso), redirecciones abiertas, registro/login/logout por HTTP, 409/403/400/401/429, inspección real de 7 PDFs, subida→pipeline→estado, aislamiento entre usuarios, duplicados, fallo y reanudación del pipeline, path traversal.
- Typecheck estricto de todo `src/` (Prisma y AWS SDK sin tipos generados aquí).

## No verificado aquí
- `prisma migrate` y el repositorio Prisma contra PostgreSQL real (sin acceso a npm en este entorno). Está escrito de forma directa; la e2e de navegador lo cubre al correrla en tu máquina.
- `next build`.
- S3/R2.

## Pendiente
- Fase 5: dashboard, biblioteca y comparación leen la base de datos; seed con los ejemplos DEMO; persistir hallazgos/claims/estadística/sesgos.
- Limpieza periódica de sesiones caducadas (`sessions.deleteExpired`), con la cola de trabajos.
