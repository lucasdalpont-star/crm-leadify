import {
  WHATSAPP_STICKER_FILE_NAME,
  WHATSAPP_STICKER_MIME,
  WHATSAPP_STICKER_SIZE,
} from "@/constants/whatsapp";

export function stickerFrame(
  width: number,
  height: number,
): { x: number; y: number; width: number; height: number } {
  const scale = WHATSAPP_STICKER_SIZE / Math.max(width, height);
  const fitted = { width: Math.round(width * scale), height: Math.round(height * scale) };
  return {
    x: Math.round((WHATSAPP_STICKER_SIZE - fitted.width) / 2),
    y: Math.round((WHATSAPP_STICKER_SIZE - fitted.height) / 2),
    ...fitted,
  };
}

export async function toStickerFile(source: File): Promise<File | null> {
  const bitmap = await createImageBitmap(source).catch(() => null);
  if (bitmap === null) return null;
  const ready =
    source.type === WHATSAPP_STICKER_MIME &&
    bitmap.width === WHATSAPP_STICKER_SIZE &&
    bitmap.height === WHATSAPP_STICKER_SIZE;
  if (ready) return source;
  const canvas = document.createElement("canvas");
  canvas.width = WHATSAPP_STICKER_SIZE;
  canvas.height = WHATSAPP_STICKER_SIZE;
  const frame = stickerFrame(bitmap.width, bitmap.height);
  canvas.getContext("2d")?.drawImage(bitmap, frame.x, frame.y, frame.width, frame.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, WHATSAPP_STICKER_MIME),
  );
  if (blob === null) return null;
  const extension = blob.type.split("/")[1] ?? "png";
  return new File([blob], `${WHATSAPP_STICKER_FILE_NAME}.${extension}`, { type: blob.type });
}
