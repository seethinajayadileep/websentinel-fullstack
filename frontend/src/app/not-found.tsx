import Link from "next/link";
import { Header } from "@/components/site/header";

export default function NotFound() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-3xl px-5 py-24">
        <p className="eyebrow">Missing page</p>
        <h1 className="mt-3 font-sans tracking-tight text-5xl text-ink">That page is not here.</h1>
        <Link href="/" className="mt-6 inline-block text-sm underline underline-offset-4">
          Back to the checker
        </Link>
      </main>
    </>
  );
}
