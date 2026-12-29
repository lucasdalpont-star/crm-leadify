import { AlertTriangle } from "lucide-react";
import type { WhatsAppMessageRow } from "../types";
import { AudioPlayer } from "./AudioPlayer";
import { LinkifiedText } from "./LinkifiedText";
import {
  ContactCard,
  DocumentCard,
  GifPlayer,
  ImageThumb,
  LocationCard,
  StickerImage,
  VideoPlayer,
} from "./MediaViewers";
import { WA_STRINGS } from "./strings";

function Caption({ text }: { text: string | null }): React.ReactNode {
  if (text === null || text.trim() === "") return null;
  return <LinkifiedText text={text} />;
}

function MediaFailed(): React.ReactNode {
  return (
    <p className="flex items-start gap-1.5 text-xs">
      <AlertTriangle aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{WA_STRINGS.mediaFailed}</span>
    </p>
  );
}

function Unsupported(): React.ReactNode {
  return (
    <p className="text-xs italic opacity-70">
      {WA_STRINGS.unsupported}. {WA_STRINGS.unsupportedHint}
    </p>
  );
}

function MediaBody({ message }: { message: WhatsAppMessageRow }): React.ReactNode {
  const media = message.media;
  if (media === null) return message.mediaFailed ? <MediaFailed /> : null;
  const outbound = message.direction === "outbound";
  switch (message.type) {
    case "image":
      return <ImageThumb src={media.url} alt={media.name ?? WA_STRINGS.image} />;
    case "video":
      return <VideoPlayer src={media.url} mime={media.mime} />;
    case "gif":
      return <GifPlayer src={media.url} mime={media.mime} />;
    case "sticker":
      return media.mime === null || media.mime.startsWith("image/") ? (
        <StickerImage src={media.url} />
      ) : (
        <p className="text-xs italic opacity-70">{WA_STRINGS.stickerUnviewable}</p>
      );
    case "audio":
    case "voice":
      return (
        <AudioPlayer
          src={media.url}
          seconds={media.seconds}
          voice={message.type === "voice"}
          outbound={outbound}
          downloadName={media.name}
        />
      );
    case "document":
      return <DocumentCard src={media.url} name={media.name} sizeBytes={media.sizeBytes} />;
    case "text":
    case "contact":
    case "location":
    case "reaction":
    case "unsupported":
      return null;
  }
}

const MEDIA_TYPES = new Set(["image", "video", "gif", "audio", "voice", "document", "sticker"]);

export function MessageContent({ message }: { message: WhatsAppMessageRow }): React.ReactNode {
  if (message.type === "reaction") return null;
  if (message.type === "text") return <Caption text={message.text} />;
  if (message.type === "unsupported") return <Unsupported />;
  if (message.type === "location")
    return message.latitude !== null && message.longitude !== null ? (
      <div className="space-y-1">
        <LocationCard
          latitude={message.latitude}
          longitude={message.longitude}
          label={message.text}
        />
      </div>
    ) : (
      <Caption text={message.text ?? WA_STRINGS.location} />
    );
  if (message.type === "contact") return <ContactCard label={message.text} />;
  if (MEDIA_TYPES.has(message.type))
    return (
      <div className="space-y-1.5">
        <MediaBody message={message} />
        {message.type !== "sticker" && message.type !== "audio" && message.type !== "voice" && (
          <Caption text={message.text} />
        )}
      </div>
    );
  return <Unsupported />;
}
