import { describe, expect, test } from "vitest";
import { WHATSAPP_QR_TTL_MS } from "@/constants/whatsapp";
import { forgetQr, latestQr, rememberQr } from "./qrCache";

describe("qr cache", () => {
  test("returns the last qr while fresh", () => {
    rememberQr("acc-1", "qr-a", 1000);
    rememberQr("acc-1", "qr-b", 2000);
    expect(latestQr("acc-1", 3000)).toBe("qr-b");
  });

  test("expires after the ttl", () => {
    rememberQr("acc-2", "qr", 1000);
    expect(latestQr("acc-2", 1000 + WHATSAPP_QR_TTL_MS + 1)).toBeNull();
  });

  test("forget clears it", () => {
    rememberQr("acc-3", "qr", 1000);
    forgetQr("acc-3");
    expect(latestQr("acc-3", 1001)).toBeNull();
  });
});
