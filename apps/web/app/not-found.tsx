import Link from "next/link";
export default function NotFound() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="mt-2 text-muted-foreground">Order links look like /order?id=1983:12.</p>
      <Link href="/" className="mt-4 inline-block text-primary underline">Go home</Link>
    </div>
  );
}
