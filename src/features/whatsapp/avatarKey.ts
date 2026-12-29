import { WHATSAPP_MEDIA_KEY_PREFIX } from "@/constants/whatsapp";

export function avatarKeyFor(accountId: string, conversationId: string): string {
  return `${WHATSAPP_MEDIA_KEY_PREFIX}/${accountId}/avatar-${conversationId}`;
}
