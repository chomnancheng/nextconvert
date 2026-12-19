import { useEffect, useMemo, useState } from "react";
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, Loader2, Pencil, Plus, Search, Trash2, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/renderer/components/ui/input";
import { ScrollArea } from "@/renderer/components/ui/scroll-area";
import AccountSheet from "@/renderer/components/AccountSheet";
import { useTemplates } from "@/renderer/features/paragraph-tab/hooks/useTemplates";
import { useLayoutTemplates } from "@/renderer/features/paragraph-tab/hooks/useLayoutTemplates";
import { useWritingStyles } from "@/renderer/features/paragraph-tab/hooks/useWritingStyles";
import AccountLayoutPreview from "@/renderer/features/paragraph-tab/components/AccountLayoutPreview";
import type { Template } from "@/renderer/features/paragraph-tab/types";

function Avatar({ path }: { path: string }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setSrc(null);
    if (path) {
      window.nativeAPI.imageToDataUrl(path).then((u) => { if (!cancelled) setSrc(u); }).catch(() => {});
    }
    return () => { cancelled = true; };
  }, [path]);

  return (
    <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-muted">
      {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : <User className="h-4 w-4 text-muted-foreground" aria-hidden />}
    </div>
  );
}

/** Converter accounts (profiles used by Reel Stories → By Paragraph): table list, add/edit in a side sheet. */
export default function Accounts() {
  const { templates, loading, createTemplate, updateTemplate, deleteTemplate } = useTemplates();
  const [editing, setEditing] = useState<Template | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [sorting, setSorting] = useState<SortingState>([{ id: "createdAt", desc: true }]);
  const [filter, setFilter] = useState("");
  const { templates: layouts } = useLayoutTemplates();
  const { styles } = useWritingStyles();

  const openNew = () => { setEditing(null); setSheetOpen(true); };
  const openEdit = (t: Template) => { setEditing(t); setSheetOpen(true); };
  const closeSheet = () => { setSheetOpen(false); setEditing(null); };

  const columns = useMemo<ColumnDef<Template>[]>(
    () => [
      {
        id: "profileName",
        header: "Account",
        accessorFn: (t) => t.profileName || t.name,
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <Avatar path={row.original.profileImage} />
            <span className="truncate font-medium">{row.original.profileName || row.original.name}</span>
          </div>
        ),
      },
      {
        id: "layout",
        header: "Layout",
        accessorFn: (t) => layouts.find((l) => l.id === t.layoutId)?.name ?? "",
        cell: ({ row }) => {
          const layout = layouts.find((l) => l.id === row.original.layoutId);
          if (!layout) return <span className="text-muted-foreground">Any</span>;
          return (
            <div className="flex items-center gap-2.5">
              <div className="h-[72px] w-[41px] shrink-0 overflow-hidden rounded-md border border-border">
                <AccountLayoutPreview layout={layout} account={row.original} />
              </div>
              <span className="truncate">{layout.name}</span>
            </div>
          );
        },
      },
      {
        id: "writingStyle",
        header: "Writing style",
        accessorFn: (t) => styles.find((st) => st.id === t.writingStyleId)?.name ?? "",
        cell: ({ getValue }) => {
          const v = getValue<string>();
          return v ? <span className="block max-w-[180px] truncate">{v}</span> : <span className="text-muted-foreground">Any</span>;
        },
      },
      {
        id: "outputDir",
        header: "Output folder",
        accessorFn: (t) => t.outputDir ?? "",
        cell: ({ getValue }) => {
          const v = getValue<string>();
          return v ? (
            <span className="block max-w-[260px] truncate font-mono text-[11px]" title={v}>{v}</span>
          ) : (
            <span className="text-muted-foreground">Settings default</span>
          );
        },
      },
      {
        id: "readMoreText",
        header: "Call to action",
        accessorFn: (t) => t.readMoreText ?? "",
        cell: ({ getValue }) => <span className="block max-w-[220px] truncate text-muted-foreground">{getValue<string>() || "—"}</span>,
      },
      {
        id: "createdAt",
        header: "Added",
        accessorFn: (t) => t.createdAt,
        cell: ({ getValue }) => <span className="text-muted-foreground">{new Date(getValue<string>()).toLocaleDateString()}</span>,
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        cell: ({ row }) => {
          const t = row.original;
          return pendingDelete === t.id ? (
            <div className="flex items-center justify-end gap-1.5 text-xs" onClick={(e) => e.stopPropagation()}>
              <span className="text-destructive">Delete?</span>
              <button type="button" className="rounded bg-destructive px-2 py-1 font-semibold text-destructive-foreground" onClick={() => { deleteTemplate(t.id); setPendingDelete(null); }}>
                Yes
              </button>
              <button type="button" className="rounded border border-border px-2 py-1" onClick={() => setPendingDelete(null)}>
                No
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-end gap-0.5" onClick={(e) => e.stopPropagation()}>
              <button type="button" title="Edit" className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => openEdit(t)}>
                <Pencil className="h-3.5 w-3.5" aria-hidden />
                <span className="sr-only">Edit {t.profileName}</span>
              </button>
              <button type="button" title="Delete" className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive" onClick={() => setPendingDelete(t.id)}>
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
                <span className="sr-only">Delete {t.profileName}</span>
              </button>
            </div>
          );
        },
      },
    ],
    [pendingDelete, deleteTemplate, layouts, styles],
  );

  const table = useReactTable({
    data: templates,
    columns,
    state: { sorting, globalFilter: filter },
    onSortingChange: setSorting,
    onGlobalFilterChange: setFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    globalFilterFn: "includesString",
  });

  const rows = table.getRowModel().rows;

  return (
    <ScrollArea className="h-full flex-1">
      <div className="flex w-full flex-col gap-5 px-8 pb-16 pt-8">
        <header className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-[20px] font-semibold tracking-tight">Accounts</h1>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Pages and profiles you convert for. Each sets the name, photo, layout and output folder used in Image to Reels and AI Reels.
            </p>
          </div>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-primary px-3 text-[13px] font-medium text-primary-foreground hover:opacity-90"
          >
            <Plus className="h-4 w-4" aria-hidden /> New account
          </button>
        </header>

        <div className="relative max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search accounts…" className="pl-8" aria-label="Search accounts" />
        </div>

        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <table className="w-full text-[13px]">
            <thead className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((h) => {
                    const canSort = h.column.getCanSort();
                    const dir = h.column.getIsSorted();
                    return (
                      <th key={h.id} className="px-4 py-2.5 font-medium" aria-sort={dir === "asc" ? "ascending" : dir === "desc" ? "descending" : undefined}>
                        {h.isPlaceholder ? null : canSort ? (
                          <button type="button" className="inline-flex items-center gap-1 hover:text-foreground" onClick={h.column.getToggleSortingHandler()}>
                            {flexRender(h.column.columnDef.header, h.getContext())}
                            {dir === "asc" ? <ArrowUp className="h-3 w-3" /> : dir === "desc" ? <ArrowDown className="h-3 w-3" /> : <ArrowUpDown className="h-3 w-3 opacity-40" />}
                          </button>
                        ) : (
                          flexRender(h.column.columnDef.header, h.getContext())
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={columns.length} className="px-4 py-10 text-center text-muted-foreground">
                  <Loader2 className="mx-auto h-4 w-4 animate-spin" aria-label="Loading" />
                </td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={columns.length} className="px-4 py-10 text-center text-muted-foreground">
                  {templates.length === 0 ? "No accounts yet. Click “New account” to add one." : "No accounts match your search."}
                </td></tr>
              ) : (
                rows.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => openEdit(row.original)}
                    className={cn("cursor-pointer border-b border-border last:border-0 hover:bg-muted/40")}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-4 py-2.5">{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">{templates.length} account{templates.length === 1 ? "" : "s"}</p>
      </div>

      <AccountSheet
        open={sheetOpen}
        account={editing}
        onSave={(data) => {
          if (editing) updateTemplate(editing.id, data);
          else createTemplate(data);
          closeSheet();
        }}
        onDelete={editing ? () => { deleteTemplate(editing.id); closeSheet(); } : undefined}
        onClose={closeSheet}
      />
    </ScrollArea>
  );
}
