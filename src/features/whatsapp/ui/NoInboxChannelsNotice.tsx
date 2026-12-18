import Link from "next/link";
import { buttonVariants } from "@/components/ui/buttonVariants";
import { EmptyState } from "@/components/ui/EmptyState";
import { cn } from "@/lib/utils";
import { WA_SETTINGS_PATH } from "./routes";
import { WA_STRINGS } from "./strings";

export function NoInboxChannelsNotice({ canManage }: { canManage: boolean }): React.ReactNode {
  return (
    <div className="flex h-full items-center justify-center">
      <EmptyState
        title={WA_STRINGS.inboxTitle}
        body={canManage ? WA_STRINGS.noAccountsAdmin : WA_STRINGS.noAccounts}
        action={
          canManage ? (
            <Link href={WA_SETTINGS_PATH} className={cn(buttonVariants({ size: "md" }))}>
              {WA_STRINGS.openSettings}
            </Link>
          ) : undefined
        }
      />
    </div>
  );
}
