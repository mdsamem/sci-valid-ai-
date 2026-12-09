import { createThrottledJson, LiteratureError, qs, type HttpDeps } from "./http";
import type { LiteratureQuery, LiteratureRecord } from "./types";

// ClinicalTrials.gov API v2: registros de ensayos.

interface CtStudy {
  protocolSection?: {
    identificationModule?: { nctId?: string; briefTitle?: string; officialTitle?: string };
    statusModule?: { overallStatus?: string; startDateStruct?: { date?: string } };
    sponsorCollaboratorsModule?: { leadSponsor?: { name?: string } };
    designModule?: { studyType?: string };
    conditionsModule?: { conditions?: string[] };
  };
}

const NCT_RE = /\bNCT\d{8}\b/g;
export const findNctIds = (text: string) => [...new Set(text.match(NCT_RE) ?? [])];

function toRecord(s: CtStudy): LiteratureRecord | null {
  const p = s.protocolSection;
  const id = p?.identificationModule?.nctId;
  if (!id) return null;
  const year = Number(p?.statusModule?.startDateStruct?.date?.slice(0, 4));
  return {
    source: "CLINICALTRIALS_GOV",
    sourceId: id,
    title: p?.identificationModule?.briefTitle ?? p?.identificationModule?.officialTitle ?? id,
    authors: p?.sponsorCollaboratorsModule?.leadSponsor?.name ? [p.sponsorCollaboratorsModule.leadSponsor.name] : [],
    year: Number.isFinite(year) ? year : undefined,
    url: `https://clinicaltrials.gov/study/${id}`,
    publicationTypes: p?.designModule?.studyType ? [p.designModule.studyType] : undefined,
    trialStatus: p?.statusModule?.overallStatus,
    retrievedAt: new Date().toISOString(),
  };
}

export function createClinicalTrials(deps: HttpDeps) {
  const getJson = createThrottledJson(deps, "ClinicalTrials.gov", 250);
  return {
    source: "CLINICALTRIALS_GOV" as const,
    async search(q: LiteratureQuery): Promise<LiteratureRecord[]> {
      const body = await getJson<{ studies?: CtStudy[] }>(`https://clinicaltrials.gov/api/v2/studies?${qs({ "query.term": q.text, pageSize: q.limit ?? 5, format: "json" })}`);
      return (body.studies ?? []).map(toRecord).filter((r): r is LiteratureRecord => !!r);
    },
    async getByNct(nctId: string): Promise<LiteratureRecord | null> {
      try {
        return toRecord(await getJson<CtStudy>(`https://clinicaltrials.gov/api/v2/studies/${encodeURIComponent(nctId)}?${qs({ format: "json" })}`));
      } catch (e) {
        if (e instanceof LiteratureError && e.message.endsWith("not found")) return null;
        throw e;
      }
    },
  };
}
