import type React from "react";

export default function NotFound(): React.ReactNode {
  return (
    <main className="flex h-screen items-center justify-center">
      <div className="space-y-2 text-center">
        <h1 className="text-xl font-semibold">Página não encontrada</h1>
        <p className="text-sm text-muted-foreground">Essa página não existe ou foi movida.</p>
      </div>
    </main>
  );
}
