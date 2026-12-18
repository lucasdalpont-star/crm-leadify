"use client";
import { Info } from "lucide-react";
import type React from "react";
import { PopMenu } from "./PopMenu";

export function SourceOriginInfo(): React.ReactNode {
  return (
    <PopMenu
      triggerLabel="Sobre a origem"
      triggerClassName="ml-1 inline-flex text-muted-foreground hover:text-foreground"
      panelClassName="w-64 normal-case"
      trigger={<Info aria-hidden="true" className="h-3.5 w-3.5" />}
    >
      {() => (
        <p className="px-2 py-1 text-xs font-normal text-pretty text-muted-foreground">
          A origem registra como o lead entrou no CRM: criado manualmente, importado, captado por um
          formulário web ou sincronizado de outro canal. Ela é definida quando o lead é criado e não
          pode ser editada.
        </p>
      )}
    </PopMenu>
  );
}
