export const PHONE_LABELS = ["Work", "Mobile", "Home", "Other"] as const;
export const EMAIL_LABELS = ["Work", "Home", "Other"] as const;

const LABEL_TEXT: Readonly<Record<string, string>> = {
  Work: "Trabalho",
  Mobile: "Celular",
  Home: "Casa",
  Other: "Outro",
};

export function contactPointLabelText(label: string): string {
  return LABEL_TEXT[label] ?? label;
}

export type PhoneLabel = (typeof PHONE_LABELS)[number];
export type EmailLabel = (typeof EMAIL_LABELS)[number];
