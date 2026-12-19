import { Upload } from "lucide-react";
import Link from "next/link";
import type React from "react";
import { buttonVariants } from "@/components/ui/buttonVariants";
import { IMPORTER_STRINGS } from "@/constants/importerStrings";
import { importWizardHref } from "./wizardParams";
import type { ImportTarget } from "./wizardState";

export interface ImportListButtonProps {
  target: ImportTarget;
  pipelineId?: string;
}

export function ImportListButton({ target, pipelineId }: ImportListButtonProps): React.ReactNode {
  return (
    <Link
      href={importWizardHref(target, pipelineId)}
      className={buttonVariants({ variant: "outline", size: "sm" })}
    >
      <Upload aria-hidden="true" className="mr-1.5 h-4 w-4" />
      {IMPORTER_STRINGS.importList}
    </Link>
  );
}
