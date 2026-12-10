# SCI·VALID AI — Scientific Evidence Validation

*AI-assisted critical appraisal of scientific evidence.* Primera especialidad: Anatomía Patológica.

**Nuevo: evaluador de temas de tesis y redactor de tesis (TesisLab integrado)** para residentes ([`docs/THESIS.md`](docs/THESIS.md)).

**Estado: Fases 1–10 completas.** IA (OpenAI), literatura científica, exportación PDF/Word, batería de pruebas y despliegue en Netlify ([`docs/DEPLOY-NETLIFY.md`](docs/DEPLOY-NETLIFY.md)). Pruebas: [`docs/TESTING.md`](docs/TESTING.md). Notas por fase en `docs/PHASE-*.md`.

- Arquitectura completa, mapa de navegación y diseño de componentes: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- Esquema de base de datos: [`prisma/schema.prisma`](prisma/schema.prisma)
- Contratos de servicios: `src/server/ai/services/contracts.ts`, `src/server/literature/types.ts`, `src/server/storage/types.ts`, `src/specialties/types.ts`
- Scoring determinista: `src/server/scoring/scoring.ts`
- Módulo de Patología: `src/specialties/pathology/module.ts`

## Arranque

```bash
cp .env.example .env.local   # completar DATABASE_URL
npm install
npx prisma validate && npx prisma migrate dev --name init
npm run db:seed
npm run dev
```

Con `LLM_PROVIDER="mock"` todos los análisis se crean en **modo DEMO** y se muestran marcados como tales.
