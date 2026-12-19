"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import {
  WHATSAPP_BULK_DEFAULT_DAILY_LIMIT,
  WHATSAPP_BULK_DEFAULT_INTERVAL_MAX_SECONDS,
  WHATSAPP_BULK_DEFAULT_INTERVAL_MIN_SECONDS,
  WHATSAPP_BULK_DEFAULT_WINDOW_END_HOUR,
  WHATSAPP_BULK_DEFAULT_WINDOW_START_HOUR,
} from "@/constants/whatsappBulk";
import { trpc } from "@/lib/trpc-client";
import type { UploadPreview } from "../../bulk/analyze";
import { parseSheetCsv } from "../../bulk/csv";
import { variableKey } from "../../bulk/template";
import { BulkWarning } from "./BulkCampaignList";
import { BulkPreviewPanel } from "./BulkPreviewPanel";
import { BULK_PATH, BULK_STRINGS, bulkCampaignHref } from "./bulkStrings";
import { TemplateDownload } from "./TemplateDownload";

interface SettingsState {
  min: string;
  max: string;
  daily: string;
  start: string;
  end: string;
}

const DEFAULT_SETTINGS: SettingsState = {
  min: String(WHATSAPP_BULK_DEFAULT_INTERVAL_MIN_SECONDS),
  max: String(WHATSAPP_BULK_DEFAULT_INTERVAL_MAX_SECONDS),
  daily: String(WHATSAPP_BULK_DEFAULT_DAILY_LIMIT),
  start: String(WHATSAPP_BULK_DEFAULT_WINDOW_START_HOUR),
  end: String(WHATSAPP_BULK_DEFAULT_WINDOW_END_HOUR),
};

function toSettings(s: SettingsState) {
  return {
    intervalMinSeconds: Number(s.min),
    intervalMaxSeconds: Number(s.max),
    dailyLimit: Number(s.daily),
    windowStartHour: Number(s.start),
    windowEndHour: Number(s.end),
  };
}

function SettingsFields({
  value,
  onChange,
}: {
  value: SettingsState;
  onChange: (next: SettingsState) => void;
}): React.ReactNode {
  const field = (key: keyof SettingsState, label: string) => (
    <label htmlFor={`bulk-${key}`} className="space-y-1 text-sm">
      <span>{label}</span>
      <Input
        id={`bulk-${key}`}
        type="number"
        inputMode="numeric"
        value={value[key]}
        onChange={(e) => onChange({ ...value, [key]: e.target.value })}
      />
    </label>
  );
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{BULK_STRINGS.settings}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {field("min", BULK_STRINGS.intervalMin)}
        {field("max", BULK_STRINGS.intervalMax)}
        {field("daily", BULK_STRINGS.dailyLimit)}
        {field("start", BULK_STRINGS.windowStart)}
        {field("end", BULK_STRINGS.windowEnd)}
      </div>
      <p className="text-xs text-muted-foreground">{BULK_STRINGS.settingsHelp}</p>
    </fieldset>
  );
}

export function BulkNewCampaign(): React.ReactNode {
  const router = useRouter();
  const accounts = (trpc.whatsapp.accounts.useQuery().data ?? []).filter(
    (a) => a.status === "connected",
  );
  const [accountId, setAccountId] = useState("");
  const [name, setName] = useState("");
  const [fileName, setFileName] = useState("");
  const [csv, setCsv] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rowCount, setRowCount] = useState(0);
  const [template, setTemplate] = useState("");
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [preview, setPreview] = useState<UploadPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const previewM = trpc.whatsapp.bulk.preview.useMutation();
  const createM = trpc.whatsapp.bulk.create.useMutation();
  const ready = accountId !== "" && csv !== "" && template.trim() !== "";

  const onFile = async (file: File | undefined): Promise<void> => {
    if (file === undefined) return;
    const text = await file.text();
    const parsed = parseSheetCsv(text);
    setCsv(text);
    setFileName(file.name);
    setHeaders(parsed.headers.filter((h) => variableKey(h) !== ""));
    setRowCount(parsed.rows.length);
    setPreview(null);
    setError(parsed.rows.length === 0 ? BULK_STRINGS.fileEmpty : null);
  };

  const showPreview = (): void => {
    setError(null);
    previewM.mutate(
      { accountId, csv, template },
      {
        onSuccess: setPreview,
        onError: (e) => setError(`${BULK_STRINGS.previewFailed} ${e.message}`),
      },
    );
  };

  const create = (): void => {
    setError(null);
    createM.mutate(
      {
        accountId,
        csv,
        template,
        name: name.trim() === "" ? fileName : name.trim(),
        settings: toSettings(settings),
      },
      {
        onSuccess: (r) => router.push(bulkCampaignHref(r.id)),
        onError: (e) => setError(`${BULK_STRINGS.createFailed} ${e.message}`),
      },
    );
  };

  return (
    <div className="h-full space-y-4 overflow-y-auto p-4">
      <Link href={BULK_PATH} className="text-sm text-muted-foreground hover:underline">
        {BULK_STRINGS.back}
      </Link>
      <h1 className="text-lg font-semibold">{BULK_STRINGS.newCampaign}</h1>
      <BulkWarning />
      <div className="space-y-1 text-sm">
        <span id="bulk-account">{BULK_STRINGS.account}</span>
        <Select
          ariaLabel={BULK_STRINGS.account}
          value={accountId}
          onChange={setAccountId}
          placeholder={BULK_STRINGS.accountPlaceholder}
          options={accounts.map((a) => ({ value: a.id, label: a.displayName }))}
          triggerClassName="w-full"
        />
        {accounts.length === 0 && (
          <p className="text-xs text-muted-foreground">{BULK_STRINGS.noConnected}</p>
        )}
      </div>
      <label htmlFor="bulk-name" className="block space-y-1 text-sm">
        <span>{BULK_STRINGS.name}</span>
        <Input
          id="bulk-name"
          value={name}
          maxLength={120}
          placeholder={BULK_STRINGS.namePlaceholder}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <TemplateDownload />
      <label htmlFor="bulk-file" className="block space-y-1 text-sm">
        <span>{BULK_STRINGS.chooseFile}</span>
        <Input
          id="bulk-file"
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
      </label>
      {fileName !== "" && (
        <p className="text-xs text-muted-foreground">{BULK_STRINGS.fileRead(fileName, rowCount)}</p>
      )}
      <label htmlFor="bulk-message" className="block space-y-1 text-sm">
        <span>{BULK_STRINGS.message}</span>
        <Textarea
          id="bulk-message"
          value={template}
          rows={6}
          placeholder={BULK_STRINGS.messagePlaceholder}
          onChange={(e) => {
            setTemplate(e.target.value);
            setPreview(null);
          }}
        />
      </label>
      {headers.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs text-muted-foreground">{BULK_STRINGS.variables}</p>
          <div className="flex flex-wrap gap-1.5">
            {[...headers.map(variableKey), BULK_STRINGS.firstNameVariable].map((key) => (
              <Button
                key={key}
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setTemplate((t) => `${t}{{${key}}}`)}
              >
                {`{{${key}}}`}
              </Button>
            ))}
          </div>
        </div>
      )}
      <SettingsFields value={settings} onChange={setSettings} />
      {error !== null && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {preview !== null && <BulkPreviewPanel preview={preview} />}
      <div className="flex gap-2">
        <Button variant="outline" disabled={!ready || previewM.isPending} onClick={showPreview}>
          {previewM.isPending ? BULK_STRINGS.previewing : BULK_STRINGS.preview}
        </Button>
        <Button
          disabled={!ready || preview === null || preview.validCount === 0 || createM.isPending}
          onClick={create}
        >
          {createM.isPending ? BULK_STRINGS.creating : BULK_STRINGS.create}
        </Button>
      </div>
    </div>
  );
}
