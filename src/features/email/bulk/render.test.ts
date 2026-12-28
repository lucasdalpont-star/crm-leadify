import { describe, expect, it } from "vitest";
import { composeBody, renderBulkMessage } from "./render";

const template = {
  subject: "Oi {{person.first_name}}",
  bodyHtml: "<p>{{person.first_name}}, da {{org.name}}</p>",
};

describe("renderizacao do e-mail em lote", () => {
  it("preenche as variaveis e escapa o valor no corpo, nao no assunto", () => {
    const out = renderBulkMessage(template, {
      "person.first_name": "Ana & Bia",
      "org.name": "<b>X</b>",
    });
    expect(out).toEqual({
      ok: true,
      subject: "Oi Ana & Bia",
      html: "<p>Ana &amp; Bia, da &lt;b&gt;X&lt;/b&gt;</p>",
    });
  });

  it("recusa quando sobra variavel sem valor e diz qual", () => {
    expect(renderBulkMessage(template, { "person.first_name": "Ana", "org.name": " " })).toEqual({
      ok: false,
      missing: ["Nome da organização"],
    });
  });

  it("recusa variavel desconhecida e chaves incompletas", () => {
    expect(
      renderBulkMessage({ subject: "a", bodyHtml: "<p>{{ nome da pessoa }}</p>" }, {}),
    ).toEqual({
      ok: false,
      missing: ["nome da pessoa"],
    });
    expect(renderBulkMessage({ subject: "{{oi", bodyHtml: "<p>a</p>" }, {}).ok).toBe(false);
  });

  it("poe a assinatura antes da linha de descadastro", () => {
    const body = composeBody("<p>a</p>", "<p>Karla</p>", "https://crm/descadastro/t");
    expect(body.indexOf("Karla")).toBeLessThan(body.indexOf("https://crm/descadastro/t"));
  });
});
