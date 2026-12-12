import { ArrowRight, FileText, Folder, FolderTree } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { GithubIcon } from "@/components/github-icon";
import { getLibraryStats, getSections, type NavGroup, type NavSection } from "@/lib/content";
import { siteConfig } from "@/lib/site";

export const metadata: Metadata = {
  title: "All sections",
  description:
    "Browse every interview preparation section, from Java and Spring to distributed systems, AI engineering and system design.",
};

function firstDocHref(group: NavGroup): string | undefined {
  if (group.docs[0]) return group.docs[0].href;
  for (const child of group.groups) {
    const href = firstDocHref(child);
    if (href) return href;
  }
  return undefined;
}

function sectionHref(section: NavSection) {
  return section.overview?.href ?? firstDocHref(section) ?? "/";
}

function sectionLabels(section: NavSection) {
  if (section.groups.length > 0) {
    return {
      labels: section.groups.slice(0, 3).map((group) => group.title),
      extra: section.groups.length - 3,
    };
  }

  const docs = section.docs.filter((doc) => doc.navTitle !== "Overview");
  return {
    labels: docs.slice(0, 3).map((doc) => doc.navTitle),
    extra: docs.length - 3,
  };
}

function SectionCard({ section, index }: { section: NavSection; index: number }) {
  const { labels, extra } = sectionLabels(section);

  return (
    <Link
      href={sectionHref(section)}
      className="group flex flex-col rounded-xl border bg-background p-5 transition-colors hover:border-foreground/25 hover:bg-muted/20"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="flex size-9 items-center justify-center rounded-lg border bg-muted/40 text-muted-foreground transition-colors group-hover:bg-background group-hover:text-foreground">
          <Folder className="size-4" />
        </span>
        <span className="font-mono text-[10px] tabular-nums text-muted-foreground/70">
          {String(index + 1).padStart(2, "0")}
        </span>
      </div>

      <h2 className="mt-4 text-[15px] font-semibold tracking-tight">
        {section.title}
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        {section.count} {section.count === 1 ? "note" : "notes"}
      </p>

      {labels.length > 0 ? (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {labels.map((label) => (
            <span
              key={label}
              className="max-w-full truncate rounded-md border bg-muted/30 px-2 py-1 text-[10px] leading-4 text-muted-foreground"
            >
              {label}
            </span>
          ))}
          {extra > 0 ? (
            <span className="rounded-md border bg-muted/30 px-2 py-1 text-[10px] leading-4 text-muted-foreground">
              +{extra}
            </span>
          ) : null}
        </div>
      ) : null}

      <span className="mt-5 flex items-center gap-1 text-[11px] font-medium text-muted-foreground transition-colors group-hover:text-foreground">
        Explore section
        <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

export default async function SectionsPage() {
  const [sections, stats] = await Promise.all([
    getSections(),
    getLibraryStats(),
  ]);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
      <div className="max-w-2xl">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          Library
        </p>
        <h1 className="mt-3 text-[2.25rem] font-semibold leading-[1.1] tracking-[-0.04em] text-balance sm:text-5xl">
          All sections
        </h1>
        <p className="mt-4 text-sm leading-6 text-muted-foreground sm:text-[15px] sm:leading-7">
          Every note in the interview preparation library, grouped by topic.
          Pick a section to start reading, or use search to jump straight to a
          specific concept.
        </p>
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 rounded-full border bg-muted/30 px-3 py-1.5 text-muted-foreground">
          <FileText className="size-3.5" />
          {stats.totalDocs} notes
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border bg-muted/30 px-3 py-1.5 text-muted-foreground">
          <FolderTree className="size-3.5" />
          {stats.totalSections} sections
        </span>
        <a
          href={siteConfig.github}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-full border bg-muted/30 px-3 py-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <GithubIcon className="size-3.5" />
          View source
        </a>
      </div>

      <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {sections.map((section, index) => (
          <SectionCard key={section.key} section={section} index={index} />
        ))}
      </div>

      <div className="mt-12 flex flex-col items-start justify-between gap-4 rounded-xl border bg-muted/20 p-5 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-medium">New to the library?</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            Start with the introduction and study roadmap, then follow the
            sections in order.
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border bg-background px-3 text-xs font-medium shadow-xs transition-colors hover:bg-muted"
        >
          Read the introduction
          <ArrowRight className="size-3.5" />
        </Link>
      </div>
    </main>
  );
}
