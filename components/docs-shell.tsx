import type { ReactNode } from "react";

import { SidebarNav } from "@/components/sidebar-nav";
import { getLibraryStats, getSections } from "@/lib/content";

export async function DocsShell({ children }: { children: ReactNode }) {
  const [sections, { totalDocs }] = await Promise.all([
    getSections(),
    getLibraryStats(),
  ]);

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-1 items-stretch">
      <aside className="sidebar-scroll sticky top-16 hidden h-[calc(100vh-4rem)] w-64 shrink-0 overflow-y-auto border-r bg-background lg:block xl:w-72">
        <SidebarNav sections={sections} totalDocs={totalDocs} />
      </aside>
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
