import * as React from "react";
import { cn } from "@/lib/utils";

export function Input({ className, ...p }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "flex h-11 w-full rounded-[10px] border border-input bg-card px-3.5 py-2 text-[0.95rem] transition-[border-color,box-shadow] duration-200 placeholder:text-muted-foreground/80 hover:border-foreground/35 focus-visible:border-ring focus-visible:shadow-[0_0_0_4px_rgb(184_164_247/0.28)] focus-visible:outline-none disabled:opacity-50 aria-[invalid=true]:border-danger",
        className,
      )}
      {...p}
    />
  );
}
export function Textarea({ className, ...p }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn("flex min-h-28 w-full rounded-[10px] border border-input bg-card px-3.5 py-2.5 text-[0.95rem] leading-relaxed transition-[border-color,box-shadow] duration-200 placeholder:text-muted-foreground/80 hover:border-foreground/35 focus-visible:border-ring focus-visible:shadow-[0_0_0_4px_rgb(184_164_247/0.28)] focus-visible:outline-none aria-[invalid=true]:border-danger", className)}
      {...p}
    />
  );
}
export function Select({ className, ...p }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn("flex h-11 w-full rounded-[10px] border border-input bg-card px-3.5 text-[0.95rem] transition-[border-color,box-shadow] duration-200 hover:border-foreground/35 focus-visible:border-ring focus-visible:shadow-[0_0_0_4px_rgb(184_164_247/0.28)] focus-visible:outline-none", className)} {...p} />;
}
export function Label({ className, ...p }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("text-[0.9rem] font-medium leading-none", className)} {...p} />;
}
export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-[0.82rem] font-medium text-danger">
      {message}
    </p>
  );
}
