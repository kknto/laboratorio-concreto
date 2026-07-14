import type { ReactNode } from "react";

export function Panel({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section className="panel">
      <header>
        <div>
          {icon}
          <h3>{title}</h3>
        </div>
      </header>
      {children}
    </section>
  );
}
