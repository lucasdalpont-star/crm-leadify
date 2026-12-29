"use client";
import { MessageCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import type React from "react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/Popover";
import { trpc } from "@/lib/trpc-client";
import type { OpenWhatsAppChatResult } from "../types";
import { waComposeHref } from "./routes";
import { WA_STRINGS } from "./strings";
import { useWhatsAppAccess } from "./WhatsAppAccessProvider";

const S = WA_STRINGS.chatButton;

interface Target {
  personId: string;
  dealId: string | null;
  phone: string;
}

export function WhatsAppButton(props: Target): React.ReactNode {
  const { enabled } = useWhatsAppAccess();
  return enabled ? <ChatTrigger {...props} /> : null;
}

function ChatTrigger({ personId, dealId, phone }: Target): React.ReactNode {
  const router = useRouter();
  const [accounts, setAccounts] = useState<{ id: string; displayName: string }[] | null>(null);
  const openChat = trpc.whatsapp.openChat.useMutation({
    onSuccess: (result: OpenWhatsAppChatResult) => {
      if (result.kind === "open")
        router.push(waComposeHref(result.accountId, result.conversationId));
      else if (result.kind === "choose") setAccounts(result.accounts);
      else toast.error(S[result.kind]);
    },
    onError: () => toast.error(S.failed),
  });
  const open = (accountId?: string): void => {
    setAccounts(null);
    openChat.mutate({ personId, dealId, phone, accountId });
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: propagation guard only
    // biome-ignore lint/a11y/useKeyWithClickEvents: propagation guard only
    <span className="ml-1 inline-flex" onClick={(e) => e.stopPropagation()}>
      <Popover open={accounts !== null} onOpenChange={(next) => !next && setAccounts(null)}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            disabled={openChat.isPending}
            aria-label={S.ariaLabel(phone)}
            className="h-6 gap-1 px-2 text-xs"
            onClick={(e) => {
              e.preventDefault();
              if (!openChat.isPending) open();
            }}
          >
            <MessageCircle aria-hidden="true" className="h-3 w-3" />
            {S.label}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="space-y-1">
          <p className="px-2 text-xs text-muted-foreground">{S.chooseAccount}</p>
          {accounts?.map((account) => (
            <Button
              key={account.id}
              variant="ghost"
              size="sm"
              className="w-full justify-start"
              onClick={() => open(account.id)}
            >
              {account.displayName}
            </Button>
          ))}
        </PopoverContent>
      </Popover>
    </span>
  );
}
