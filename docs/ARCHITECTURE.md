# SCI·VALID AI — Arquitectura (Fase 1)

**Scientific Evidence Validation** · *AI-assisted critical appraisal of scientific evidence*

Versión del documento: 0.1 · Pipeline 0.1.0 · Scoring 0.1.0

---

## 1. Principios no negociables

1. **Nada inventado.** Cada dato evaluativo lleva su procedencia (`PDF_TEXT`, `HEURISTIC`, `LLM`, `EXTERNAL_API`, `USER_INPUT`, `DEMO_FIXTURE`). La UI la muestra junto al valor.
2. **REAL vs DEMO a nivel de análisis.** `Analysis.mode` se fija al crear el análisis según el proveedor LLM activo (`MockProvider.isReal = false` ⇒ `DEMO`). Un análisis DEMO lleva un distintivo violeta permanente en pantalla, en el informe exportado y en la biblioteca. No se puede convertir un DEMO en REAL: se re-analiza.
3. **"No evaluable" es una respuesta válida.** Puntuaciones `null`, semáforo `NOT_ASSESSABLE`, pasos `SKIPPED`. Si falta más del 40 % del peso evaluativo, no se emite puntuación global.
4. **Cada afirmación externa tiene fuente.** Una `Reference` sin identificador nativo (PMID, DOI, NCT) no se guarda. Los servicios nunca generan referencias: solo los conectores las recuperan.
5. **Hallazgos anclados.** `Finding` y `Claim` guardan la cita literal del PDF y la página que los respaldan, para que el médico verifique en segundos.
6. **Puntuación determinista.** El LLM evalúa dimensiones; la combinación (`ScoringService`) es código puro, versionado y testeable. Misma entrada ⇒ misma puntuación.

---

## 2. Stack

| Capa | Elección | Por qué |
|---|---|---|
| Framework | **Next.js 15 (App Router) + React 19 + TypeScript estricto** | Un solo proyecto para UI y backend; Server Components reducen JS en cliente. |
| UI | **Tailwind CSS v4** + componentes propios + `lucide-react` (iconos) | Tokens de diseño en CSS (`@theme`), sin dependencia de una librería de componentes pesada. |
| Gráficos | **Recharts** (barras, radar de comparación) + gauge SVG propio | El gauge de Overall Score es un componente propio para controlar accesibilidad. |
| Backend | Route Handlers + Server Actions; lógica en `src/server/` (marcada `server-only`) | Ninguna clave ni lógica sensible puede importarse desde un componente cliente. |
| BD | **PostgreSQL + Prisma 6** | Migraciones versionadas, tipos generados, JSONB para módulos de especialidad. |
| Auth | **Sesiones propias en BD** (decisión de Fase 4): contraseñas con `scrypt` de Node, token opaco en cookie `httpOnly`, solo su SHA-256 en la tabla `sessions` | Auth.js no admite sesiones en BD con login por contraseña (solo JWT no revocables). Así el cierre de sesión es real y no hay dependencias. OAuth (Google/ORCID) se añade con la tabla `accounts`. |
| Archivos | Interfaz `StorageProvider`: disco local en desarrollo, **S3-compatible** en producción (Cloudflare R2 / S3 / Supabase Storage) | Bucket privado + URLs firmadas de corta vida. |
| PDF | `pdfjs-dist` (pdf.js de Mozilla, build legacy para Node) | Inspección de seguridad (Fase 4) y texto por página para anclar hallazgos (Fase 6). |
| Validación | **Zod** en formularios, Server Actions y salidas del LLM | La salida del modelo se valida antes de guardarse; si no cumple el esquema, el paso falla, no se "arregla". |
| Tests | Vitest (unidad), Playwright (e2e) | |
| Deploy sugerido | Vercel + Postgres gestionado (Neon/Supabase) + R2 | Arranque con costo bajo; se decide en Fase 10. |

---

## 3. Vista de capas

```mermaid
flowchart TB
  subgraph Client["Navegador"]
    UI["Páginas y componentes React<br/>(sin claves, sin lógica de evaluación)"]
  end

  subgraph Next["Next.js (servidor)"]
    RSC["Server Components / Server Actions / Route Handlers"]
    MW["middleware.ts — protección de rutas"]
    subgraph Server["src/server (server-only)"]
      AUTH[auth]
      REPO["repositories<br/>(toda query filtra por userId)"]
      PIPE["pipeline<br/>orquestador + pasos"]
      SVC["ai/services<br/>10 servicios"]
      PROV["ai/providers<br/>Anthropic · OpenAI · Mock"]
      LIT["literature<br/>PubMed · Europe PMC · Crossref · CT.gov"]
      SCORE["scoring (determinista)"]
      REP["report (PDF/DOCX)"]
      STO["storage"]
      PDF["pdf (extracción)"]
    end
    SPEC["src/specialties<br/>pathology · (futuras)"]
  end

  DB[(PostgreSQL)]
  S3[(Bucket privado)]
  LLM[[API LLM]]
  APIS[[APIs científicas]]

  UI --> MW --> RSC
  RSC --> AUTH & REPO & PIPE
  PIPE --> PDF & SVC & SCORE & SPEC
  SVC --> PROV --> LLM
  SVC --> LIT --> APIS
  REPO --> DB
  STO --> S3
  PIPE --> REPO & STO
  REP --> REPO
```

---

## 4. Estructura de carpetas

```
sci-valid-ai/
├─ docs/ARCHITECTURE.md
├─ prisma/
│  ├─ schema.prisma            ✔ Fase 1
│  └─ seed.ts                  (Fase 5: especialidad "pathology" + análisis DEMO de ejemplo)
├─ public/                     (solo estáticos; NUNCA PDFs de usuarios)
├─ src/
│  ├─ app/
│  │  ├─ globals.css           ✔ tokens de diseño
│  │  ├─ (marketing)/          landing, /platform          — pública
│  │  ├─ (auth)/login, register                            — pública
│  │  ├─ (app)/                                            — protegida
│  │  │  ├─ layout.tsx         AppShell (sidebar + topbar)
│  │  │  ├─ dashboard/
│  │  │  ├─ analyses/new/
│  │  │  ├─ analyses/[id]/              SCI·VALID REPORT (resumen)
│  │  │  │  ├─ processing/              "Analyzing your paper..."
│  │  │  │  ├─ statistics/  bias/  claims/  pathology/  relevance/
│  │  │  ├─ library/   compare/   settings/
│  │  └─ api/
│  │     ├─ auth/[...nextauth]/
│  │     ├─ papers/upload/              POST multipart → valida → guarda → crea Analysis
│  │     ├─ analyses/[id]/status/       GET pasos (polling de la pantalla de progreso)
│  │     └─ analyses/[id]/export/       POST {format} → ReportExport
│  ├─ components/
│  │  ├─ ui/          primitivas (Button, Card, Badge, Input, Dropzone, Tabs, Table, Skeleton, EmptyState, Alert…)
│  │  ├─ layout/      AppShell, Sidebar, Topbar, MobileNav, PageHeader
│  │  ├─ marketing/   Hero, FeatureGrid, WorkflowStrip, Footer
│  │  ├─ dashboard/   StatTile, RecentAnalysesList
│  │  ├─ analysis/    SourceTabs, PdfDropzone, IdentifierForm, StepProgress
│  │  ├─ report/      ScoreGauge, SubscoreCard, TrustCard, FindingsPanel, ClaimsTable,
│  │  │               StatAuditList, BiasTrafficLights, RelevancePanel, PathologyReview,
│  │  │               ProvenanceTag, DemoBanner, ExportMenu
│  │  ├─ library/     LibraryTable, LibraryFilters
│  │  ├─ compare/     PaperPicker, ComparisonChart, ComparisonVerdict
│  │  └─ charts/      RadarChart, BarComparison (envoltorios de Recharts)
│  ├─ server/                         ← todo con `import "server-only"`
│  │  ├─ auth/        config Auth.js, hash, getCurrentUser()
│  │  ├─ db/          cliente Prisma singleton
│  │  ├─ repositories/ papers.ts, analyses.ts (userId obligatorio en cada firma)
│  │  ├─ storage/     types.ts ✔, local.ts, s3.ts
│  │  ├─ pdf/         validate.ts (magic bytes, tamaño, páginas, JS embebido), extract.ts
│  │  ├─ pipeline/    runAnalysis.ts, steps.ts, jobRunner.ts
│  │  ├─ ai/
│  │  │  ├─ types.ts ✔             LLMProvider
│  │  │  ├─ providers/             anthropic.ts, openai.ts, mock.ts (isReal=false)
│  │  │  ├─ services/contracts.ts ✔ + una implementación por servicio
│  │  │  └─ prompts/               un prompt versionado por servicio
│  │  ├─ literature/  types.ts ✔, pubmed.ts, europepmc.ts, crossref.ts, clinicaltrials.ts
│  │  ├─ scoring/     scoring.ts ✔
│  │  └─ report/      model.ts (12 secciones), pdf.ts, docx.ts
│  ├─ specialties/
│  │  ├─ types.ts ✔   contrato SpecialtyModule
│  │  ├─ registry.ts ✔
│  │  └─ pathology/module.ts ✔  secciones + detector heurístico
│  ├─ lib/validation/  esquemas Zod compartidos (registro, DOI, PMID, URL)
│  └─ types/analysis.ts ✔  tipos de dominio compartidos
├─ tests/unit, tests/e2e
├─ .env.example ✔  next.config.ts ✔  tsconfig.json ✔  package.json ✔
```

✔ = entregado en Fase 1.

---

## 5. Base de datos

```mermaid
erDiagram
  users ||--o{ papers : owns
  users ||--o{ analyses : owns
  users ||--o{ accounts : auth
  users ||--o{ sessions : auth
  specialties ||--o{ papers : classifies
  papers ||--o| paper_files : has
  papers ||--o{ analyses : "re-analyzable"
  analyses ||--o{ analysis_steps : progress
  analyses ||--o{ findings : ""
  analyses ||--o{ claims : ""
  analyses ||--o{ statistical_items : ""
  analyses ||--o{ bias_assessments : ""
  analyses ||--o| relevance_assessments : ""
  analyses ||--o| specialty_reviews : ""
  analyses ||--o{ references : ""
  analyses ||--o{ report_exports : ""
```

Decisiones clave (detalle en `prisma/schema.prisma`):

- **Las tablas pedidas están todas** (`users`, `papers`, `analyses`, `findings`, `references`) con sus columnas, más las necesarias para que el producto funcione: `paper_files` (archivo separado del artículo, con `sha256`), `analysis_steps` (pantalla de progreso real), `claims`, `statistical_items`, `bias_assessments`, `relevance_assessments`, `specialty_reviews`, `report_exports`, `literature_cache` y las tablas de Auth.js.
- **Un artículo, varios análisis.** Al mejorar el modelo o el scoring se re-analiza sin perder el histórico (`pipelineVersion`, `scoringVersion`, `modelName`).
- **`analyses.userId` desnormalizado** para autorizar con una sola condición (`where: { id, userId }`).
- **Especialidades extensibles sin migración:** `specialties` es catálogo; la revisión específica va en `specialty_reviews.data` (JSONB) validada por el esquema Zod del módulo.
- **`biasScore`: mayor = menor riesgo de sesgo**, igual que las demás dimensiones (más alto = mejor). En la tarjeta "Risk of bias" se acompaña de la etiqueta en palabras (*Low / Some concerns / High risk*) para que 79/100 no se lea como "79 % de riesgo".
- Índices para Biblioteca: `(userId, createdAt)` y `(userId, overallScore)`.

---

## 6. Pipeline de análisis

```mermaid
sequenceDiagram
  participant U as Usuario
  participant API as POST /api/papers/upload
  participant J as JobRunner
  participant P as Pipeline
  participant DB as PostgreSQL

  U->>API: PDF (multipart)
  API->>API: auth · tamaño · magic bytes %PDF · páginas · sha256
  API->>DB: Paper + PaperFile + Analysis(mode, QUEUED) + 8 AnalysisStep(PENDING)
  API->>J: enqueue(analysisId)
  API-->>U: 202 → /analyses/{id}/processing
  loop polling cada 2 s
    U->>DB: GET /api/analyses/{id}/status
  end
  J->>P: run(analysisId)
  P->>DB: cada paso RUNNING → DONE | SKIPPED | FAILED
  P->>DB: Analysis COMPLETED (o FAILED con errorMessage)
  U->>U: redirige a /analyses/{id}
```

| # | Paso (UI) | Servicio | Sin LLM conectado (MVP) |
|---|---|---|---|
| 1 | Reading paper | `PaperExtractionService` | **Real (Fase 6)**: texto, secciones, resumen, DOI/PMID, título y autores heurísticos |
| 2 | Identifying study design | `StudyDesignService` + detector de especialidad | **Real heurístico (Fase 6)** con frases de evidencia + detector de Patología; etiquetado `HEURISTIC` |
| 3 | Extracting methodology | `MethodologyService` (+ `PathologyService`) | IA (Fase 7) o `SKIPPED` |
| 4 | Evaluating statistics | `StatisticalAuditService` | IA (Fase 7) o `SKIPPED` |
| 5 | Detecting bias | `BiasDetectionService` | IA (Fase 7) o `SKIPPED` |
| 6 | Evaluating conclusions | `ConclusionsService` | IA (Fase 7) o `SKIPPED` |
| 7 | Assessing relevance | `EvidenceComparisonService` → `RelevanceService` | Literatura real (Fase 8); consistencia con IA (Fase 7) |
| 8 | Generating report | `ScoringService` + `ReportService` | **Real** (determinista) sobre lo que haya |

**Ejecución en segundo plano.** Un análisis con LLM puede tardar minutos; las funciones serverless tienen límite de tiempo. Por eso el pipeline se invoca a través de una interfaz `JobRunner`:
- `InlineJobRunner` (desarrollo): ejecuta en el mismo proceso.
- Producción (decisión de Fase 4/10): cola gestionada (p. ej. Inngest o QStash) o worker con `pg-boss` sobre la misma PostgreSQL. Cada paso es idempotente y reanudable porque su estado vive en `analysis_steps`.

**Servicio de conclusiones.** El requisito 10 (coherencia resultados ↔ conclusiones) y la tabla *Claims vs Evidence* se cubren con un `ConclusionsService` explícito, añadido a los 10 servicios pedidos para no mezclarlo con metodología.

**Checklists de referencia** que guiarán los prompts de cada servicio según diseño: CONSORT/RoB 2 (ECA), STROBE/ROBINS-I (observacionales), STARD/QUADAS-2 (precisión diagnóstica), TRIPOD/PROBAST (modelos pronósticos), REMARK (marcadores tumorales pronósticos — muy relevante en Patología), PRISMA/AMSTAR 2 (revisiones). Para validación de IHQ, las guías CAP de validación analítica.

---

## 7. Mapa de navegación

```mermaid
flowchart LR
  L["/ Landing"] -->|Analyze a Paper| LOGIN
  L -->|Explore the Platform| PLAT["/platform"]
  LOGIN["/login"] <--> REG["/register"]
  LOGIN --> D["/dashboard"]
  D -->|+ New Analysis| N["/analyses/new"]
  N -->|upload PDF| PR["/analyses/:id/processing"]
  PR -->|completado| R["/analyses/:id<br/>SCI·VALID REPORT"]
  R --> ST["statistics"] & BI["bias"] & CL["claims"] & PA["pathology*"] & RE["relevance"]
  R -->|Export Report| EX(("PDF / DOCX"))
  D --> LIB["/library"] --> R
  D --> CMP["/compare"]
  D --> SET["/settings"]
```

\* *Pathology* solo aparece si el análisis tiene `specialty_reviews.specialtySlug = "pathology"`.

| Ruta | Acceso | Contenido |
|---|---|---|
| `/` | pública | Hero "Analyze. Validate. Understand the Evidence.", CTAs, flujo en 7 pasos, nota de transparencia (REAL vs DEMO) |
| `/platform` | pública | Qué evalúa, metodologías, especialidades, privacidad |
| `/login`, `/register` | pública (redirige si ya hay sesión) | Formularios validados con Zod |
| `/dashboard` | protegida | 4 StatTiles (analizados, score medio, alta evidencia, con alertas críticas) + recientes + **+ New Analysis** |
| `/analyses/new` | protegida | Pestañas Upload PDF (activa) · DOI · PMID · URL (marcadas *Coming soon* hasta Fase 8) |
| `/analyses/[id]/processing` | protegida + propietario | 8 pasos con estado real de `analysis_steps` |
| `/analyses/[id]` | protegida + propietario | Gauge, nivel de evidencia, 8 subscores, Key Findings, Can I Trust This Paper?, accesos a secciones |
| `/analyses/[id]/{statistics,bias,claims,pathology,relevance}` | protegida + propietario | Secciones de detalle (pestañas en desktop, lista en móvil) |
| `/library` | protegida | Tabla filtrable (score, fecha, especialidad, diseño, estado; REAL/DEMO) |
| `/compare` | protegida | Seleccionar 2–4 análisis COMPLETED; radar + tabla + veredicto |
| `/settings` | protegida | Perfil, contraseña, estado de integraciones (LLM y fuentes: conectado / no conectado) |

---

## 8. Diseño de componentes

### Sistema visual
- Fondo `canvas` gris-azulado muy claro, tarjetas blancas con borde fino (`line`), radio 14 px, sombra mínima.
- Azul médico (`brand-600/700`) para navegación, acciones primarias y gauge.
- Tipografía: IBM Plex Sans para títulos y cifras (tono técnico), Inter para texto; Plex Mono para DOI/PMID.
- **Semáforo siempre con icono + texto**, nunca solo color (accesibilidad y daltonismo).
- **DEMO en violeta**, color reservado que no compite con el semáforo.
- Layout: sidebar fija ≥ 1024 px; barra inferior en móvil; reporte en una columna < 768 px, dos columnas en tablet, tres en desktop.

### Inventario y responsabilidades

| Componente | Tipo | Notas |
|---|---|---|
| `DemoBanner` | servidor | Se renderiza en todo análisis `mode=DEMO`: "Demo data — not a scientific assessment of this paper". También en el PDF exportado. |
| `ProvenanceTag` | servidor | Chip discreto: *From PDF · Heuristic · AI · PubMed · Demo* con tooltip explicativo. |
| `ScoreGauge` | cliente | SVG semicircular, `role="meter"` con `aria-valuenow`; estado "Not enough data" si `null`. |
| `SubscoreCard` | servidor | Barra de progreso + valor o "Not assessable". |
| `TrustCard` | servidor | Nivel de confianza + 4 líneas (fortaleza, limitación, riesgo de sesgo, conclusiones justificadas). |
| `FindingsPanel` | servidor | Tres grupos (Strengths / Important limitations / Critical concerns); cada hallazgo expande su cita y página. |
| `ClaimsTable` | servidor | Tabla en desktop, tarjetas apiladas en móvil. |
| `StatAuditList` | servidor | 10 ítems: reportado · semáforo · explicación. |
| `BiasTrafficLights` | servidor | 6 dominios + específicos del estudio. |
| `RelevancePanel` | servidor | Global Impact Score + 5 subdimensiones + referencias externas enlazadas. |
| `PathologyReview` | servidor | Genérico: pinta las secciones definidas por el `SpecialtyModule`. Sirve para futuras especialidades. |
| `StepProgress` | cliente | Polling a `/status`; muestra SKIPPED con motivo ("No AI model connected"). |
| `PdfDropzone` | cliente | Drag & drop accesible por teclado; valida tipo/tamaño antes de subir (el servidor vuelve a validar). |
| `ExportMenu` | cliente | PDF / Word; deshabilitado con explicación hasta Fase de informes. |
| `LibraryTable` + `LibraryFilters` | cliente (filtros en URL) | Estado de filtros en query string ⇒ enlaces compartibles y botón atrás funcional. |
| `EmptyState`, `Skeleton`, `Alert` | servidor | Estados vacío, carga y error en todas las páginas. |

Regla de composición: las páginas (`app/`) obtienen datos vía repositorios y pasan props a componentes; los componentes de `report/` no conocen Prisma.

---

## 9. Seguridad

| Requisito | Implementación |
|---|---|
| Autenticación | Sesiones propias; scrypt (N=2^15, r=8); límite de intentos por IP+email; mismo tiempo de respuesta exista o no la cuenta. |
| Autorización / separación por usuario | Repositorios exigen `userId` en cada función; nunca se busca por `id` solo. Respuesta 404 (no 403) para recursos ajenos. |
| Protección de rutas | `middleware.ts` para el grupo `(app)` + comprobación en servidor en cada página/acción (defensa en profundidad). |
| Validación de archivos | Extensión **y** magic bytes `%PDF-`; `MAX_PDF_SIZE_MB`; `MAX_PDF_PAGES`; rechazo de PDFs cifrados; detección de `/JavaScript`, `/Launch`, `/EmbeddedFile`; el PDF nunca se sirve inline desde nuestro dominio (descarga con `Content-Disposition: attachment` vía URL firmada). |
| Archivos maliciosos | Lo anterior + nombre de archivo saneado (se guarda con clave propia, no con el nombre original). Escaneo antivirus opcional en Fase 10. |
| Claves | Solo en variables de entorno de servidor; ninguna con `NEXT_PUBLIC_`; `src/server/**` importa `server-only` para que el build falle si un componente cliente lo importa. |
| Cabeceras | HSTS, nosniff, frame DENY, Referrer-Policy, Permissions-Policy (en `next.config.ts`); CSP en Fase 4. |
| Prompt injection | El texto del PDF se pasa al LLM como dato delimitado, nunca como instrucción; la salida se valida con Zod. |
| Datos sensibles | Los artículos publicados no suelen contener datos de pacientes, pero se advertirá no subir documentos con datos identificables. |

---

## 10. Scoring v0.1

Implementado en `src/server/scoring/scoring.ts` (probado):

- Media ponderada de las 8 dimensiones disponibles; pesos ajustados por diseño (más peso estadístico en diagnósticos, pronósticos y validaciones de laboratorio).
- Si el peso evaluado < 60 % ⇒ `overallScore = null` ("Not enough data to score").
- Penalización de 5 puntos por *critical concern* (máx. 15).
- **Nivel de evidencia = mínimo entre el que da la puntuación y el techo del diseño.** Una serie de casos excelente sigue siendo evidencia de muy baja certeza.
- Escala interna inspirada en la jerarquía de evidencia y en GRADE; **no** es una calificación GRADE y así se dirá en la UI e informe. Los pesos son provisionales y deben calibrarse con artículos evaluados por expertos (propuesta para Fase 9).

Ejemplo con los subscores del brief (ECA, sin alertas críticas): **87/100 · High-quality evidence**.

---

## 11. Riesgos y decisiones abiertas

1. **Proveedor LLM** (Fase 7): la interfaz admite cualquiera; elegir según coste, contexto largo y salida estructurada.
2. **Cola de trabajos en producción** (Fase 4/10): Inngest/QStash vs worker `pg-boss`.
3. **PDFs escaneados** sin capa de texto: el MVP los rechaza con mensaje claro; OCR queda como mejora.
4. **Calibración del scoring:** sin un conjunto de referencia evaluado por expertos, las puntuaciones son orientativas.
5. **Responsabilidad clínica:** la herramienta asiste, no sustituye la lectura crítica; aviso visible en informe y UI.

---

## 12. Plan de fases

| Fase | Entregable | Verificación |
|---|---|---|
| **1 ✔** | Arquitectura, carpetas, esquema, navegación, componentes, contratos, scoring | `tsc` sobre contratos; prueba del scoring y del detector de Patología |
| 2 | Sistema de diseño + pantallas estáticas (landing, dashboard, report) con datos DEMO marcados | Revisión visual en 4 anchos |
| 3 | Frontend funcional: navegación, formularios, estados loading/vacío/error | Playwright de navegación |
| 4 | Auth, middleware, repositorios, API de subida, JobRunner | Tests de autorización (usuario A no ve datos de B) |
| 5 | Migraciones, seed, conexión real de todas las vistas | `prisma migrate` + e2e |
| 6 | Validación y extracción de PDF + clasificación heurística | Corpus de PDFs de prueba |
| 7 | Proveedor LLM + servicios + prompts | Salidas validadas por Zod; comparación con revisión manual |
| 8 | Conectores PubMed, Europe PMC, Crossref, ClinicalTrials.gov; DOI/PMID/URL | Contrato de cada API documentada |
| 9 | Testing integral + calibración | Cobertura y conjunto de referencia |
| 10 | Deploy, monitorización, copias de seguridad | Checklist de producción |

## Despliegue (Fase 10)

La app admite dos topologías sin cambios de código:

- **Servidor Node** (`next start`): subida multipart, pipeline en el mismo proceso, rate limit en memoria.
- **Netlify** (`UPLOAD_MODE=direct`, `JOB_RUNNER=netlify`, `RATE_LIMIT_STORE=db`): subida directa al bucket, pipeline en una Background Function protegida con HMAC y con reserva atómica, rate limit en PostgreSQL.

Detalle en `docs/PHASE-10.md` y `docs/DEPLOY-NETLIFY.md`.
