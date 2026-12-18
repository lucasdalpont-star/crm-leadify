"use client";
import type React from "react";

const ORG_NOT_APPLICABLE = "O e-mail é acompanhado nas pessoas, não nas organizações.";

export function OrgEmailPanel(): React.ReactNode {
  return <p className="text-sm text-muted-foreground">{ORG_NOT_APPLICABLE}</p>;
}
