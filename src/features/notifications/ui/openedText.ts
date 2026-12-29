import { STRINGS } from "@/constants/strings";

const L = STRINGS.notifications;

export function openedText(payload: Record<string, unknown>): string {
  const { contactName, dealTitle } = payload;
  if (typeof contactName !== "string" || contactName === "") return L.labels.email_open;
  const who = `${contactName} ${L.openAlert.openedSuffix}`;
  return typeof dealTitle === "string" && dealTitle !== "" ? `${who} · ${dealTitle}` : who;
}
