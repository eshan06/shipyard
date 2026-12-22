"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import { NAV_ITEMS } from "@/components/layout/nav";
import { Status } from "@/components/status";
import { usePreviews } from "@/lib/hooks";
import { cn } from "@/lib/utils";

/** One thing the palette can take you to. */
interface CmdItem {
  id: string;
  name: string;
  /** Extra text matched by the search and shown beside the name. */
  detail: string;
  to: string;
  group: "Previews" | "Pages" | "Tasks";
  /** A preview's status, shown at the end of its row. */
  status?: string;
}

interface CommandPaletteContextValue {
  open: () => void;
}

const CommandPaletteContext =
  React.createContext<CommandPaletteContextValue | null>(null);

/** Open the global command palette from anywhere under the provider. */
export function useCommandPalette(): CommandPaletteContextValue {
  const ctx = React.useContext(CommandPaletteContext);
  if (!ctx) throw new Error("useCommandPalette outside provider");
  return ctx;
}

const PAGES: readonly CmdItem[] = NAV_ITEMS.map((n) => ({
  id: `page-${n.href}`,
  name: n.label,
  detail: "",
  to: n.href,
  group: "Pages",
}));

const TASKS: readonly CmdItem[] = [
  {
    id: "retry",
    name: "Retry a failed build",
    detail: "Builds",
    to: "/builds",
    group: "Tasks",
  },
  {
    id: "tokens",
    name: "Create an API token",
    detail: "Settings",
    to: "/settings/team",
    group: "Tasks",
  },
  {
    id: "costs",
    name: "Check this month's spend",
    detail: "Costs",
    to: "/costs",
    group: "Tasks",
  },
];

/** How many previews to list before anything is typed. */
const PREVIEWS_SHOWN = 6;

/** The palette's search field and results. Focus stays in the field. */
function Palette({ onClose }: { onClose: () => void }): React.JSX.Element {
  const router = useRouter();
  const listRef = React.useRef<HTMLDivElement>(null);
  const [q, setQ] = React.useState("");
  const [sel, setSel] = React.useState(0);
  const previews = usePreviews({ limit: 100 });

  const needle = q.trim().toLowerCase();
  const previewItems: CmdItem[] = (previews.data?.data ?? []).map((p) => ({
    id: `preview-${p.id}`,
    name: p.pullRequest
      ? `${p.pullRequest.number} ${p.pullRequest.title}`
      : p.name,
    detail: p.project.name,
    to: `/previews/${p.id}`,
    group: "Previews",
    status: p.status,
  }));
  const matches = (i: CmdItem): boolean =>
    `${i.name} ${i.detail}`.toLowerCase().includes(needle);
  const groups = [
    {
      label: "Previews",
      items: needle
        ? previewItems.filter(matches)
        : previewItems.slice(0, PREVIEWS_SHOWN),
    },
    { label: "Pages", items: PAGES.filter(matches) },
    { label: "Tasks", items: TASKS.filter(matches) },
  ].filter((g) => g.items.length > 0);
  const flat = groups.flatMap((g) => g.items);
  const active = flat[Math.min(sel, flat.length - 1)];

  // Keep the chosen row in view while arrowing through a long list.
  React.useEffect(() => {
    listRef.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [active?.id]);

  const choose = (item: CmdItem | undefined): void => {
    if (!item) return;
    router.push(item.to);
    onClose();
  };

  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSel((s) => Math.min(s + 1, flat.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSel((s) => Math.max(s - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(active);
    }
  };

  return (
    <>
      <div className="flex items-center gap-3 border-b border-ink px-4">
        <Search aria-hidden className="size-4 shrink-0 text-mid" />
        <input
          autoFocus
          type="search"
          role="combobox"
          aria-label="Search previews, pages, and tasks"
          aria-expanded
          aria-controls="palette-list"
          aria-activedescendant={active ? `palette-${active.id}` : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder="Search previews, pages, and tasks"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setSel(0);
          }}
          onKeyDown={onKeyDown}
          className="h-12 w-full bg-transparent text-md outline-none placeholder:text-mid"
        />
      </div>
      <div
        ref={listRef}
        id="palette-list"
        role="listbox"
        aria-label="Results"
        className="scroll-quiet max-h-[min(26rem,60dvh)] overflow-y-auto pb-2"
      >
        {flat.length === 0 ? (
          <p className="px-4 py-6 text-mid">Nothing matches “{q.trim()}”.</p>
        ) : null}
        {groups.map((g) => (
          <div key={g.label} role="group" aria-label={g.label}>
            <p aria-hidden className="px-4 pb-1 pt-3 text-sm text-mid">
              {g.label}
            </p>
            {g.items.map((item) => {
              const selected = item.id === active?.id;
              return (
                <div
                  key={item.id}
                  id={`palette-${item.id}`}
                  role="option"
                  aria-selected={selected}
                  onPointerMove={() => setSel(flat.indexOf(item))}
                  onClick={() => choose(item)}
                  className={cn(
                    "flex min-h-10 cursor-pointer items-center gap-3 px-4 py-1.5 coarse:min-h-11",
                    selected && "bg-water",
                  )}
                >
                  <span className="min-w-0 truncate font-medium">
                    {item.name}
                  </span>
                  {item.detail ? (
                    <span className="hidden shrink-0 text-sm text-mid sm:inline">
                      {item.detail}
                    </span>
                  ) : null}
                  {item.status ? (
                    <Status
                      status={item.status}
                      kind="preview"
                      className="ml-auto text-sm"
                    />
                  ) : null}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </>
  );
}

/**
 * Provides the global command palette: Ctrl/Cmd-K toggles it, Escape closes it,
 * and `open()` is available to the top bar's search button.
 */
export function CommandPaletteProvider({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    function onKey(e: KeyboardEvent): void {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const value = React.useMemo(() => ({ open: () => setOpen(true) }), []);

  return (
    <CommandPaletteContext.Provider value={value}>
      {children}
      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-pitch/60" />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="fixed left-1/2 top-[12dvh] z-50 w-[calc(100%-1.5rem)] max-w-2xl -translate-x-1/2 border border-ink bg-surface text-ink outline-none"
          >
            <DialogPrimitive.Title className="sr-only">
              Search
            </DialogPrimitive.Title>
            <Palette onClose={() => setOpen(false)} />
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </CommandPaletteContext.Provider>
  );
}
