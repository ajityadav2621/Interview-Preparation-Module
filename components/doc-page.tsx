import {
  ArrowLeft,
  ArrowRight,
  BookMarked,
  Clock3,
  FolderTree,
} from "lucide-react";
import Link from "next/link";

import { CopyButton } from "@/components/copy-button";
import { GithubIcon } from "@/components/github-icon";
import { Markdown } from "@/components/markdown";
import { TableOfContents } from "@/components/table-of-contents";
import {
  getAdjacentDocs,
  getDocHrefMap,
  getLibraryStats,
  type Doc,
  type NavDoc,
} from "@/lib/content";
import { siteConfig } from "@/lib/site";
import { cn } from "@/lib/utils";

function Breadcrumbs({ doc }: { doc: Doc }) {
  const trail = [doc.section, ...doc.groupTitles].filter(
    (item): item is string => Boolean(item),
  );

  return (
    <nav
      aria-label="Breadcrumb"
      className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground"
    >
      <Link href="/" className="transition-colors hover:text-foreground">
        Docs
      </Link>
      {trail.map((item) => (
        <span key={item} className="flex min-w-0 items-center gap-1.5">
          <span className="text-border">/</span>
          <span className="truncate">{item}</span>
        </span>
      ))}
      {trail.length === 0 ? (
        <>
          <span className="text-border">/</span>
          <span>Overview</span>
        </>
      ) : null}
    </nav>
  );
}

function DocActions({
  doc,
  previous,
  next,
}: {
  doc: Doc;
  previous: NavDoc | null;
  next: NavDoc | null;
}) {
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <CopyButton
        value={doc.raw}
        label="Copy Page"
        className="h-8 rounded-md border bg-background px-2.5 text-xs font-medium text-muted-foreground shadow-xs hover:bg-muted hover:text-foreground"
      />
      <a
        href={`${siteConfig.github}/blob/${siteConfig.branch}/${doc.source
          .split("/")
          .map(encodeURIComponent)
          .join("/")}`}
        target="_blank"
        rel="noreferrer"
        title="Open source on GitHub"
        aria-label="Open source on GitHub"
        className="inline-flex size-8 items-center justify-center rounded-md border bg-background text-muted-foreground shadow-xs transition-colors hover:bg-muted hover:text-foreground"
      >
        <GithubIcon className="size-3.5" />
      </a>
      <div className="ml-1 flex items-center gap-1 border-l pl-2">
        {previous ? (
          <Link
            href={previous.href}
            title={`Previous: ${previous.title}`}
            aria-label={`Previous: ${previous.title}`}
            className="inline-flex size-8 items-center justify-center rounded-md border bg-background text-muted-foreground shadow-xs transition-colors hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
          </Link>
        ) : null}
        {next ? (
          <Link
            href={next.href}
            title={`Next: ${next.title}`}
            aria-label={`Next: ${next.title}`}
            className="inline-flex size-8 items-center justify-center rounded-md border bg-background text-muted-foreground shadow-xs transition-colors hover:bg-muted hover:text-foreground"
          >
            <ArrowRight className="size-3.5" />
          </Link>
        ) : null}
      </div>
    </div>
  );
}

function DocPager({
  previous,
  next,
}: {
  previous: NavDoc | null;
  next: NavDoc | null;
}) {
  if (!previous && !next) return null;

  return (
    <nav
      aria-label="Documentation pagination"
      className="mt-16 grid gap-3 border-t pt-8 sm:grid-cols-2"
    >
      {previous ? (
        <Link
          href={previous.href}
          className="group flex flex-col gap-2 rounded-lg border p-4 transition-colors hover:bg-muted/40"
        >
          <span className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
            <ArrowLeft className="size-3 transition-transform group-hover:-translate-x-0.5" />
            Previous
          </span>
          <span className="line-clamp-2 text-sm font-medium">
            {previous.title}
          </span>
        </Link>
      ) : (
        <div aria-hidden className="hidden sm:block" />
      )}

      {next ? (
        <Link
          href={next.href}
          className="group flex flex-col gap-2 rounded-lg border p-4 text-right transition-colors hover:bg-muted/40"
        >
          <span className="flex items-center justify-end gap-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
            Next
            <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
          </span>
          <span className="line-clamp-2 text-sm font-medium">{next.title}</span>
        </Link>
      ) : null}
    </nav>
  );
}

export async function DocPage({ doc }: { doc: Doc }) {
  const [{ previous, next }, hrefBySource, stats] = await Promise.all([
    getAdjacentDocs(doc.source),
    getDocHrefMap(),
    getLibraryStats(),
  ]);

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-9 sm:px-8 sm:py-11 lg:px-10 xl:px-12">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-12 xl:max-w-none xl:flex-row xl:items-start">
        <article
          className={cn(
            "min-w-0 w-full max-w-3xl",
            "mx-auto xl:mx-0 xl:flex-1",
          )}
        >
          <header>
            <Breadcrumbs doc={doc} />
            <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <h1 className="text-[2rem] font-semibold leading-[1.15] tracking-[-0.035em] text-balance sm:text-[2.5rem]">
                  {doc.title}
                </h1>
                <div className="mt-3.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
                  <span>{doc.section ?? "Overview"}</span>
                  <span className="size-1 rounded-full bg-border" />
                  <span className="inline-flex items-center gap-1">
                    <Clock3 className="size-3" />
                    {doc.readingTime} min read
                  </span>
                  {doc.groupTitles.length > 0 ? (
                    <>
                      <span className="size-1 rounded-full bg-border" />
                      <span className="truncate">
                        {doc.groupTitles[doc.groupTitles.length - 1]}
                      </span>
                    </>
                  ) : null}
                </div>
              </div>
              <DocActions doc={doc} previous={previous} next={next} />
            </div>
          </header>

          <div className="mt-9">
            <Markdown
              body={doc.body}
              source={doc.source}
              hrefBySource={hrefBySource}
            />
          </div>

          <DocPager previous={previous} next={next} />
        </article>

        <aside className="hidden w-60 shrink-0 xl:block">
          <div className="toc-scroll sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto pb-10">
            <TableOfContents headings={doc.headings} />
            <div className="mt-8 rounded-xl border bg-muted/30 p-4">
              <div className="flex size-8 items-center justify-center rounded-lg border bg-background text-muted-foreground shadow-xs">
                <BookMarked className="size-4" />
              </div>
              <p className="mt-3 text-sm font-semibold tracking-tight">
                Browse the full library
              </p>
              <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
                {stats.totalDocs} markdown notes across {stats.totalSections}{" "}
                interview sections.
              </p>
              <Link
                href="/sections"
                className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-md border bg-background px-2.5 text-xs font-medium shadow-xs transition-colors hover:bg-muted"
              >
                <FolderTree className="size-3.5" />
                All sections
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
