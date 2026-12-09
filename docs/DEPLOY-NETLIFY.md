# Despliegue en Netlify

Guía paso a paso para publicar SCI·VALID AI en Netlify con:

- **Neon** como PostgreSQL. Supabase también sirve.
- **Cloudflare R2** para los PDFs. Cualquier S3 compatible también sirve.
- **OpenAI** para la evaluación.

Tiempo estimado la primera vez: alrededor de 1 hora.

## Cómo encaja la app en Netlify

```
Navegador ──(1) POST /api/uploads/presign──▶ Next.js en Netlify (función síncrona)
    │                                            │ URL firmada, 10 min
    └──(2) PUT del PDF directo ─────────────────▶ Cloudflare R2  (incoming/…)
    ┌──(3) POST /api/uploads/complete ─────────▶ Next.js: descarga, valida con pdf.js,
    │                                            crea el análisis y llama a ↓
    │                                       run-analysis-background (hasta 15 min)
    │                                            8 pasos + OpenAI + literatura
    └──(4) GET /api/analyses/:id/status (sondeo) ◀── PostgreSQL (Neon)
```

Hay tres diferencias con un servidor Node propio, y las tres se activan con variables de entorno:

| Problema en serverless | Solución | Variable |
|---|---|---|
| Las funciones aceptan cuerpos de unos 6 MB y los PDF llegan a 25 MB | El navegador sube directo al bucket | `UPLOAD_MODE=direct` |
| Al responder, la función se congela y el pipeline no seguiría | Background Function con un token HMAC y una reserva (lease) | `JOB_RUNNER=netlify` |
| Cada instancia tiene su propia memoria | Rate limit en la tabla `rate_limit_buckets` | `RATE_LIMIT_STORE=db` |

## 0. Antes de empezar (en tu máquina)

La primera migración debe existir en el repositorio, porque Netlify ejecuta `prisma migrate deploy`.

```bash
cp .env.example .env.local      # DATABASE_URL y DIRECT_URL apuntando a tu Postgres local
npm install
npx prisma migrate dev --name init
git add prisma/migrations && git commit -m "Migración inicial"
```

Cada cambio futuro en `schema.prisma` sigue el mismo camino: `migrate dev` en local, commit, push.

## 1. Base de datos: Neon

1. Crea un proyecto en neon.tech. Elige la región **AWS US East (Ohio), us-east-2**, que es la región por defecto de las funciones de Netlify; así hay menos latencia.
2. En *Connection details*, copia dos URLs:
   - **Pooled** (el host contiene `-pooler`) → `DATABASE_URL`. Añade `&pgbouncer=true&connection_limit=1` al final.
   - **Direct** (sin `-pooler`) → `DIRECT_URL`. Solo la usan las migraciones.

## 2. Almacenamiento: Cloudflare R2

1. En R2, crea un bucket, por ejemplo `scivalid-papers`. Debe quedar **privado**: no actives el acceso público.
2. En *R2 → Manage API tokens*, crea un token con *Object Read & Write* limitado a ese bucket. Anota el Access Key ID y el Secret.
3. El endpoint tiene esta forma: `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`.
4. En **Settings → CORS policy** del bucket, pega lo siguiente con tu dominio. Sin esto, el navegador no puede subir y verás "Network error during upload".

```json
[
  {
    "AllowedOrigins": ["https://TU-SITIO.netlify.app"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["Content-Type"],
    "MaxAgeSeconds": 3600
  }
]
```

5. En **Settings → Object lifecycle rules**, crea una regla con prefijo `incoming/` y *Delete objects after 1 day*. La app ya borra esa carpeta al terminar; la regla limpia las subidas abandonadas.

## 3. Sitio en Netlify

1. *Add new site → Import from Git* y elige el repositorio. Netlify lee `netlify.toml`: el comando de build y el directorio de funciones ya están configurados.
2. En *Site configuration → Environment variables*, añade estas variables (marca las claves como *secret*):

| Variable | Valor |
|---|---|
| `DATABASE_URL` | URL pooled de Neon (paso 1) |
| `DIRECT_URL` | URL directa de Neon |
| `APP_URL` | `https://TU-SITIO.netlify.app` (o tu dominio propio) |
| `STORAGE_DRIVER` | `s3` |
| `S3_ENDPOINT` | `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` |
| `S3_REGION` | `auto` |
| `S3_BUCKET` | `scivalid-papers` |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | token de R2 (paso 2) |
| `UPLOAD_MODE` | `direct` |
| `JOB_RUNNER` | `netlify` |
| `JOB_SECRET` | resultado de `openssl rand -hex 32` |
| `RATE_LIMIT_STORE` | `db` |
| `LLM_PROVIDER` | `openai` |
| `OPENAI_API_KEY` | tu clave de OpenAI |
| `LLM_MODEL` | vacío (usa `gpt-6.2-sol`) o `gpt-6.2-astra` |
| `CONTACT_EMAIL` | tu correo (lo piden Crossref y NCBI) |
| `NCBI_API_KEY` | opcional |

3. Pulsa *Deploy*. El build hace tres cosas: aplica las migraciones, empaqueta `run-analysis-background` y ejecuta `next build`.

## 4. Comprobación tras el primer despliegue

1. Crea una cuenta en `/register`.
2. Sube un PDF de más de 6 MB. Así confirmas que va directo al bucket. La barra llega al 95 % y después muestra "Checking the file…".
3. La pantalla de procesamiento debe avanzar paso a paso. En *Netlify → Logs → Functions → run-analysis-background* verás la ejecución.
4. En R2, la carpeta `incoming/` debe quedar vacía y el PDF debe estar en `users/<id>/papers/`.
5. Prueba el límite: 6 inicios de sesión fallidos seguidos deben dar 429, aunque cada petición caiga en una instancia distinta.

## Problemas frecuentes

| Síntoma | Causa probable |
|---|---|
| "Network error during upload" justo al empezar | Falta CORS en el bucket, o `AllowedOrigins` no coincide exactamente con el dominio |
| "The storage service rejected the upload (403)" | Token de R2 sin permiso de escritura, o la URL firmada caducó (más de 10 min) |
| El análisis se queda en *Queued* | `JOB_SECRET` vacío o distinto, o `APP_URL` no es la URL del sitio. Revisa los logs de la función: un 401 indica token inválido |
| `PrismaClientInitializationError … rhel-openssl-3.0.x` | Falta `binaryTargets` en `schema.prisma`, o se cambió `included_files` |
| 403 "Invalid request origin" en *deploy previews* | `APP_URL` apunta a producción. Prueba en el dominio de producción o define `APP_URL` por contexto |
| El build falla en `prisma migrate deploy` | `DIRECT_URL` ausente, o no se hizo commit de `prisma/migrations` |

## Límites y costo

- **Background Functions:** hasta 15 minutos por ejecución. Si fallan, Netlify reintenta al minuto y a los dos minutos. El pipeline se reanuda donde se quedó, y la reserva impide que dos ejecuciones trabajen a la vez sobre el mismo análisis.
- **Plan:** según la documentación de Netlify (diciembre de 2026), las Background Functions están disponibles en los planes por créditos (Free, Personal y Pro) y en Enterprise. Cada análisis consume tiempo de función; vigila el consumo de créditos en *Usage*.
- **Funciones síncronas** (`/api/uploads/complete`): descargan e inspeccionan el PDF. Con 80 páginas como máximo tardan pocos segundos.
- **OpenAI:** cada análisis hace unas 6 llamadas (metodología, estadística, sesgos, conclusiones, relevancia y revisión patológica), más un reintento si alguna respuesta no pasa la validación. El costo depende del modelo y de la longitud del artículo.

## Volver a un servidor Node

No hay que cambiar código. Deja `UPLOAD_MODE`, `JOB_RUNNER` y `RATE_LIMIT_STORE` en sus valores por defecto y ejecuta `npm run build && npm start`.
