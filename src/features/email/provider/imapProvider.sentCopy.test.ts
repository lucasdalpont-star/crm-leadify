import { expect, it, vi } from "vitest";
import { ok } from "@/types/result";
import type { SmtpSendFn } from "../imapSend";
import type { ImapSession, ImapSessionFn } from "./imapClient";
import { imapProvider } from "./imapProvider";

async function appendsWhenServerAlreadyHas(uids: number[]): Promise<number> {
  const append = vi.fn<ImapSession["append"]>(() => Promise.resolve(ok(undefined)));
  const session = {
    searchByMessageId: () => Promise.resolve(ok(uids)),
    append,
    logout: () => Promise.resolve(),
  } as unknown as ImapSession;
  const provider = imapProvider(
    {
      host: "imap.example.com",
      credentials: {
        username: "team@example.com",
        password: "secret",
        allowSelfSigned: false,
        port: 993,
        secure: true,
      },
      storedCapabilities: {
        canTrash: true,
        maxRecipients: null,
        savesSentCopy: true,
        idempotentSend: false,
      },
      smtp: { host: "smtp.example.com", port: 465, secure: true },
      folders: { inbox: "INBOX", sent: "Sent", trash: "Trash" },
    },
    {
      openSession: vi.fn<ImapSessionFn>(() => Promise.resolve(ok(session))),
      sendSmtp: vi.fn<SmtpSendFn>(() => Promise.resolve(ok({ rejectedRecipients: [] }))),
    },
  );
  await provider.send({
    message: {
      from: "team@example.com",
      fromName: null,
      to: ["alice@example.com"],
      cc: [],
      bcc: [],
      subject: "Oi",
      html: "<p>Oi</p>",
      text: null,
      messageIdHeader: "<a.b@example.com>",
      providerThreadId: null,
      attachments: [],
      attemptId: "attempt-1",
    },
    signal: AbortSignal.timeout(2000),
  });
  return append.mock.calls.length;
}

it("does not append a second Sent copy when the server already saved one", async () => {
  expect(await appendsWhenServerAlreadyHas([7])).toBe(0);
});

it("appends the Sent copy when the server did not save one", async () => {
  expect(await appendsWhenServerAlreadyHas([])).toBe(1);
});
