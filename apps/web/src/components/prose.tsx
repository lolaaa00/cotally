/** Long-form pages (How it works, Terms, Privacy): an editorial column with serif headings. */
export function Prose({ children }: { children: React.ReactNode }) {
  return (
    <article
      className={[
        "mx-auto max-w-[46rem] text-[1.0625rem] leading-[1.7]",
        "[&_h1]:mb-8 [&_h1]:text-[clamp(2.75rem,6vw,4.5rem)] [&_h1]:leading-[0.95] [&_h1]:tracking-[-0.02em]",
        "[&>h1+p]:text-[1.25rem] [&>h1+p]:leading-relaxed [&>h1+p]:text-muted-foreground",
        "[&_h2]:mb-4 [&_h2]:mt-14 [&_h2]:border-t [&_h2]:border-border [&_h2]:pt-8 [&_h2]:text-[2rem] [&_h2]:leading-tight",
        "[&_h3]:mb-2 [&_h3]:mt-8 [&_h3]:font-semibold",
        "[&_p]:mt-4 [&_p]:text-foreground/85",
        "[&_ul]:mt-4 [&_ul]:space-y-2.5 [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_li]:text-foreground/85 [&_li]:marker:text-muted-foreground",
        "[&_ol]:mt-4 [&_ol]:space-y-2.5 [&_ol>li]:list-decimal",
        "[&_a]:underline [&_a]:decoration-foreground/30 [&_a]:underline-offset-4 hover:[&_a]:decoration-foreground",
        "[&_code]:rounded [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.875em]",
      ].join(" ")}
    >
      {children}
    </article>
  );
}
