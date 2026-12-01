import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  // Pill buttons. Hover lifts 1px on the "enter" curve; press settles back. Disabled is clearly flat.
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-[0.95rem] font-semibold tracking-[-0.005em] transition-[transform,background-color,box-shadow,color,border-color] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] enabled:hover:-translate-y-px enabled:active:translate-y-0 disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-4 [&_svg]:shrink-0 focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-ring",
  {
    variants: {
      variant: {
        // Disabled primary: a flat muted pill (faded citrus read as muddy olive on aubergine).
        default: "bg-primary text-primary-foreground shadow-[0_1px_0_rgb(255_255_255/0.08)_inset] hover:shadow-[0_10px_28px_-12px_rgb(27_22_34/0.55)] disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 disabled:shadow-none",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        outline: "border border-foreground/20 bg-transparent hover:border-foreground/45 hover:bg-card",
        ghost: "hover:bg-muted",
        danger: "bg-danger text-white hover:bg-danger/90 dark:text-[#1b1622]",
        link: "text-foreground underline decoration-foreground/30 underline-offset-[5px] hover:decoration-foreground px-0 rounded-none",
      },
      size: { default: "h-11 px-5", sm: "h-9 px-4 text-sm", lg: "h-12 px-7 text-base", icon: "size-10" },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  ref?: React.Ref<HTMLButtonElement>;
}

export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}
export { buttonVariants };
