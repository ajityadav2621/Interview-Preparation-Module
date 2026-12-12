"use client";

import { BookOpen } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { GithubIcon } from "@/components/github-icon";
import { MobileNav } from "@/components/mobile-nav";
import { SearchDialog } from "@/components/search-dialog";
import { ThemeToggle } from "@/components/theme-toggle";
import type { NavSection, SearchEntry } from "@/lib/content";
import { siteConfig } from "@/lib/site";
import { cn } from "@/lib/utils";

interface SiteHeaderProps {
  sections: NavSection[];
  searchEntries: SearchEntry[];
  totalDocs: number;
}

export function SiteHeader({
  sections,
  searchEntries,
  totalDocs,
}: SiteHeaderProps) {
  const pathname = usePathname();
  const docsActive = pathname === "/" || pathname.startsWith("/docs/");
  const sectionsActive = pathname === "/sections" || pathname.startsWith("/sections/");

  return (
    <header className="sticky top-0 z-40 w-full border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center gap-3 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2.5"
          aria-label={`${siteConfig.title} home`}
        >
          <span className="grid size-8 place-items-center rounded-lg bg-foreground text-background shadow-sm">
            <BookOpen className="size-4" strokeWidth={2.2} />
          </span>
          <span className="flex items-baseline gap-1.5">
            <span className="text-[15px] font-semibold tracking-tight">
              Interview Prep
            </span>
            <span className="hidden text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground sm:inline">
              docs
            </span>
          </span>
        </Link>

        <nav className="ml-5 hidden items-center gap-1 md:flex" aria-label="Main">
          <Link
            href="/"
            className={cn(
              "rounded-md px-2.5 py-1.5 text-sm transition-colors",
              docsActive
                ? "font-medium text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            Docs
          </Link>
          <Link
            href="/sections"
            className={cn(
              "rounded-md px-2.5 py-1.5 text-sm transition-colors",
              sectionsActive
                ? "font-medium text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            Sections
          </Link>
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          <SearchDialog
            entries={searchEntries}
            sections={sections}
            totalDocs={totalDocs}
          />
          <span className="mx-1 hidden h-5 w-px bg-border sm:block" />
          <a
            href={siteConfig.github}
            target="_blank"
            rel="noreferrer"
            aria-label="GitHub repository"
            className="hidden size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:inline-flex"
          >
            <GithubIcon className="size-[17px]" />
          </a>
          <ThemeToggle />
          <MobileNav sections={sections} totalDocs={totalDocs} />
        </div>
      </div>
    </header>
  );
}
