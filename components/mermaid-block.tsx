"use client";

import * as Dialog from "@radix-ui/react-dialog";
import {
  AlertTriangle,
  Code2,
  Eye,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  X,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useId, useState } from "react";

import { CopyButton } from "@/components/copy-button";
import { cn } from "@/lib/utils";

interface MermaidBlockProps {
  code: string;
}

const MIN_ZOOM = 50;
const MAX_ZOOM = 300;
const ZOOM_STEP = 25;

export function MermaidBlock({ code }: MermaidBlockProps) {
  const { resolvedTheme } = useTheme();
  const reactId = useId();
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showCode, setShowCode] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [zoom, setZoom] = useState(100);

  useEffect(() => {
    let cancelled = false;
    const renderId = `mermaid-${reactId.replace(/[^a-zA-Z0-9]/g, "")}-${Date.now()}`;

    setSvg(null);
    setError(null);

    async function render() {
      try {
        const mermaid = (await import("mermaid")).default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: resolvedTheme === "dark" ? "dark" : "neutral",
          fontFamily: "var(--font-sans), sans-serif",
        });
        const result = await mermaid.render(renderId, code);
        if (!cancelled) setSvg(result.svg);
      } catch (renderError) {
        if (!cancelled) {
          console.error("Mermaid render failed:", renderError);
          setError(
            renderError instanceof Error
              ? renderError.message
              : "The diagram could not be rendered.",
          );
        }
        document
          .querySelectorAll(`[id^="d${renderId}"], [id="${renderId}"]`)
          .forEach((node) => node.remove());
      }
    }

    void render();

    return () => {
      cancelled = true;
    };
  }, [code, reactId, resolvedTheme]);

  useEffect(() => {
    if (!expanded) setZoom(100);
  }, [expanded]);

  function changeZoom(delta: number) {
    setZoom((current) =>
      Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, current + delta)),
    );
  }

  return (
    <div className="mermaid-block not-prose">
      <div className="mermaid-block__header">
        <span className="mermaid-block__label">
          <span className="mermaid-block__dot" />
          Mermaid diagram
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setExpanded(true)}
            disabled={!svg}
            title="View diagram in large size"
            aria-label="View diagram in large size"
            className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
          >
            <Maximize2 className="size-3.5" />
            <span className="hidden sm:inline">Expand</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCode((current) => !current)}
            className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            {showCode ? (
              <Eye className="size-3.5" />
            ) : (
              <Code2 className="size-3.5" />
            )}
            {showCode ? "Diagram" : "Code"}
          </button>
          <CopyButton
            value={code}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          />
        </div>
      </div>

      {showCode ? (
        <pre className="mermaid-block__code">
          <code>{code}</code>
        </pre>
      ) : (
        <div className="mermaid-block__canvas">
          {svg ? (
            <div dangerouslySetInnerHTML={{ __html: svg }} />
          ) : error ? (
            <div className="flex flex-col items-center gap-2 py-6 text-center">
              <AlertTriangle className="size-4 text-muted-foreground" />
              <p className="text-xs text-muted-foreground">
                This diagram could not be rendered.
              </p>
            </div>
          ) : (
            <div className="flex items-center gap-2 py-8 text-xs text-muted-foreground">
              <span className="size-3 animate-pulse rounded-full bg-muted-foreground/30" />
              Rendering diagram…
            </div>
          )}
        </div>
      )}

      <Dialog.Root open={expanded} onOpenChange={setExpanded}>
        <Dialog.Portal>
          <Dialog.Overlay className="mermaid-lightbox-overlay" />
          <Dialog.Content
            className="mermaid-lightbox-content fixed inset-0 z-50 flex items-center justify-center p-3 outline-none sm:p-6"
            onClick={(event) => {
              if (event.target === event.currentTarget) setExpanded(false);
            }}
          >
            <div className="mermaid-lightbox">
              <div className="mermaid-lightbox__header">
                <Dialog.Title className="mermaid-lightbox__title">
                  Mermaid diagram
                </Dialog.Title>
                <Dialog.Description className="sr-only">
                  Expanded diagram preview. Use the zoom controls to inspect
                  details, or press Escape to close.
                </Dialog.Description>

                <div className="mermaid-lightbox__controls">
                  <button
                    type="button"
                    onClick={() => changeZoom(-ZOOM_STEP)}
                    disabled={zoom <= MIN_ZOOM}
                    aria-label="Zoom out"
                    className="mermaid-lightbox__control"
                  >
                    <Minus className="size-3.5" />
                  </button>
                  <span className="w-11 text-center text-[11px] font-medium tabular-nums text-muted-foreground">
                    {zoom}%
                  </span>
                  <button
                    type="button"
                    onClick={() => changeZoom(ZOOM_STEP)}
                    disabled={zoom >= MAX_ZOOM}
                    aria-label="Zoom in"
                    className="mermaid-lightbox__control"
                  >
                    <Plus className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom(100)}
                    title="Reset zoom"
                    aria-label="Reset zoom"
                    className="mermaid-lightbox__control"
                  >
                    <RotateCcw className="size-3.5" />
                  </button>
                </div>

                <div className="ml-1 flex items-center gap-1">
                  <CopyButton
                    value={code}
                    label="Copy code"
                    className="rounded-md px-2 py-1.5 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground [&>span]:hidden sm:[&>span]:inline"
                  />
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      aria-label="Close preview"
                      className="mermaid-lightbox__control"
                    >
                      <X className="size-4" />
                    </button>
                  </Dialog.Close>
                </div>
              </div>

              <div className="mermaid-lightbox__body">
                {svg ? (
                  <div className="mermaid-lightbox__canvas">
                    <div
                      className="mermaid-lightbox__svg"
                      style={{ width: `${zoom}%` }}
                      dangerouslySetInnerHTML={{ __html: svg }}
                    />
                  </div>
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
                    <AlertTriangle className="size-5 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground">
                      This diagram could not be rendered.
                    </p>
                    <pre className="mermaid-block__code max-h-72 w-full overflow-auto rounded-lg text-left">
                      <code>{code}</code>
                    </pre>
                  </div>
                )}
              </div>

              <div className="mermaid-lightbox__footer">
                <span className="truncate">
                  Scroll to pan when zoomed. Press Esc to close.
                </span>
                <span>{zoom}% zoom</span>
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
