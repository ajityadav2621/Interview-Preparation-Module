import { ArrowLeft, FolderTree } from "lucide-react";
import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-4 py-24 text-center">
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">
        404
      </p>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
        This note could not be found
      </h1>
      <p className="mt-3 max-w-md text-sm leading-6 text-muted-foreground">
        The page may have moved, or the link may point to a note that no longer
        exists. Try searching the library instead.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
        <Link
          href="/"
          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-foreground px-3.5 text-xs font-medium text-background transition-opacity hover:opacity-90"
        >
          <ArrowLeft className="size-3.5" />
          Back to docs
        </Link>
        <Link
          href="/sections"
          className="inline-flex h-9 items-center gap-1.5 rounded-md border bg-background px-3.5 text-xs font-medium transition-colors hover:bg-muted"
        >
          <FolderTree className="size-3.5" />
          Browse sections
        </Link>
      </div>
    </main>
  );
}
