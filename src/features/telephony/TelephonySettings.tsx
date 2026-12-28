"use client";
import { useRouter } from "next/navigation";
import type React from "react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import type { ActionResult } from "@/types/actionResult";
import { readCsrfToken } from "@/utils/csrfCookie";
import type { TelephonyAccountStatus } from "./accounts";
import { connectTelephonyAction, disconnectTelephonyAction } from "./actions";
import { TELEPHONY_STRINGS, telephonyErrorMessage } from "./strings";

export function TelephonySettings({
  account,
}: {
  account: TelephonyAccountStatus | null;
}): React.ReactNode {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [pending, setPending] = useState<"connect" | "disconnect" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(
    kind: "connect" | "disconnect",
    action: () => Promise<ActionResult<true>>,
    done: string,
  ): Promise<void> {
    setPending(kind);
    setError(null);
    try {
      const r = await action();
      if (!r.ok) {
        setError(telephonyErrorMessage(r.error.id));
        return;
      }
      setToken("");
      toast.success(done);
      router.refresh();
    } catch {
      setError(TELEPHONY_STRINGS.genericError);
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="max-w-xl space-y-4">
      {account !== null && (
        <div className="space-y-1 text-sm">
          <p>
            {TELEPHONY_STRINGS.connectedAs} <strong>{account.name}</strong> ({account.email})
          </p>
          <p>
            {TELEPHONY_STRINGS.extension}: {account.extension}
          </p>
          {account.tokenInvalid && (
            <p role="alert" className="text-destructive">
              {TELEPHONY_STRINGS.tokenInvalid}
            </p>
          )}
        </div>
      )}
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          void run(
            "connect",
            () => connectTelephonyAction({ token }, readCsrfToken()),
            TELEPHONY_STRINGS.connected,
          );
        }}
      >
        <label htmlFor="api4com-token" className="block text-sm font-semibold">
          {TELEPHONY_STRINGS.tokenLabel}
        </label>
        <Input
          id="api4com-token"
          type="password"
          autoComplete="off"
          value={token}
          onChange={(e) => setToken(e.target.value)}
        />
        <p className="text-sm text-muted-foreground">{TELEPHONY_STRINGS.tokenHint}</p>
        {error !== null && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" disabled={pending !== null || token.trim() === ""}>
          {pending === "connect"
            ? TELEPHONY_STRINGS.connecting
            : account === null
              ? TELEPHONY_STRINGS.connect
              : TELEPHONY_STRINGS.replaceToken}
        </Button>
      </form>
      {account !== null && (
        <Button
          variant="outline"
          disabled={pending !== null}
          onClick={() =>
            void run(
              "disconnect",
              () => disconnectTelephonyAction(readCsrfToken()),
              TELEPHONY_STRINGS.disconnected,
            )
          }
        >
          {pending === "disconnect"
            ? TELEPHONY_STRINGS.disconnecting
            : TELEPHONY_STRINGS.disconnect}
        </Button>
      )}
      <p className="text-sm text-muted-foreground">{TELEPHONY_STRINGS.webphone}</p>
    </div>
  );
}
