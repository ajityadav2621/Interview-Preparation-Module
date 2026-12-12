"use client";

import * as Collapsible from "@radix-ui/react-collapsible";
import { BookOpen, ChevronRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import type { NavGroup, NavSection } from "@/lib/content";
import { cn } from "@/lib/utils";

interface SidebarNavProps {
  sections: NavSection[];
  totalDocs: number;
  onNavigate?: () => void;
  className?: string;
}

function groupHasPath(group: NavGroup, pathname: string): boolean {
  return (
    group.docs.some((doc) => doc.href === pathname) ||
    group.groups.some((nested) => groupHasPath(nested, pathname))
  );
}

function sectionHasPath(section: NavSection, pathname: string) {
  return groupHasPath(section, pathname);
}

function DocLink({
  href,
  title,
  active,
  onNavigate,
}: {
  href: string;
  title: string;
  active: boolean;
  onNavigate?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      title={title}
      className={cn(
        "flex rounded-md px-2 py-1.5 text-[13px] leading-5 transition-colors",
        active
          ? "bg-muted font-medium text-foreground"
          : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
      )}
    >
      <span className="line-clamp-2">{title}</span>
    </Link>
  );
}

function GroupNode({
  group,
  pathname,
  onNavigate,
  depth = 0,
}: {
  group: NavGroup;
  pathname: string;
  onNavigate?: () => void;
  depth?: number;
}) {
  const containsActive = groupHasPath(group, pathname);
  const [open, setOpen] = useState(containsActive);

  useEffect(() => {
    if (containsActive) setOpen(true);
  }, [containsActive]);

  return (
    <Collapsible.Root open={open} onOpenChange={setOpen}>
      <Collapsible.Trigger asChild>
        <button
          type="button"
          className={cn(
            "group flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-[13px] leading-5 transition-colors",
            containsActive
              ? "font-medium text-foreground"
              : "font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground",
          )}
        >
          <ChevronRight
            className={cn(
              "size-3.5 shrink-0 text-muted-foreground/80 transition-transform duration-150",
              open && "rotate-90",
            )}
          />
          <span className="truncate">{group.title}</span>
        </button>
      </Collapsible.Trigger>
      <Collapsible.Content className="overflow-hidden">
        <div
          className={cn(
            "ml-3 border-l border-border/70 pb-1 pl-2",
            depth > 0 && "ml-4",
          )}
        >
          <div className="space-y-0.5 pt-0.5">
            {group.docs.map((doc) => (
              <DocLink
                key={doc.href}
                href={doc.href}
                title={doc.navTitle}
                active={pathname === doc.href}
                onNavigate={onNavigate}
              />
            ))}
            {group.groups.map((nested) => (
              <GroupNode
                key={nested.key}
                group={nested}
                pathname={pathname}
                onNavigate={onNavigate}
                depth={depth + 1}
              />
            ))}
          </div>
        </div>
      </Collapsible.Content>
    </Collapsible.Root>
  );
}

function SectionNode({
  section,
  pathname,
  onNavigate,
}: {
  section: NavSection;
  pathname: string;
  onNavigate?: () => void;
}) {
  const containsActive = sectionHasPath(section, pathname);
  const [open, setOpen] = useState(containsActive);

  useEffect(() => {
    if (containsActive) setOpen(true);
  }, [containsActive]);

  return (
    <Collapsible.Root open={open} onOpenChange={setOpen}>
      <Collapsible.Trigger asChild>
        <button
          type="button"
          className={cn(
            "group flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors",
            containsActive
              ? "font-medium text-foreground"
              : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
          )}
        >
          <ChevronRight
            className={cn(
              "size-3.5 shrink-0 text-muted-foreground/80 transition-transform duration-150",
              open && "rotate-90",
            )}
          />
          <span className="flex-1 truncate font-medium">{section.title}</span>
          <span className="text-[10px] font-normal tabular-nums text-muted-foreground/70">
            {section.count}
          </span>
        </button>
      </Collapsible.Trigger>
      <Collapsible.Content className="overflow-hidden">
        <div className="ml-3 border-l border-border/70 pb-1.5 pl-2">
          <div className="space-y-0.5 pt-0.5">
            {section.docs.map((doc) => (
              <DocLink
                key={doc.href}
                href={doc.href}
                title={doc.navTitle}
                active={pathname === doc.href}
                onNavigate={onNavigate}
              />
            ))}
            {section.groups.map((group) => (
              <GroupNode
                key={group.key}
                group={group}
                pathname={pathname}
                onNavigate={onNavigate}
                depth={1}
              />
            ))}
          </div>
        </div>
      </Collapsible.Content>
    </Collapsible.Root>
  );
}

export function SidebarNav({
  sections,
  totalDocs,
  onNavigate,
  className,
}: SidebarNavProps) {
  const pathname = usePathname();
  const homeActive = pathname === "/";

  return (
    <nav aria-label="Documentation" className={cn("px-3 py-6", className)}>
      <Link
        href="/"
        onClick={onNavigate}
        aria-current={homeActive ? "page" : undefined}
        className={cn(
          "flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] transition-colors",
          homeActive
            ? "bg-muted font-medium text-foreground"
            : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
        )}
      >
        <BookOpen className="size-4 shrink-0" />
        <span>Introduction</span>
      </Link>

      <div className="mt-7 flex items-center justify-between px-2 pb-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Sections
        </p>
        <p className="text-[10px] tabular-nums text-muted-foreground/70">
          {sections.length}
        </p>
      </div>

      <div className="space-y-0.5">
        {sections.map((section) => (
          <SectionNode
            key={section.key}
            section={section}
            pathname={pathname}
            onNavigate={onNavigate}
          />
        ))}
      </div>

      <p className="mt-8 border-t px-2 pt-4 text-[11px] leading-5 text-muted-foreground/70">
        {totalDocs} markdown notes
        <br />
        {sections.length} sections
      </p>
    </nav>
  );
}
