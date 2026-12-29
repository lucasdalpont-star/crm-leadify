"use client";

import { ImagePlus, Star, Sticker } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/Popover";
import { trpc } from "@/lib/trpc-client";
import { validateAttachment } from "./attachments";
import { toStickerFile } from "./stickerImage";
import { WA_STRINGS } from "./strings";

function Collection({
  conversationId,
  onSent,
}: {
  conversationId: string;
  onSent: () => void;
}): React.ReactNode {
  const utils = trpc.useUtils();
  const stickers = trpc.whatsapp.stickers.useQuery({ conversationId });
  const send = trpc.whatsapp.sendSticker.useMutation({
    onSuccess: (result) => {
      if (result.status === "failed") toast.error(result.error ?? WA_STRINGS.stickerFailed);
      void utils.whatsapp.conversation.invalidate();
      void utils.whatsapp.dealMessages.invalidate();
      void utils.whatsapp.list.invalidate();
      onSent();
    },
    onError: () => {
      toast.error(WA_STRINGS.stickerFailed);
    },
  });
  if (stickers.data === undefined)
    return <p className="p-2 text-sm text-muted-foreground">{WA_STRINGS.loading}</p>;
  if (stickers.data.length === 0)
    return <p className="p-2 text-sm text-muted-foreground">{WA_STRINGS.stickerEmpty}</p>;
  return (
    <ul className="grid max-h-56 grid-cols-4 gap-1 overflow-y-auto">
      {stickers.data.map((item) => (
        <li key={item.messageId} className="relative">
          <button
            type="button"
            aria-label={WA_STRINGS.stickerSend}
            disabled={send.isPending}
            onClick={() => send.mutate({ conversationId, stickerMessageId: item.messageId })}
            className="flex aspect-square w-full items-center justify-center rounded p-1 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          >
            {/* biome-ignore lint/performance/noImgElement: media is served through a signed redirect */}
            <img src={item.url} alt="" loading="lazy" className="h-full w-full object-contain" />
          </button>
          {item.favorite && (
            <Star
              aria-hidden="true"
              className="pointer-events-none absolute top-0.5 right-0.5 h-3 w-3 fill-current text-primary"
            />
          )}
        </li>
      ))}
    </ul>
  );
}

export function StickerPicker({
  conversationId,
  onUpload,
}: {
  conversationId: string;
  onUpload: (file: File) => void;
}): React.ReactNode {
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement | null>(null);

  async function upload(source: File | undefined): Promise<void> {
    if (source === undefined) return;
    const file = await toStickerFile(source);
    const problem =
      file === null ? WA_STRINGS.stickerUnreadable : validateAttachment(file, "sticker");
    if (file === null || problem !== null) {
      toast.error(problem);
      return;
    }
    onUpload(file);
    setOpen(false);
  }

  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="sticker-upload"
        className="hidden"
        onChange={(event) => {
          void upload(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={WA_STRINGS.stickers}
            title={WA_STRINGS.stickers}
            className="h-9 w-9 shrink-0 px-0"
          >
            <Sticker aria-hidden="true" className="h-5 w-5" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" side="top" className="w-[19rem] max-w-[calc(100vw-1rem)]">
          <div className="space-y-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full"
              onClick={() => input.current?.click()}
            >
              <ImagePlus aria-hidden="true" className="h-4 w-4" />
              {WA_STRINGS.stickerUpload}
            </Button>
            <Collection conversationId={conversationId} onSent={() => setOpen(false)} />
          </div>
        </PopoverContent>
      </Popover>
    </>
  );
}
