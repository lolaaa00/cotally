import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// Status chips: readable sans (not tiny caps), a tinted fill and a hairline in the same hue.
const badgeVariants = cva("inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[0.8rem] font-medium leading-none [&_svg]:size-3.5", {
  variants: {
    variant: {
      default: "border-secondary-foreground/15 bg-secondary text-secondary-foreground",
      outline: "border-foreground/20 text-foreground",
      success: "border-success/20 bg-success-bg text-success",
      warning: "border-warning/20 bg-warning-bg text-warning",
      danger: "border-danger/20 bg-danger-bg text-danger",
      muted: "border-border bg-muted text-muted-foreground",
    },
  },
  defaultVariants: { variant: "default" },
});

export function Badge({ className, variant, ...p }: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...p} />;
}
