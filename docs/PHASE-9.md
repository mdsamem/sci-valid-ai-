# Fase 9 — Testing (y exportación del informe)

## Qué incluye
- **Exportar informe a PDF y Word** (pendiente desde el inicio): botón *Export Report* → PDF o .docx.
  - Las 12 secciones del brief: información, diseño, metodología, auditoría estadística, sesgos, claims vs evidence, Patología, relevancia, puntuación, valoración final, limitaciones y referencias.
  - Aviso según el modo: DEMO DATA / sin IA / asistido por IA.
  - Pie con descargo y paginación.
  - Lo no evaluado dice "Not assessed". Nombre de archivo seguro.
  - Archivos: `src/server/report/{model,pdf,docx}.ts`, `GET /api/analyses/:id/export?format=pdf|docx` (solo el dueño; 409 si no ha terminado).
- **Contrato de repositorios** (memoria siempre, PostgreSQL con `TEST_DATABASE_URL`): `tests/contract/repositories.ts`.
- **Configuración de Vitest** (`vitest.config.ts`, `vitest.integration.config.ts`) y scripts `test`, `test:integration`, `test:all`.
- **Arnés de calibración** (`npm run calibrate`, `calibration/README.md`): ejecuta el pipeline real sobre tus PDFs y calcula, frente a tu juicio:
  - kappa ponderado cuadrático;
  - acuerdo exacto y a ±1 nivel;
  - matriz de confusión;
  - error medio de la puntuación;
  - los desacuerdos de 2 o más niveles, uno por uno.
- **Accesibilidad**: auditoría propia de 17 páginas a 1440 y 390 px. Comprueba idioma, h1, jerarquía de encabezados, nombres accesibles, ids, contraste AA y tamaño de objetivos táctiles. Primera pasada: **15 hallazgos**, sobre todo contraste de verde, ámbar y gris en las etiquetas de estado. Corregidos ajustando los tokens de color: **0 hallazgos**. Queda como prueba e2e (`tests/e2e/a11y.spec.ts`).

## Verificado aquí
- 86 pruebas unitarias/servicio. El kappa se comprobó contra el cálculo de referencia en NumPy.
- PDF exportado revisado visualmente (4 páginas); .docx validado como ZIP con `document.xml`.
- Calibración ejecutada de punta a punta con un OpenAI simulado: genera `results.csv` y `report.md`.
- 13 recorridos de navegador sobre la vista previa, sin errores de consola.
- Las specs de Playwright compilan con los tipos reales de Playwright.

## No verificado aquí
- `npm run test:integration` contra PostgreSQL y `npm run test:e2e` contra `next dev`: requieren npm, BD y navegador en tu máquina. Están listos para ejecutarse.
- La **calibración real**: necesita tus artículos y tu valoración.
