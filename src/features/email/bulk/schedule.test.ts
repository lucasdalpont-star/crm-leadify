import { describe, expect, it } from "vitest";
import { decideBulkSend } from "./schedule";

const window = { startHour: 9, endHour: 18 };
const decide = (iso: string, sentToday = 0) =>
  decideBulkSend({ now: new Date(iso), window, sentToday, dailyLimit: 30 });
const until = (iso: string) => ({ kind: "wait", until: new Date(iso) });

describe("horario de envio em lotes (Sao Paulo, dias uteis)", () => {
  it("envia em dia util dentro do horario comercial", () => {
    expect(decide("2026-03-10T12:00:00Z")).toEqual({ kind: "send" });
  });

  it("espera a abertura antes das 9h", () => {
    expect(decide("2026-03-10T11:59:00Z")).toEqual(until("2026-03-10T12:00:00Z"));
  });

  it("depois das 18h espera o dia seguinte", () => {
    expect(decide("2026-03-10T21:00:00Z")).toEqual(until("2026-03-11T12:00:00Z"));
  });

  it("na sexta a noite e no fim de semana espera segunda", () => {
    const monday = until("2026-03-16T12:00:00Z");
    expect(decide("2026-03-13T22:00:00Z")).toEqual(monday);
    expect(decide("2026-03-14T15:00:00Z")).toEqual(monday);
    expect(decide("2026-03-15T11:00:00Z")).toEqual(monday);
  });

  it("ao bater o limite diario espera o proximo dia util, mesmo antes da abertura", () => {
    expect(decide("2026-03-10T15:00:00Z", 30)).toEqual(until("2026-03-11T12:00:00Z"));
    expect(decide("2026-03-10T10:00:00Z", 30)).toEqual(until("2026-03-11T12:00:00Z"));
    expect(decide("2026-03-13T15:00:00Z", 30)).toEqual(until("2026-03-16T12:00:00Z"));
  });
});
