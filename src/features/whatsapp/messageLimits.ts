import { WHATSAPP_DELETE_WINDOW_MS, WHATSAPP_EDIT_WINDOW_MS } from "@/constants/whatsapp";
import type { WhatsAppMessageRow } from "./types";

type Changeable = Pick<
  WhatsAppMessageRow,
  "direction" | "type" | "status" | "sentAt" | "deleted" | "sentByUserId" | "waMessageId"
>;

export interface ChangeActor {
  userId: string;
  canManage: boolean;
}

function mayChange(message: Changeable, actor: ChangeActor): boolean {
  return (
    message.direction === "outbound" &&
    message.type !== "reaction" &&
    message.status !== "pending" &&
    message.status !== "failed" &&
    !message.deleted &&
    !message.waMessageId.startsWith("pending-") &&
    (actor.canManage || message.sentByUserId === actor.userId)
  );
}

export function canEditMessage(message: Changeable, actor: ChangeActor, now: number): boolean {
  return (
    mayChange(message, actor) &&
    message.type === "text" &&
    now - Date.parse(message.sentAt) <= WHATSAPP_EDIT_WINDOW_MS
  );
}

export function canDeleteMessage(message: Changeable, actor: ChangeActor, now: number): boolean {
  return mayChange(message, actor) && now - Date.parse(message.sentAt) <= WHATSAPP_DELETE_WINDOW_MS;
}
