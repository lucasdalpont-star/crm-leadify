import type React from "react";
import { PILL_TAB, Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { HistoryFeed } from "@/features/deal-workspace/HistoryFeed";
import { historyTabLabel } from "@/features/deal-workspace/historyTabCounts";
import type { HistoryItem } from "@/features/deal-workspace/historyTimeline";
import type { DraftSummary } from "@/features/email/draftRepo";
import type { EmailCardScope } from "@/features/email/EmailTimelineCard";
import { FileAttachments } from "@/features/files/FileAttachments";
import { WA_STRINGS } from "@/features/whatsapp/ui/strings";
import { DEAL_X_STRINGS } from "@/features/x-dms/strings";

export type HistoryTab =
  | "all"
  | "activities"
  | "notes"
  | "email"
  | "x"
  | "whatsapp"
  | "files"
  | "changelog";

const TAB_LABELS: Record<HistoryTab, string> = {
  all: "Tudo",
  activities: "Atividades",
  notes: "Notas",
  email: "E-mail",
  files: "Arquivos",
  changelog: "Histórico de alterações",
  x: DEAL_X_STRINGS.tab,
  whatsapp: WA_STRINGS.dealCard.tab,
};

const EMPTY_LABELS: Partial<Record<HistoryTab, string>> = {
  all: "Nenhum histórico ainda.",
  activities: "Nenhuma atividade ainda.",
  notes: "Nenhuma nota ainda.",
  changelog: "Nenhuma alteração registrada ainda.",
  email: "Nenhum e-mail vinculado a este negócio ainda.",
  x: DEAL_X_STRINGS.empty,
  whatsapp: WA_STRINGS.dealCard.empty,
};

const BASE_TABS_BEFORE: HistoryTab[] = ["all", "activities", "notes", "email"];
const BASE_TABS_AFTER: HistoryTab[] = ["files", "changelog"];

export function visibleHistoryTabs(showX: boolean, showWhatsApp: boolean): HistoryTab[] {
  return [
    ...BASE_TABS_BEFORE,
    ...(showWhatsApp ? (["whatsapp"] as const) : []),
    ...(showX ? (["x"] as const) : []),
    ...BASE_TABS_AFTER,
  ];
}

interface HistoryTypeTabsProps {
  tab: HistoryTab;
  onTab: (t: HistoryTab) => void;
  counts: Partial<Record<HistoryTab, number>>;
  items: Record<HistoryTab, HistoryItem[]>;
  dealId: string;
  onActivityChanged?: () => void;
  onNoteChanged?: () => void;
  onEditActivity?: (activityId: string) => void;
  emailScope?: EmailCardScope;
  emailEmptyLabel?: string;
  onEmailChanged?: () => void;
  onResumeDraft?: (draft: DraftSummary) => void;
  onDraftChanged?: () => void;
  showXTab?: boolean;
  xEmptyLabel?: string;
  showWhatsAppTab?: boolean;
  whatsAppEmptyLabel?: string;
}

export function HistoryTypeTabs({
  tab,
  onTab,
  counts,
  items,
  dealId,
  onActivityChanged,
  onNoteChanged,
  onEditActivity,
  emailScope,
  emailEmptyLabel,
  onEmailChanged,
  onResumeDraft,
  onDraftChanged,
  showXTab = false,
  xEmptyLabel,
  showWhatsAppTab = false,
  whatsAppEmptyLabel,
}: HistoryTypeTabsProps): React.ReactNode {
  return (
    <Tabs value={tab} onValueChange={(v) => onTab(v as HistoryTab)}>
      <TabsList className="flex-wrap gap-1">
        {visibleHistoryTabs(showXTab, showWhatsAppTab).map((t) => (
          <TabsTrigger key={t} value={t} className={PILL_TAB}>
            {historyTabLabel(TAB_LABELS[t], counts[t])}
          </TabsTrigger>
        ))}
      </TabsList>

      <div className="pt-4">
        {tab === "files" && <FileAttachments entityType="deal" entityId={dealId} readOnly />}
        {tab !== "files" && (
          <HistoryFeed
            items={items[tab]}
            emptyLabel={
              (tab === "email" ? emailEmptyLabel : undefined) ??
              (tab === "x" ? xEmptyLabel : undefined) ??
              (tab === "whatsapp" ? whatsAppEmptyLabel : undefined) ??
              EMPTY_LABELS[tab] ??
              "Nenhum histórico ainda."
            }
            onActivityChanged={onActivityChanged}
            onNoteChanged={onNoteChanged}
            onEditActivity={onEditActivity}
            emailScope={emailScope}
            onEmailChanged={onEmailChanged}
            onResumeDraft={onResumeDraft}
            onDraftChanged={onDraftChanged}
          />
        )}
      </div>
    </Tabs>
  );
}
