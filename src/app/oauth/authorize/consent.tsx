import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";

interface ConsentProps {
  action: string;
  clientName: string;
  redirectUri: string;
}

function redirectDisplay(redirectUri: string): string {
  try {
    const url = new URL(redirectUri);
    return url.host === "" ? url.protocol.replace(/:$/, "") : url.host;
  } catch {
    return redirectUri;
  }
}

export function Consent({ action, clientName, redirectUri }: ConsentProps): React.ReactElement {
  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/30 p-6">
      <section className="w-full max-w-md space-y-6 rounded-xl border bg-card p-6 shadow-sm">
        <div className="space-y-2">
          <p className="text-sm font-medium text-muted-foreground">Solicitação de conexão</p>
          <h1 className="text-balance text-2xl font-semibold">
            Conectar um aplicativo ao warpdrive?
          </h1>
          <p className="text-pretty text-sm text-muted-foreground">
            Ele poderá ler e atualizar os dados do CRM que as suas permissões permitem. Não poderá
            excluir registros. Você pode revogar o acesso depois em Configurações.
          </p>
        </div>

        <dl className="space-y-3 rounded-lg border bg-muted/40 p-4 text-sm">
          <div className="space-y-1">
            <dt className="text-xs font-medium text-muted-foreground">
              Nome informado por ele (não verificado)
            </dt>
            <dd data-testid="consent-client-name" className="break-words font-medium">
              {clientName}
            </dd>
          </div>
          <div className="space-y-1">
            <dt className="text-xs font-medium text-muted-foreground">
              O acesso será enviado para
            </dt>
            <dd data-testid="consent-redirect-host" className="break-all font-mono text-xs">
              {redirectDisplay(redirectUri)}
            </dd>
          </div>
        </dl>

        <p
          data-testid="consent-warning"
          className="flex gap-2 text-pretty text-xs text-muted-foreground"
        >
          <TriangleAlert aria-hidden className="mt-px size-4 shrink-0 text-warning" />
          <span>
            Qualquer pessoa pode solicitar uma conexão e escolher o nome acima. Se você não acabou
            de iniciar isso por esse aplicativo, negue.
          </span>
        </p>

        <form action={action} method="post" className="flex justify-end gap-2">
          <Button type="submit" name="decision" value="deny" variant="outline">
            Negar
          </Button>
          <Button type="submit" name="decision" value="approve">
            Permitir acesso
          </Button>
        </form>
      </section>
    </main>
  );
}
