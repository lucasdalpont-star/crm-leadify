import { env } from "@/config/env";

const IMAGE_TAG = /<img\b[^>]*>/gi;

export function withoutOwnPixel(html: string): string {
  const marker = `${env.BASE_URL}/t/open/`;
  return html.replace(IMAGE_TAG, (tag) => (tag.includes(marker) ? "" : tag));
}
