# Fase 3 — Frontend funcional

## Qué incluye
| Área | Ruta | Estado |
|---|---|---|
| Registro / login | `/register`, `/login` | Validación Zod compartida (`src/lib/validation/auth.ts`), errores por campo con `aria-invalid`, foco al primer error, mostrar/ocultar contraseña. El envío llega al backend, que responde 501 hasta Fase 4. |
| Subida de PDF | `/analyses/new` | Arrastrar y soltar o teclado; valida tipo, tamaño y firma `%PDF-` en el navegador (`src/lib/validation/upload.ts`, reutilizable en servidor); subida con progreso real (XHR) y cancelación. |
| Procesamiento | `/analyses/[id]/processing` | 8 pasos, sondeo cada 2 s con backoff exponencial, se detiene en estados finales o errores definitivos, redirige al informe. Los IDs `demo*` ejecutan una corrida DEMO rotulada (temporizador, sin análisis). |
| Biblioteca | `/library` | Filtros (título, score, fecha, especialidad, diseño, estado, orden) en la URL mediante formulario GET: funciona sin JavaScript, enlaces compartibles. Estados vacío y "sin resultados". |
| Comparar | `/compare?ids=a&ids=b` | 2–4 análisis; barras por dimensión y veredicto determinista (`src/lib/compare.ts`): calidad metodológica = media de metodología, estadística, sesgo y validez interna; empate si la diferencia es < 3 puntos. |
| Ajustes | `/settings` | Estado de integraciones (solo booleanos, nunca claves) que decide REAL vs DEMO. |
| Loading / error | `(app)/loading.tsx`, `(app)/error.tsx` | Esqueletos y pantalla de error con reintento. |

Contratos HTTP en `src/types/api.ts`; cliente en `src/lib/api/client.ts`. Los handlers de `src/app/api/**` devuelven `501 not_implemented` con mensaje claro hasta Fase 4.

El informe se movió a un grupo de rutas `analyses/[id]/(report)/` para que la pantalla de procesamiento no herede la cabecera ni las pestañas del informe.

## Verificado
- 18 pruebas unitarias (scoring, validación, biblioteca, comparación) — todas pasan.
- 9 flujos en navegador real (Chrome) sobre la vista previa hidratada, a 390 px: registro, login, subida (3 casos de rechazo/aceptación + error 501), pestañas con teclado, corrida DEMO completa con redirección, límite de comparación, página activa, filtros y estado vacío. Sin errores de hidratación ni de consola.
- Los mismos flujos están en `tests/e2e/frontend.spec.ts` para correr contra `next dev` (`npm run test:e2e`).
- Sin desbordamiento horizontal a 390 y 1440 px.

## Pendiente
- `next build` no se ha ejecutado aquí (sin acceso a npm).
- Middleware y sesión: Fase 4.
