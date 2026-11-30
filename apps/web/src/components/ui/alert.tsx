import * as React from "react";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const styles = {
  info: { cls: "bg-accent text-accent-foreground border-l-secondary-foreground/50", Icon: Info },
  success: { cls: "bg-success-bg text-success border-l-success", Icon: CheckCircle2 },
  warning: { cls: "bg-warning-bg text-warning border-l-warning", Icon: AlertTriangle },
  danger: { cls: "bg-danger-bg text-danger border-l-danger", Icon: XCircle },
} as const;

export function Alert({ variant = "info", title, children, className, live = false }: { variant?: keyof typeof styles; title?: React.ReactNode; children?: React.ReactNode; className?: string; live?: boolean }) {
  const { cls, Icon } = styles[variant];
  return (
    <div role={live ? (variant === "danger" ? "alert" : "status") : undefined} className={cn("flex gap-3 rounded-[12px] border border-transparent border-l-[3px] px-4 py-3.5 text-[0.9rem] leading-relaxed", cls, className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 space-y-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className="text-foreground/80 [&_a]:underline">{children}</div> : null}
      </div>
    </div>
  );
}
