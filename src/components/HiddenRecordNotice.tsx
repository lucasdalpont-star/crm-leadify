"use client";
import type React from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { buttonVariants } from "@/components/ui/Button";
import { cn } from "@/lib/utils";

interface HiddenRecordNoticeProps {
  entityLabel: "Deal" | "Lead";
  title: string;
  onDismiss: () => void;
}

export function HiddenRecordNotice({
  entityLabel,
  title,
  onDismiss,
}: HiddenRecordNoticeProps): React.ReactNode {
  const noun = entityLabel === "Deal" ? "negócio" : "lead";
  const created = entityLabel === "Deal" ? "Negócio criado" : "Lead criado";
  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open) onDismiss();
      }}
    >
      <AlertDialogContent className="max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>{`${created}, mas você não consegue vê-lo`}</AlertDialogTitle>
          <AlertDialogDescription>
            {`"${title}" foi salvo e atribuído a outro responsável. Suas configurações de visibilidade não permitem abrir este ${noun}. Peça acesso ao responsável ou a um administrador.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction className={cn(buttonVariants({ variant: "default", size: "sm" }))}>
            OK
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
