const STYLE =
  "body{font:16px/1.5 system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#fff;color:#1f2328}main{max-width:26rem;padding:2rem;text-align:center}button{font:inherit;padding:.6rem 1.4rem;border:0;border-radius:8px;background:#1f2328;color:#fff;cursor:pointer}";

export type UnsubscribeView = "confirm" | "done" | "invalid";

const CONTENT: Record<UnsubscribeView, string> = {
  confirm:
    '<h1>Descadastrar</h1><p>Confirme para não receber mais estes e-mails.</p><form method="post"><button type="submit">Confirmar descadastro</button></form>',
  done: "<h1>Pronto</h1><p>Você não receberá mais estes e-mails.</p>",
  invalid: "<h1>Link inválido</h1><p>Confira se o endereço está completo.</p>",
};

export function unsubscribePage(view: UnsubscribeView): Response {
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Descadastro</title><style>${STYLE}</style></head><body><main>${CONTENT[view]}</main></body></html>`;
  return new Response(html, {
    status: view === "invalid" ? 404 : 200,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}
