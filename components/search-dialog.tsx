"use client";

import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowUpRight,
  BookOpen,
  CornerDownLeft,
  FileText,
  FolderOpen,
  Search,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";

import type { NavGroup, NavSection, SearchEntry } from "@/lib/content";
import { cn } from "@/lib/utils";

interface SearchDialogProps {
  entries: SearchEntry[];
  sections: NavSection[];
  totalDocs: number;
}

interface SearchItem {
  title: string;
  subtitle: string;
  href: string;
  kind: "doc" | "overview" | "section";
}

function firstDocHref(group: NavGroup): string | undefined {
  if (group.docs[0]) return group.docs[0].href;
  for (const child of group.groups) {
    const href = firstDocHref(child);
    if (href) return href;
  }
  return undefined;
}

function sectionHref(section: NavSection) {
  return section.overview?.href ?? firstDocHref(section);
}

function scoreEntry(entry: SearchEntry, tokens: string[]) {
  const title = entry.title.toLowerCase();
  const section = entry.section.toLowerCase();
  let score = 0;

  for (const token of tokens) {
    const inTitle = title.includes(token);
    const inSection = section.includes(token);
    const inKeywords = entry.keywords.includes(token);

    if (!inTitle && !inSection && !inKeywords) return -1;
    if (inTitle) score += 24;
    if (title.startsWith(token)) score += 20;
    if (inSection) score += 5;
    if (inKeywords) score += 1;
  }

  return score;
}

export function SearchDialog({
  entries,
  sections,
  totalDocs,
}: SearchDialogProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [shortcut, setShortcut] = useState("Ctrl K");
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const nav = navigator as Navigator & {
      userAgentData?: { platform?: string };
    };
    const isMac = /Mac|iPhone|iPad/.test(
      nav.userAgentData?.platform ?? nav.platform ?? "",
    );
    if (isMac) setShortcut("⌘ K");
  }, []);

  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((current) => !current);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    itemRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const items = useMemo<SearchItem[]>(() => {
    const trimmed = query.trim().toLowerCase();

    if (!trimmed) {
      const quickLinks: SearchItem[] = [
        {
          title: "Introduction",
          subtitle: "Start with the complete preparation index",
          href: "/",
          kind: "overview",
        },
        {
          title: "All sections",
          subtitle: "Browse every topic in the library",
          href: "/sections",
          kind: "section",
        },
        ...sections.slice(0, 6).flatMap((section) => {
          const href = sectionHref(section);
          return href
            ? [
                {
                  title: section.title,
                  subtitle: `${section.count} notes`,
                  href,
                  kind: "section" as const,
                },
              ]
            : [];
        }),
      ];
      return quickLinks;
    }

    const tokens = trimmed.split(/\s+/).filter(Boolean);

    return entries
      .map((entry) => ({ entry, score: scoreEntry(entry, tokens) }))
      .filter(({ score }) => score >= 0)
      .sort(
        (a, b) =>
          b.score - a.score ||
          a.entry.title.localeCompare(b.entry.title),
      )
      .slice(0, 30)
      .map(({ entry }) => ({
        title: entry.title,
        subtitle: entry.group
          ? `${entry.section} / ${entry.group}`
          : entry.section,
        href: entry.href,
        kind: "doc" as const,
      }));
  }, [entries, query, sections]);

  function go(href: string) {
    setOpen(false);
    router.push(href);
  }

  function onInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (items.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((current) => Math.min(current + 1, items.length - 1));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((current) => Math.max(current - 1, 0));
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const item = items[activeIndex];
      if (item) go(item.href);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="group flex h-9 w-9 items-center justify-center gap-2 rounded-lg border bg-muted/50 px-0 text-sm text-muted-foreground transition-colors hover:border-border hover:bg-muted sm:w-52 sm:justify-start sm:px-3 lg:w-72"
        >
          <Search className="size-4 shrink-0" />
          <span className="hidden flex-1 text-left sm:inline">
            Search documentation...
          </span>
          <kbd className="pointer-events-none hidden items-center rounded border bg-background px-1.5 py-0.5 font-sans text-[10px] font-medium text-muted-foreground lg:inline-flex">
            {shortcut}
          </kbd>
        </button>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className="search-overlay fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]" />
        <Dialog.Content className="search-content fixed left-1/2 top-[10vh] z-50 flex max-h-[min(70vh,36rem)] w-[calc(100%-1.5rem)] max-w-xl -translate-x-1/2 flex-col overflow-hidden rounded-xl border bg-background shadow-2xl">
          <Dialog.Title className="sr-only">Search documentation</Dialog.Title>
          <Dialog.Description className="sr-only">
            Search every note and section in the interview preparation library.
          </Dialog.Description>

          <div className="flex h-14 shrink-0 items-center gap-2.5 border-b px-4">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={onInputKeyDown}
              placeholder="Search documentation..."
              aria-label="Search documentation"
              className="h-full min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground/80"
            />
            <span className="hidden text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground sm:inline">
              {query ? "Results" : "Quick links"}
            </span>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
            {items.length > 0 ? (
              <div className="space-y-0.5">
                {items.map((item, index) => {
                  const active = index === activeIndex;
                  const Icon =
                    item.kind === "doc"
                      ? FileText
                      : item.kind === "section"
                        ? FolderOpen
                        : BookOpen;

                  return (
                    <button
                      key={`${item.href}-${item.title}`}
                      ref={(element) => {
                        itemRefs.current[index] = element;
                      }}
                      type="button"
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => go(item.href)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors",
                        active ? "bg-muted" : "hover:bg-muted/60",
                      )}
                    >
                      <span
                        className={cn(
                          "flex size-8 shrink-0 items-center justify-center rounded-md border",
                          active
                            ? "border-border bg-background text-foreground"
                            : "bg-background/50 text-muted-foreground",
                        )}
                      >
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-foreground">
                          {item.title}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                          {item.subtitle}
                        </span>
                      </span>
                      {active ? (
                        <CornerDownLeft className="size-3.5 shrink-0 text-muted-foreground" />
                      ) : (
                        <ArrowUpRight className="size-3.5 shrink-0 text-transparent" />
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                <span className="flex size-10 items-center justify-center rounded-full border bg-muted/40 text-muted-foreground">
                  <Search className="size-4" />
                </span>
                <p className="mt-4 text-sm font-medium">No results found</p>
                <p className="mt-1 max-w-xs text-xs leading-5 text-muted-foreground">
                  Try a broader topic such as “HashMap”, “Kafka”, “RAG”, or
                  “system design”.
                </p>
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center justify-between gap-3 border-t px-4 py-2.5 text-[11px] text-muted-foreground">
            <span className="hidden sm:inline">
              {query
                ? `${items.length} matching note${items.length === 1 ? "" : "s"}`
                : `${totalDocs} notes in the library`}
            </span>
            <div className="ml-auto flex items-center gap-3">
              <span className="hidden items-center gap-1 sm:flex">
                <kbd className="rounded border bg-muted/60 px-1 py-0.5 text-[10px]">
                  ↑↓
                </kbd>
                navigate
              </span>
              <span className="hidden items-center gap-1 sm:flex">
                <kbd className="rounded border bg-muted/60 px-1 py-0.5 text-[10px]">
                  ↵
                </kbd>
                open
              </span>
              <span className="flex items-center gap-1">
                <kbd className="rounded border bg-muted/60 px-1 py-0.5 text-[10px]">
                  esc
                </kbd>
                close
              </span>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
