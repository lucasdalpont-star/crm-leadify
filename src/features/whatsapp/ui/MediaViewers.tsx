"use client";

import { Download, FileText, MapPin, User } from "lucide-react";
import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { formatFileSize } from "./format";
import { mapsUrl } from "./linkify";
import { WA_STRINGS } from "./strings";

export function ImageThumb({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}): React.ReactNode {
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  if (failed) return <p className="text-xs">{WA_STRINGS.mediaLoadError}</p>;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`${WA_STRINGS.openFullscreen}: ${alt}`}
        className={cn(
          "block w-64 max-w-full overflow-hidden rounded-md bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          loaded ? "" : "aspect-[4/3]",
          className,
        )}
      >
        {/* biome-ignore lint/performance/noImgElement: media is served through a signed redirect */}
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={cn("w-full object-cover", loaded ? "max-h-80 h-auto" : "h-full opacity-0")}
        />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-[min(96vw,64rem)] bg-black/90 p-2 text-white">
          <DialogTitle className="sr-only">{alt}</DialogTitle>
          <DialogDescription className="sr-only">{WA_STRINGS.closeFullscreen}</DialogDescription>
          {/* biome-ignore lint/performance/noImgElement: media is served through a signed redirect */}
          <img
            src={src}
            alt={alt}
            className="mx-auto max-h-[85vh] w-auto max-w-full object-contain"
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

export function VideoPlayer({ src, mime }: { src: string; mime: string | null }): React.ReactNode {
  const [failed, setFailed] = useState(false);
  if (failed)
    return (
      <p className="text-xs">
        {WA_STRINGS.mediaLoadError}{" "}
        <a href={src} className="font-semibold underline">
          {WA_STRINGS.download}
        </a>
      </p>
    );
  return (
    <div className="aspect-video w-64 max-w-full overflow-hidden rounded-md bg-black">
      {/* biome-ignore lint/a11y/useMediaCaption: user videos carry no caption track */}
      <video
        controls
        preload="metadata"
        playsInline
        onError={() => setFailed(true)}
        className="h-full w-full"
      >
        <source src={src} type={mime ?? undefined} />
      </video>
    </div>
  );
}

export function GifPlayer({ src, mime }: { src: string; mime: string | null }): React.ReactNode {
  const [failed, setFailed] = useState(false);
  if (failed) return <p className="text-xs">{WA_STRINGS.mediaLoadError}</p>;
  if (mime?.startsWith("image/") === true) return <ImageThumb src={src} alt={WA_STRINGS.gif} />;
  return (
    <div className="aspect-video w-64 max-w-full overflow-hidden rounded-md bg-muted/60">
      <video
        autoPlay
        loop
        muted
        playsInline
        preload="metadata"
        aria-label={WA_STRINGS.gif}
        onError={() => setFailed(true)}
        className="h-full w-full object-cover"
      >
        <source src={src} type={mime ?? undefined} />
      </video>
    </div>
  );
}

export function StickerImage({ src }: { src: string }): React.ReactNode {
  const [failed, setFailed] = useState(false);
  if (failed) return <p className="text-xs">{WA_STRINGS.mediaLoadError}</p>;
  return (
    <div className="h-32 w-32 max-w-full">
      {/* biome-ignore lint/performance/noImgElement: media is served through a signed redirect */}
      <img
        src={src}
        alt={WA_STRINGS.sticker}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="h-full w-full object-contain"
      />
    </div>
  );
}

export function DocumentCard({
  src,
  name,
  sizeBytes,
}: {
  src: string;
  name: string | null;
  sizeBytes: number | null;
}): React.ReactNode {
  const size = formatFileSize(sizeBytes);
  const label = name ?? WA_STRINGS.document;
  return (
    <div className="flex w-64 max-w-full items-center gap-3 rounded-md bg-background/60 p-2">
      <FileText aria-hidden="true" className="h-8 w-8 shrink-0 opacity-70" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{label}</p>
        {size !== "" && <p className="text-xs opacity-70">{size}</p>}
      </div>
      <a
        href={src}
        download={name ?? undefined}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${WA_STRINGS.download} ${label}`}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Download aria-hidden="true" className="h-4 w-4" />
      </a>
    </div>
  );
}

export function LocationCard({
  latitude,
  longitude,
  label,
}: {
  latitude: number;
  longitude: number;
  label: string | null;
}): React.ReactNode {
  return (
    <a
      href={mapsUrl(latitude, longitude)}
      target="_blank"
      rel="noopener noreferrer"
      className="flex w-64 max-w-full items-center gap-3 rounded-md bg-background/60 p-2 hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <MapPin aria-hidden="true" className="h-8 w-8 shrink-0 opacity-70" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{label ?? WA_STRINGS.location}</span>
        <span className="block text-xs tabular-nums opacity-70">
          {latitude.toFixed(5)}, {longitude.toFixed(5)}
        </span>
        <span className="block text-xs font-semibold underline">{WA_STRINGS.openInMaps}</span>
      </span>
    </a>
  );
}

export function ContactCard({ label }: { label: string | null }): React.ReactNode {
  return (
    <div className="flex w-64 max-w-full items-center gap-3 rounded-md bg-background/60 p-2">
      <User aria-hidden="true" className="h-8 w-8 shrink-0 opacity-70" />
      <p className="min-w-0 flex-1 truncate text-sm font-medium">{label ?? WA_STRINGS.contact}</p>
    </div>
  );
}
