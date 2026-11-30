import type { ReactNode } from "react";

/** Shared editorial page opener: small label, serif title, optional lead on the right. */
export function PageHeader({ label, title, lead }: { label: string; title: ReactNode; lead?: ReactNode }) {
  return (
    <header className="grid gap-6 lg:grid-cols-12 lg:items-end">
      <div className="lg:col-span-7">
        <p className="t-label">{label}</p>
        <h1 className="mt-5 text-[clamp(2.75rem,6vw,5rem)] leading-[0.95] tracking-[-0.02em]">{title}</h1>
      </div>
      {lead ? <p className="max-w-xl text-[1.125rem] leading-relaxed text-muted-foreground lg:col-span-5">{lead}</p> : null}
    </header>
  );
}
