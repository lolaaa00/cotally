import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-2xl py-16 text-center sm:py-24">
      <p className="t-label">Error 404</p>
      <h1 className="mt-6 text-[clamp(3rem,8vw,6rem)] leading-[0.92] tracking-[-0.02em]">
        Page not <em>found</em>
      </h1>
      <p className="mx-auto mt-6 max-w-md text-[1.125rem] leading-relaxed text-muted-foreground">
        This link does not lead anywhere on COTALLY. Order links look like <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.9em]">/order?id=1990:12</code> (chain ID, then order ID).
      </p>
      <div className="mt-10 flex flex-wrap justify-center gap-3">
        <Link href="/explore" className={buttonVariants({ size: "lg" })}>Browse offers <ArrowRight /></Link>
        <Link href="/" className={buttonVariants({ size: "lg", variant: "outline" })}>Go home</Link>
      </div>
    </div>
  );
}
