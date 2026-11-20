export function Prose({ children }: { children: React.ReactNode }) {
  return <article className="max-w-3xl space-y-4 text-[0.95rem] leading-relaxed [&_h1]:text-3xl [&_h1]:font-semibold [&_h1]:tracking-tight [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_p]:text-foreground/85 [&_ul]:space-y-1.5 [&_a]:text-primary [&_a]:underline">{children}</article>;
}
