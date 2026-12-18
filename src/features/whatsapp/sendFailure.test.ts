import { describe, expect, test } from "vitest";
import { AppError, ERROR_IDS } from "@/constants/errorIds";
import {
  readableSendError,
  SEND_ERROR_AUTH,
  SEND_ERROR_NETWORK,
  SEND_ERROR_NOT_CONNECTED,
  SEND_ERROR_REFUSED,
  SEND_ERROR_UNKNOWN,
} from "./sendFailure";

const make = (id: (typeof ERROR_IDS)[keyof typeof ERROR_IDS]) => new AppError(id, "x", {});

describe("readableSendError", () => {
  test("maps known failures to readable Portuguese and hides internals", () => {
    expect(readableSendError(make(ERROR_IDS.WA_EVOLUTION_NETWORK_FAILED))).toBe(SEND_ERROR_NETWORK);
    expect(readableSendError(make(ERROR_IDS.WA_EVOLUTION_UNAUTHORIZED))).toBe(SEND_ERROR_AUTH);
    expect(readableSendError(make(ERROR_IDS.WA_EVOLUTION_HTTP_FAILED))).toBe(SEND_ERROR_REFUSED);
    expect(readableSendError(make(ERROR_IDS.WA_NOT_CONNECTED))).toBe(SEND_ERROR_NOT_CONNECTED);
    expect(readableSendError(make(ERROR_IDS.WA_EVOLUTION_PARSE_FAILED))).toBe(SEND_ERROR_UNKNOWN);
  });
});
