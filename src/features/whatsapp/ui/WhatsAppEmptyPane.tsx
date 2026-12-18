import { MessageCircle } from "lucide-react";
import { WA_STRINGS } from "./strings";

export function WhatsAppEmptyPane(): React.ReactNode {
  return (
    <div className="flex h-full flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-muted-foreground">
      <MessageCircle aria-hidden="true" className="h-10 w-10" />
      <p className="text-sm">{WA_STRINGS.selectConversation}</p>
    </div>
  );
}
