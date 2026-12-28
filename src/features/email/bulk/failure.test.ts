import { describe, expect, it } from "vitest";
import { classifySmtpFailure } from "../imapSend";
import { smtpFailure } from "../provider/imapProviderSupport";
import { classifyBulkFailure } from "./failure";

function kindOf(error: Record<string, unknown>) {
  const outcome = smtpFailure(classifySmtpFailure(error).error);
  if (outcome.kind === "sent") return "sent";
  return classifyBulkFailure(outcome);
}

describe("classificacao da falha de envio em lote", () => {
  it("reconhece erro de login", () => {
    expect(kindOf({ code: "EAUTH", responseCode: 535 })).toBe("auth");
  });

  it("reconhece limite ou bloqueio do provedor", () => {
    expect(kindOf({ responseCode: 451, response: "451 try later" })).toBe("limit");
    expect(kindOf({ responseCode: 550, response: "550 5.4.6 Unusual sending activity" })).toBe(
      "limit",
    );
  });

  it("separa endereco inexistente de outra recusa", () => {
    expect(kindOf({ responseCode: 550, response: "550 5.1.1 user unknown" })).toBe(
      "invalid_address",
    );
    expect(kindOf({ responseCode: 554, response: "554 message refused" })).toBe("rejected");
  });

  it("queda de conexao e resultado incerto", () => {
    expect(kindOf({ code: "ETIMEDOUT" })).toBe("uncertain");
  });
});
