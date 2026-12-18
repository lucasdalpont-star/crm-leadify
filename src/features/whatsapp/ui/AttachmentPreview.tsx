"use client";

import { FileText, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import type { AttachmentKind } from "./attachments";
import { formatFileSize } from "./format";
import { WA_STRINGS } from "./strings";

export interface PendingAttachment {
  file: File;
  kind: AttachmentKind;
}

function useObjectUrl(file: File): string {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const next = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

function Thumb({
  attachment,
  url,
}: {
  attachment: PendingAttachment;
  url: string;
}): React.ReactNode {
  const { kind, file } = attachment;
  if (url === "") return <div className="h-20 w-20 rounded-md bg-muted" />;
  if (kind === "image" || kind === "sticker" || file.type.startsWith("image/"))
    return (
      // biome-ignore lint/performance/noImgElement: local object URL preview
      <img src={url} alt={file.name} className="h-20 w-20 rounded-md object-cover" />
    );
  if (kind === "video" || kind === "gif")
    return (
      <video
        src={url}
        muted
        playsInline
        preload="metadata"
        aria-label={file.name}
        className="h-20 w-20 rounded-md bg-black object-cover"
      />
    );
  if (kind === "audio" || kind === "voice")
    return (
      <div className="flex flex-col gap-1">
        {/* biome-ignore lint/a11y/useMediaCaption: voice preview before sending */}
        <audio src={url} controls preload="metadata" className="h-10 w-64 max-w-full" />
      </div>
    );
  return (
    <div className="flex h-20 w-20 items-center justify-center rounded-md bg-muted">
      <FileText aria-hidden="true" className="h-8 w-8 text-muted-foreground" />
    </div>
  );
}

export function AttachmentPreview({
  attachment,
  onRemove,
}: {
  attachment: PendingAttachment;
  onRemove: () => void;
}): React.ReactNode {
  const url = useObjectUrl(attachment.file);
  return (
    <section
      aria-label={WA_STRINGS.attachmentPreview}
      className="flex items-center gap-3 border-b bg-muted/40 p-2"
    >
      <Thumb attachment={attachment} url={url} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{attachment.file.name}</p>
        <p className="text-xs text-muted-foreground">{formatFileSize(attachment.file.size)}</p>
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="h-8 w-8 shrink-0 px-0"
        aria-label={WA_STRINGS.removeAttachment}
        onClick={onRemove}
      >
        <X aria-hidden="true" className="h-4 w-4" />
      </Button>
    </section>
  );
}
