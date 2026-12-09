# Fase 2 — Diseño UI

## Qué incluye
- **Sistema de diseño**: tokens en `src/app/globals.css` (azul médico, neutros, semáforo, violeta exclusivo para DEMO), fuentes Inter + IBM Plex vía `next/font` (`src/app/layout.tsx`).
- **Primitivas** (`src/components/ui`): Button/ButtonLink, Card, Badge, StatusPill (semáforo con icono + texto), ProgressBar (`role="meter"`), EmptyState, Skeleton.
- **Layout**: sidebar ≥1024 px, barra superior + navegación inferior en móvil/tablet, `PageHeader`, enlace "Skip to content".
- **Pantallas**: landing, `/platform`, `/dashboard`, `/analyses/new` (interfaz de subida; funcional en Fase 3) y el SCI·VALID REPORT completo con 6 secciones (`/analyses/demo`, `/statistics`, `/bias`, `/claims`, `/pathology`, `/relevance`).
- **Modelo de vista** (`src/types/view.ts`): la UI solo consume `AnalysisView`. Hoy lo alimentan los fixtures DEMO (`src/demo/fixtures.ts`); en Fase 5 un mapper de Prisma producirá el mismo tipo.

## Reglas de transparencia aplicadas
- Toda vista con datos DEMO muestra `DemoBanner`; cada valor lleva `ProvenanceTag`.
- La puntuación global de la demo la calcula el `ScoringService` real (no está escrita a mano): con 1 alerta crítica y diseño pronóstico da 82 / Moderate-quality evidence.
- La pestaña Pathology Review solo aparece si el análisis tiene revisión de patología.
- Exportar está visible pero deshabilitado con explicación.

## Verificado
- Los componentes se renderizaron con React 19 y Tailwind 4 reales (SSR estático) y se capturaron a 390, 768 y 1440 px: sin desbordamiento horizontal.
- Typecheck de todo `src/` con TypeScript estricto (React/Next simulados con declaraciones mínimas).
- No verificado aún: `next build` (requiere `npm install`).
