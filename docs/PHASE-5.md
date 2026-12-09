# Fase 5 — Base de datos completa

## Qué incluye
| Pieza | Dónde | Notas |
|---|---|---|
| Evaluación completa persistida | `analyses.systemSaveEvaluation` (Prisma y memoria) | Hallazgos, claims, auditoría estadística, sesgos (con etiqueta), relevancia, revisión de especialidad (JSON validado por el módulo), "Can I trust" y referencias. Idempotente: reemplaza todo en una transacción. Las referencias sin DOI/PMID/URL no se guardan. Es la ruta que usará la IA en la Fase 7. |
| Informe | `src/server/mappers/analysis-view.ts` | Lee todo lo anterior; las pestañas muestran datos reales o "Not assessed". |
| Dashboard | `/dashboard` | Totales, media de puntuación (solo análisis puntuados), alta evidencia (≥80), alertas críticas y los 5 recientes, calculados en la BD por usuario. Cuenta nueva ⇒ bienvenida con "Upload a PDF" y "See an example report". |
| Biblioteca | `/library` + `src/server/repositories/library-where.ts` | Los filtros de la URL se traducen a `where`/`orderBy` de Prisma (sin puntuación siempre al final). Opciones de especialidad y diseño según lo que existe en tu biblioteca. |
| Comparar | `/compare` | Solo tus análisis completados. Con menos de dos, ofrece `?sample=1` para probar con ejemplos, sin mezclarlos con tus datos. |
| Registros de ejemplo | `analyses.isSample` | Los ejemplos se marcan en BD. La insignia distingue **Demo data** (ejemplo) de **No AI model** (tu artículo sin IA). Los ejemplos nunca entran en las estadísticas de una cuenta normal. |
| Seed | `prisma/seed.ts` | Crea el catálogo de especialidades. Con `SEED_DEMO_EMAIL` y `SEED_DEMO_PASSWORD` crea además una cuenta de desarrollo con los 4 ejemplos completos (se niega en producción). Idempotente. |

## Migración y seed
```bash
npx prisma migrate dev --name phase5_full_db
npm run db:seed
# opcional, cuenta de desarrollo con ejemplos:
SEED_DEMO_EMAIL=dev@example.org SEED_DEMO_PASSWORD=unaClaveLarga2026 npm run db:seed
```

## Verificado aquí
- 47 pruebas: guardar → leer → vista conserva todos los apartados del informe; biblioteca (filtros, orden, límite, conteo de alertas), estadísticas y facetas; aislamiento entre usuarios; traducción de filtros a Prisma.
- Vista previa poblada con el **pipeline real** sobre 6 artículos sintéticos: el dashboard y la biblioteca se renderizan desde el repositorio (en memoria). 11 recorridos de navegador en verde.
- Typecheck estricto de `src/` y del seed.

## No verificado aquí
- Consultas Prisma contra PostgreSQL real (no hay npm en este entorno): `findWithPaper` con todas las relaciones, `listSummaries` con `_count` filtrado, `stats`, `facets`, `systemSaveEvaluation`. Las pruebas e2e (`npm run test:e2e`) las ejercitan en tu máquina.
