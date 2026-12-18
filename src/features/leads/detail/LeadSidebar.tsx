"use client";
import { useRouter } from "next/navigation";
import type React from "react";
import { useState } from "react";
import { isSourceChannelKey, SOURCE_CHANNELS } from "@/constants/sourceChannels";
import { STRINGS } from "@/constants/strings";
import type { Organization, Person } from "@/db/schema";
import { CollapsibleSection } from "@/features/deal-workspace/CollapsibleSection";
import type { CustomFieldsSave } from "@/features/deal-workspace/sidebar/customFieldsSave";
import { FieldRow } from "@/features/deal-workspace/sidebar/FieldRow";
import { PersonSection } from "@/features/deal-workspace/sidebar/PersonSection";
import { RecordOrganizationSection } from "@/features/deal-workspace/sidebar/RecordOrganizationSection";
import { sectionHeaderActions } from "@/features/deal-workspace/sidebar/sectionActions";
import { useRefreshSupportConversations } from "@/features/intercom/useRefreshSupportConversations";
import { formatDateTime } from "@/lib/formatDateTime";
import { useViewerZone } from "@/lib/useViewerZone";
import type { CustomFieldDef } from "@/types/customFields";
import { err, ok } from "@/types/result";
import { readCsrfToken } from "@/utils/csrfCookie";
import type { LeadDetail } from "../leadRepo";
import { updateLeadAction } from "../leadServerActions";
import { LeadLabelRow } from "./LeadLabelRow";
import { LeadSummaryEditPanel } from "./LeadSummaryEditPanel";

const NONE: ReadonlySet<string> = new Set();

export function LeadSidebar({
  lead,
  owners,
  person,
  org,
  hiddenPersonFields = NONE,
  hiddenOrgFields = NONE,
  personCustomFieldDefs = [],
  organizationCustomFieldDefs = [],
  leadCustomFieldDefs = [],
  baseCurrency,
}: {
  lead: LeadDetail;
  owners: { id: string; name: string; avatarUrl?: string | null }[];
  person: Person | null;
  org: Organization | null;
  hiddenPersonFields?: ReadonlySet<string>;
  hiddenOrgFields?: ReadonlySet<string>;
  personCustomFieldDefs?: CustomFieldDef[];
  organizationCustomFieldDefs?: CustomFieldDef[];
  leadCustomFieldDefs?: CustomFieldDef[];
  baseCurrency: string;
}): React.ReactNode {
  const zone = useViewerZone();
  const router = useRouter();
  const [personBulkEditing, setPersonBulkEditing] = useState(false);
  const [organizationBulkEditing, setOrganizationBulkEditing] = useState(false);
  const refreshSupport = useRefreshSupportConversations();
  const channelName =
    lead.sourceChannel !== null && isSourceChannelKey(lead.sourceChannel)
      ? SOURCE_CHANNELS[lead.sourceChannel].name
      : (lead.sourceChannel ?? "-");

  const fieldsItem = (entity: "lead" | "person" | "organization") => [
    {
      label: STRINGS.dealSidebar.menu.customizeFields,
      onSelect: () => router.push(`/settings/fields?entity=${entity}`),
    },
  ];

  const saveLeadCustomFields: CustomFieldsSave = async (patch) => {
    const r = await updateLeadAction(
      {
        leadId: lead.id,
        expectedUpdatedAt: new Date(lead.updatedAt).toISOString(),
        customFields: patch,
      },
      readCsrfToken(),
    );
    return r.ok ? ok(r.value) : err(r.error);
  };

  return (
    <aside className="min-w-0 space-y-2">
      <CollapsibleSection
        title="Resumo"
        headerActions={sectionHeaderActions("Resumo", fieldsItem("lead"))}
      >
        <LeadSummaryEditPanel
          lead={{
            id: lead.id,
            updatedAt: lead.updatedAt,
            value: lead.value,
            ownerId: lead.ownerId,
            ownerName: lead.ownerName,
            expectedCloseDate: lead.expectedCloseDate,
          }}
          owners={owners}
        />
        <FieldRow label="Etiquetas">
          <LeadLabelRow
            leadId={lead.id}
            expectedUpdatedAt={new Date(lead.updatedAt).toISOString()}
            labels={lead.labels}
          />
        </FieldRow>
      </CollapsibleSection>

      <CollapsibleSection
        title="Origem"
        headerActions={sectionHeaderActions("Origem", fieldsItem("lead"))}
      >
        <FieldRow label="Origem">{lead.sourceOrigin.replace(/_/g, " ")}</FieldRow>
        <FieldRow label="Canal" empty={lead.sourceChannel === null}>
          {channelName}
        </FieldRow>
        <FieldRow label="ID do canal" empty={lead.sourceChannelId === null}>
          {lead.sourceChannelId ?? "-"}
        </FieldRow>
      </CollapsibleSection>

      {person !== null && (
        <PersonSection
          person={person}
          menuItems={fieldsItem("person")}
          bulkEditing={personBulkEditing}
          onStartBulk={() => setPersonBulkEditing(true)}
          onExitBulk={() => setPersonBulkEditing(false)}
          hidden={hiddenPersonFields}
          customFieldDefs={personCustomFieldDefs}
          currency={baseCurrency}
          onSaved={refreshSupport}
          showLabels
        />
      )}

      <RecordOrganizationSection
        hidden={false}
        org={org}
        orgMenuItems={fieldsItem("organization")}
        bulkEditing={organizationBulkEditing}
        onStartBulk={() => setOrganizationBulkEditing(true)}
        onExitBulk={() => setOrganizationBulkEditing(false)}
        hiddenOrgFields={hiddenOrgFields}
        organizationCustomFieldDefs={organizationCustomFieldDefs}
        currency={baseCurrency}
        customFields={lead.customFields as Record<string, unknown>}
        customFieldDefs={leadCustomFieldDefs}
        onSaveCustomFields={saveLeadCustomFields}
        detailsTitle={STRINGS.dealSidebar.sections.details}
        detailsMenuItems={fieldsItem("lead")}
      />

      <CollapsibleSection
        title="Visão geral"
        headerActions={sectionHeaderActions("Visão geral", fieldsItem("lead"))}
      >
        <FieldRow label="Criado em">
          {zone === null
            ? null
            : formatDateTime(lead.createdAt, zone, {
                year: "numeric",
                month: "numeric",
                day: "numeric",
              })}
        </FieldRow>
      </CollapsibleSection>
    </aside>
  );
}
