"use client";

import { useId, useState } from "react";
import { FileUp, Hash, Link2 } from "lucide-react";
import { Badge, Card } from "@/components/ui";
import { cn } from "@/lib/cn";
import { IdentifierLookup } from "./IdentifierLookup";
import { PdfDropzone } from "./PdfDropzone";
import type { UploadMode } from "@/lib/api/client";

const TABS = [
  { key: "pdf", label: "Upload PDF", icon: FileUp, available: true },
  { key: "doi", label: "DOI", icon: Hash, available: true },
  { key: "pmid", label: "PMID", icon: Hash, available: true },
  { key: "url", label: "URL", icon: Link2, available: true },
] as const;
type TabKey = (typeof TABS)[number]["key"];


export function SourceTabs({ maxSizeMb, uploadMode }: { maxSizeMb: number; uploadMode?: UploadMode }) {
  const [tab, setTab] = useState<TabKey>("pdf");
  const id = useId();
  return (
    <Card>
      <div
        role="tablist"
        aria-label="Paper source"
        className="flex overflow-x-auto border-b border-line px-2"
        onKeyDown={(e) => {
          if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
          const i = TABS.findIndex((t) => t.key === tab);
          const next = TABS[(i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length]!;
          setTab(next.key);
          document.getElementById(`${id}-${next.key}`)?.focus();
        }}
      >
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            id={`${id}-${t.key}`}
            aria-selected={tab === t.key}
            tabIndex={tab === t.key ? 0 : -1}
            aria-controls={`${id}-panel`}
            onClick={() => setTab(t.key)}
            className={cn(
              "flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium",
              tab === t.key ? "border-brand-600 text-brand-700" : "border-transparent text-ink-muted hover:text-ink",
            )}
          >
            <t.icon className="size-4" aria-hidden /> {t.label}
            {!t.available && <Badge className="hidden sm:inline-flex">Soon</Badge>}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tab}`} className="p-5 sm:p-8">
        {tab === "pdf" ? (
          <PdfDropzone maxSizeMb={maxSizeMb} uploadMode={uploadMode} />
        ) : (
          <IdentifierLookup key={tab} kind={tab} onUploadInstead={() => setTab("pdf")} />
        )}
      </div>
    </Card>
  );
}
