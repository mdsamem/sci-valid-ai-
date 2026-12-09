# Despliegue en Netlify

En Netlify la app se configura sola. Lo que tienes que hacer:

1. **Crear un proyecto nuevo desde GitHub.** En Netlify ve a *Add new project → Import an existing project → GitHub* y elige `mdsamem/sci-valid-ai-`. No cambies nada de la configuración de build: Netlify la lee de `netlify.toml`.
2. **Añadir tu clave de OpenAI.** En *Project configuration → Environment variables → Add a variable*, la clave es `OPENAI_API_KEY` y el valor es tu clave, marcada como *secret*. Sin esta variable la app funciona igual, pero en modo DEMO, sin IA.
3. **Desplegar de nuevo.** Ve a *Deploys → Trigger deploy → Deploy project*.

No hacen falta Neon, R2, URLs de base de datos ni secretos.

## Qué se configura solo

| Pieza | Cómo |
|---|---|
| Base de datos PostgreSQL | **Netlify Database**. Se crea al detectar `@netlify/database` en `package.json` y aplica `netlify/database/migrations/` antes de cada publicación. La URL llega como `NETLIFY_DB_URL`. |
| PDFs | **Netlify Blobs** (almacén `papers`). Es privado, no requiere claves y no hay URLs públicas. |
| Subida de PDFs de hasta 25 MB | Por partes de 3 MB, porque las funciones aceptan unos 6 MB por petición. |
| Análisis de 8 pasos | Background Function `run-analysis-background`, con hasta 15 min, reintentos y una reserva que evita ejecuciones dobles. |
| Secreto de la función de fondo | Se genera la primera vez y se guarda en Blobs. |
| Límite de intentos | Tabla `rate_limit_buckets`, compartida entre instancias. |
| URL del sitio (`APP_URL`) | Netlify la proporciona como `URL`. |

Esto se activa porque el build detecta `NETLIFY=true`; ver `withPlatformDefaults` en `src/server/config/env.ts`. Cualquier variable que definas en Netlify tiene prioridad. Por ejemplo, con `STORAGE_DRIVER=s3` y las variables `S3_*` vuelves a usar R2.

## Variables opcionales

| Variable | Para qué |
|---|---|
| `CONTACT_EMAIL` | Crossref y NCBI piden un correo de contacto. Sin él, las búsquedas funcionan con un límite de uso más bajo. |
| `NCBI_API_KEY` | Más peticiones por segundo a PubMed. |
| `LLM_MODEL` | Elegir otro modelo de OpenAI. Por defecto `gpt-6.2-sol`. |

## Comprobación tras el primer despliegue

1. Abre la URL del proyecto y crea una cuenta.
2. Sube un PDF de más de 6 MB. La barra avanza por partes y después muestra "Checking the file…".
3. La pantalla de procesamiento debe avanzar paso a paso. En *Logs → Functions → run-analysis-background* verás la ejecución.
4. Prueba el límite de intentos: 6 inicios de sesión fallidos seguidos deben dar 429.

## Problemas frecuentes

| Síntoma | Causa probable |
|---|---|
| El deploy falla en la etapa de migraciones | Revisa el log. Netlify Database solo está disponible en los planes por créditos. |
| El análisis se queda en *Queued* | Revisa los logs de `run-analysis-background`. Un 401 indica que el sitio se abrió desde otra URL distinta de la principal. |
| `PrismaClientInitializationError … rhel-openssl-3.0.x` | Falta `binaryTargets` en `schema.prisma`, o se cambió `included_files` en `netlify.toml`. |
| 403 "Invalid request origin" | Abriste la app desde una URL de *deploy preview*. Usa la URL principal. |

## Cambios futuros en la base de datos

1. Edita `prisma/schema.prisma`.
2. Genera el SQL del cambio con `npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --script`, o pídemelo.
3. Guárdalo como un archivo nuevo en `netlify/database/migrations/AAAAMMDDhhmmss_descripcion.sql`.

Nunca edites una migración que ya se aplicó, porque Netlify verifica su checksum.

## Costo

Netlify Database, Blobs y las funciones consumen créditos del plan. El tamaño de la base de datos es gratis por ahora. Vigila el consumo en *Usage*. OpenAI se cobra aparte: cada análisis hace unas 6 llamadas.

## Fuera de Netlify

En un servidor Node propio no se activa nada de lo anterior: subida multipart, disco local o R2 y pipeline en el mismo proceso. Ver `.env.example`.
