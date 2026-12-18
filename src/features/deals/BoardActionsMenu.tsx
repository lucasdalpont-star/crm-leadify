"use client";
import { Ellipsis } from "lucide-react";
import Link from "next/link";
import type React from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ICON_BUTTON } from "@/constants/formStyles";

interface BoardActionsMenuProps {
  pipelineId: string;
}

export function BoardActionsMenu(props: BoardActionsMenuProps): React.ReactNode {
  const { pipelineId } = props;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label="Ações do quadro" className={ICON_BUTTON}>
        <Ellipsis aria-hidden="true" className="h-4 w-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48">
        <DropdownMenuItem asChild>
          <Link href={`/pipeline/${pipelineId}/edit`}>Editar funil</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={`/pipeline/${pipelineId}/list`}>Selecionar vários negócios</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
