"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { Menu, X } from "lucide-react";
import { useState } from "react";

import { SidebarNav } from "@/components/sidebar-nav";
import type { NavSection } from "@/lib/content";

interface MobileNavProps {
  sections: NavSection[];
  totalDocs: number;
}

export function MobileNav({ sections, totalDocs }: MobileNavProps) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          aria-label="Open documentation menu"
          className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:hidden"
        >
          <Menu className="size-[18px]" />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="drawer-overlay fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px]" />
        <Dialog.Content className="drawer-content fixed inset-y-0 left-0 z-50 flex w-[min(21rem,88vw)] flex-col border-r bg-background shadow-2xl">
          <div className="flex h-16 shrink-0 items-center justify-between border-b px-4">
            <Dialog.Title className="text-sm font-semibold tracking-tight">
              Documentation
            </Dialog.Title>
            <Dialog.Description className="sr-only">
              Browse every interview preparation section and note.
            </Dialog.Description>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close menu"
                className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </Dialog.Close>
          </div>
          <div className="sidebar-scroll min-h-0 flex-1 overflow-y-auto">
            <SidebarNav
              sections={sections}
              totalDocs={totalDocs}
              onNavigate={() => setOpen(false)}
            />
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
