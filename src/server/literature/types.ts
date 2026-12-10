// Conectores de literatura científica. Endpoints según la documentación oficial:
//  - Crossref REST API      https://www.crossref.org/documentation/retrieve-metadata/rest-api/  (GET /works/{doi}; polite pool con mailto)
//  - PubMed (NCBI E-utils)  https://www.ncbi.nlm.nih.gov/books/NBK25499/  (esearch/esummary, retmode=json, tool/email/api_key)
//  - Europe PMC REST        https://europepmc.org/RestfulWebService  (GET /webservices/rest/search, format=json, resultType)
//  - ClinicalTrials.gov v2  https://clinicaltrials.gov/data-api/api  (GET /api/v2/studies, /api/v2/studies/{nctId})

export type LiteratureSource = "PUBMED" | "EUROPE_PMC" | "CROSSREF" | "CLINICALTRIALS_GOV";

export interface LiteratureRecord {
  source: LiteratureSource;
  /** Identificador nativo (PMID, DOI, NCT…). Obligatorio: sin él no se cita. */
  sourceId: string;
  title: string;
  authors: string[];
  journal?: string;
  year?: number;
  doi?: string;
  pmid?: string;
  url: string;
  abstract?: string;
  /** Tipos de publicación (p. ej. "Systematic Review", "Randomized Controlled Trial"). */
  publicationTypes?: string[];
  /** PDF de acceso abierto, si la fuente lo informa. */
  openAccessPdfUrl?: string;
  /** Solo ensayos: estado del registro. */
  trialStatus?: string;
  retrievedAt: string; // ISO
}

export interface LiteratureQuery {
  text: string;
  limit?: number;
  /** Solo PubMed: restringir a revisiones sistemáticas. */
  systematicReviewsOnly?: boolean;
  /** Solo PubMed: orden de resultados. */
  sort?: "relevance" | "pub_date";
}
