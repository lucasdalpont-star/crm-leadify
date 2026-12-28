import { describe, expect, it } from "vitest";
import { buildImapOutbound } from "../imapSend";

const message = {
  from: "karla@example.com",
  fromName: null,
  to: ["a@cliente.com"],
  cc: [],
  bcc: [],
  subject: "Oi",
  html: "<p>Oi</p>",
  text: null,
  messageIdHeader: "<a.b@example.com>",
  providerThreadId: null,
  attachments: [],
  attemptId: "x",
};

describe("cabecalho de descadastro", () => {
  it("vai no e-mail do lote com um clique por POST", () => {
    const raw = buildImapOutbound({
      ...message,
      listUnsubscribeUrl: "https://crm.example.com/descadastro/abc",
    }).raw.toString("utf8");
    expect(raw).toContain("List-Unsubscribe: <https://crm.example.com/descadastro/abc>\r\n");
    expect(raw).toContain("List-Unsubscribe-Post: List-Unsubscribe=One-Click\r\n");
  });

  it("nao aparece no e-mail comum", () => {
    expect(buildImapOutbound(message).raw.toString("utf8")).not.toContain("List-Unsubscribe");
  });
});
