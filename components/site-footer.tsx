import Link from "next/link";

import { GithubIcon } from "@/components/github-icon";
import { getLibraryStats } from "@/lib/content";
import { siteConfig } from "@/lib/site";

export async function SiteFooter() {
  const { totalDocs, totalSections } = await getLibraryStats();

  return (
    <footer className="border-t">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-4 px-4 py-6 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <p className="text-xs leading-5 text-muted-foreground">
          <span className="font-medium text-foreground">Interview Prep</span>
          {" — "}
          {totalDocs} markdown notes across {totalSections} sections.
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
          <Link href="/sections" className="transition-colors hover:text-foreground">
            Browse sections
          </Link>
          <span className="text-border">/</span>
          <a
            href={siteConfig.github}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
          >
            <GithubIcon className="size-3.5" />
            Source
          </a>
          <span className="text-border">/</span>
          <span>Built with Next.js</span>
        </div>
      </div>
    </footer>
  );
}
