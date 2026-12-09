# Pruebas de SCI·VALID AI

## Niveles
| Nivel | Comando | Qué cubre | Necesita |
|---|---|---|---|
| Tipos | `npm run typecheck` | TypeScript estricto en todo el proyecto | — |
| Unitarias + servicios | `npm test` | 86 pruebas en 12 archivos: scoring, validación, biblioteca/comparación, auth y sesiones, inspección y extracción de PDF, clasificación, pipeline con y sin IA, OpenAI (fetch falso), literatura (fetch falso), exportación PDF/Word, calibración, **contrato de repositorios en memoria** | Nada (sin red ni BD) |
| Integración | `TEST_DATABASE_URL=… npm run test:integration` | **El mismo contrato de repositorios contra PostgreSQL** (Prisma): consultas, transacciones, `_count` filtrado, JSON, caché | Una BD de pruebas migrada cuyo nombre contenga "test" |
| Navegador | `npm run test:e2e` | Flujos completos en Chrome de escritorio y móvil (Pixel 7): rutas protegidas, registro/login/logout, subida real (PDF con JavaScript rechazado; válido analizado), biblioteca y dashboard con datos reales, comparación de ejemplo, exportación PDF/Word, **auditoría de accesibilidad** de 15 páginas | `npm run dev` con BD |
| Calibración | `npm run calibrate` | Concordancia con tu juicio experto (kappa ponderado) | OpenAI + tus PDFs (ver `calibration/README.md`) |
| Todo | `npm run test:all` | Tipos + unitarias + integración + navegador | Todo lo anterior |

### Preparar la BD de pruebas
```bash
createdb scivalid_test
TEST_DATABASE_URL=postgresql://user:pass@localhost:5432/scivalid_test npx prisma migrate deploy
TEST_DATABASE_URL=postgresql://user:pass@localhost:5432/scivalid_test npm run test:integration
```
`prisma migrate deploy` usa `DATABASE_URL`; para migrar la de pruebas, ejecútalo con `DATABASE_URL` apuntando a ella.

## Principio: un contrato, dos implementaciones
`tests/contract/repositories.ts` define lo que debe cumplir cualquier almacenamiento: aislamiento por usuario, alta transaccional, ida y vuelta sin pérdidas de la evaluación completa, filtros, estadísticas y caché.
- Se ejecuta **siempre** contra la implementación en memoria, que es la que usan el resto de pruebas.
- Se ejecuta **contra PostgreSQL** cuando hay `TEST_DATABASE_URL`.

Si ambas pasan, lo probado en memoria vale también en producción.

## Prueba manual recomendada (antes de usarlo con colegas)
1. **3 PDFs reales de Patología**: uno con DOI, uno escaneado (debe rechazarse con mensaje claro) y uno a dos columnas.
2. Comprueba en cada uno: título y autores, verificación con Crossref, diseño identificado y frases de "Why this design", Patología detectada.
3. Con IA: compara hallazgos y citas con el texto. Ninguna cita debe faltar en el PDF; el sistema descarta las que no aparecen.
4. Exporta a PDF y Word y ábrelos en tu equipo.
5. Desde el móvil: subida, progreso e informe.
6. Con dos cuentas: una no debe poder ver los análisis de la otra (prueba a pegar la URL de un análisis ajeno: debe dar 404).
