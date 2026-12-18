"use client";

import { UserPlus } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Switch } from "@/components/ui/Switch";
import { CLIPBOARD_STRINGS } from "@/constants/clipboard";
import { ERROR_IDS } from "@/constants/errorIds";
import { inviteUserAction } from "@/features/identity/actions/invite";
import { deniedContent } from "@/features/permissions/deniedMessage";
import { useCopyToClipboard } from "@/lib/clipboard/useCopyToClipboard";
import { isValidEmail } from "@/lib/isValidEmail";
import type { ClientError } from "@/types/actionResult";
import { readCsrfToken } from "@/utils/csrfCookie";

const T = {
  emailMissing: "Informe um e-mail.",
  emailInvalid: "Informe um e-mail válido.",
  nameMissing: "Informe um nome.",
  emailLabel: "E-mail",
  emailPlaceholder: "pessoa@exemplo.com",
  nameLabel: "Nome",
  namePlaceholder: "Nome completo",
  admin: "Admin",
  invite: "Convidar",
  inviting: "Convidando...",
  inviteLinkLabel: "Link de convite",
  copy: "Copiar link",
  copied: "Copiado",
} as const;

function noEmailNotice(name: string, email: string): string {
  return `Nenhum e-mail é enviado automaticamente. Compartilhe o link de acesso abaixo com ${name} (${email}), que entra com o Google usando esse endereço.`;
}

const MESSAGES: Record<string, string> = {
  [ERROR_IDS.AUTH_EMAIL_TAKEN]: "Este e-mail já está cadastrado.",
  [ERROR_IDS.AUTH_CSRF]: "Sua sessão expirou. Atualize a página e tente novamente.",
  [ERROR_IDS.AUTH_INVITE_INPUT_INVALID]: "Informe um e-mail e um nome válidos.",
};

function inviteErrorMessage(error: ClientError): string {
  if (error.id === ERROR_IDS.PERM_DENIED) return deniedContent(error.denial).body;
  return MESSAGES[error.id] ?? "Algo deu errado. Tente novamente.";
}

interface FieldErrors {
  email: string | null;
  name: string | null;
}

const NO_FIELD_ERRORS: FieldErrors = { email: null, name: null };

function validate(email: string, name: string): FieldErrors {
  return {
    email: email.length === 0 ? T.emailMissing : isValidEmail(email) ? null : T.emailInvalid,
    name: name.length === 0 ? T.nameMissing : null,
  };
}

interface Props {
  onInvited: () => void;
}

export function InviteUserForm({ onInvited }: Props): React.ReactElement {
  const emailRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>(NO_FIELD_ERRORS);
  const [invited, setInvited] = useState<{ name: string; email: string } | null>(null);
  const { status: copyStatus, copy } = useCopyToClipboard();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    const email = emailRef.current?.value.trim() ?? "";
    const name = nameRef.current?.value.trim() ?? "";
    const invalid = validate(email, name);
    setFieldErrors(invalid);
    if (invalid.email !== null || invalid.name !== null) return;
    setError(null);
    const csrf = readCsrfToken();
    startTransition(async () => {
      const result = await inviteUserAction(csrf, { email, name, isAdmin });
      if (!result.ok) {
        setError(inviteErrorMessage(result.error));
        return;
      }
      if (emailRef.current !== null) emailRef.current.value = "";
      if (nameRef.current !== null) nameRef.current.value = "";
      setIsAdmin(false);
      setInvited({ name, email });
      onInvited();
    });
  }

  const loginUrl = typeof window === "undefined" ? "/login" : `${window.location.origin}/login`;

  const copyLabel = {
    idle: T.copy,
    copied: T.copied,
    failed: CLIPBOARD_STRINGS.failedLabel,
  }[copyStatus];

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="overflow-hidden rounded-lg border bg-card shadow-sm"
    >
      <div className="flex items-start gap-3 border-b px-5 py-4">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-muted-foreground">
          <UserPlus className="size-4" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-sm font-semibold">Convidar um usuário</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Adicione alguém da equipe e escolha se essa pessoa pode gerenciar as configurações da
            empresa.
          </p>
        </div>
      </div>
      <div className="space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="invite-email" className="text-sm font-medium">
              {T.emailLabel}
            </label>
            <Input
              ref={emailRef}
              id="invite-email"
              type="email"
              required
              aria-invalid={fieldErrors.email !== null}
              aria-describedby={fieldErrors.email !== null ? "invite-email-error" : undefined}
              placeholder={T.emailPlaceholder}
              className="w-full px-3"
              disabled={isPending}
            />
            {fieldErrors.email !== null && (
              <p id="invite-email-error" role="alert" className="text-sm text-red-600">
                {fieldErrors.email}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="invite-name" className="text-sm font-medium">
              {T.nameLabel}
            </label>
            <Input
              ref={nameRef}
              id="invite-name"
              type="text"
              required
              maxLength={120}
              aria-invalid={fieldErrors.name !== null}
              aria-describedby={fieldErrors.name !== null ? "invite-name-error" : undefined}
              placeholder={T.namePlaceholder}
              className="w-full px-3"
              disabled={isPending}
            />
            {fieldErrors.name !== null && (
              <p id="invite-name-error" role="alert" className="text-sm text-red-600">
                {fieldErrors.name}
              </p>
            )}
          </div>
        </div>
        <span className="flex items-center gap-2 text-sm">
          <Switch checked={isAdmin} onCheckedChange={setIsAdmin} label={T.admin} />
          {T.admin}
        </span>
        {error !== null && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        {invited !== null && (
          <div role="status" className="flex flex-col gap-2 rounded-md border bg-muted/40 p-3">
            <p className="text-sm text-muted-foreground">
              {noEmailNotice(invited.name, invited.email)}
            </p>
            <div className="flex items-center gap-2">
              <Input
                readOnly
                aria-label={T.inviteLinkLabel}
                value={loginUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="min-w-0 flex-1 bg-background"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0"
                onClick={() => void copy(loginUrl)}
              >
                {copyLabel}
              </Button>
            </div>
          </div>
        )}
      </div>
      <div className="flex justify-end border-t bg-muted/20 px-5 py-3">
        <Button type="submit" disabled={isPending}>
          {isPending ? T.inviting : T.invite}
        </Button>
      </div>
    </form>
  );
}
