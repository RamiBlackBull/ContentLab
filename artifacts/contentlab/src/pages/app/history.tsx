import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { format, isSameDay, differenceInCalendarDays } from "date-fns";
import {
  useListGenerations,
  useDeleteGeneration,
  useUpdateGenerationVariations,
  getListGenerationsQueryKey,
  Generation,
  GenerationInputs,
  GenerationOutput,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Chip,
  Drawer,
  Modal,
  SearchField,
  Skeleton,
  Spinner,
  Table,
  TextArea,
} from "@heroui/react";
import { useToast } from "@/hooks/use-toast";
import {
  FileText,
  Copy,
  Trash2,
  Edit2,
  CheckCircle2,
  ArrowRight,
  X,
  RotateCcw,
  ArrowUp,
  ArrowDown,
  ChevronsUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

/* ------------------------------------------------------------------ */
/* Pure helpers (exported for unit tests)                              */
/* ------------------------------------------------------------------ */

export type OutputType = "hooks" | "scripts" | "adCopy";
export type TypeFilter = "all" | OutputType;
export type DatePreset = "all" | "today" | "yesterday" | "7d" | "30d";
export type SortKey =
  | "date"
  | "type"
  | "topic"
  | "service"
  | "platform"
  | "variations";
export type SortDir = "asc" | "desc";
export type SortState = { key: SortKey; dir: SortDir };

export type HistoryFilters = {
  query: string;
  datePreset: DatePreset;
  type: TypeFilter;
  service: string;
  platform: string;
};

export const DEFAULT_FILTERS: HistoryFilters = {
  query: "",
  datePreset: "all",
  type: "all",
  service: "all",
  platform: "all",
};

const OUTPUT_TYPE_LABEL: Record<OutputType, string> = {
  hooks: "Hooks",
  scripts: "Scripts",
  adCopy: "Ad Copy",
};

const DAY_MS = 24 * 60 * 60 * 1000;

export function getOutputTypes(gen: Generation): OutputType[] {
  const types: OutputType[] = [];
  if (gen.output?.hooks?.length) types.push("hooks");
  if (gen.output?.scripts?.length) types.push("scripts");
  if (gen.output?.adCopy?.length) types.push("adCopy");
  return types;
}

function friendlyMode(mode: string): string {
  const cleaned = mode.replace(/_/g, " ").trim();
  if (!cleaned) return "Generation";
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function getTypeLabel(gen: Generation): string {
  const types = getOutputTypes(gen);
  if (types.length === 0) return friendlyMode(gen.mode);
  return types.map((t) => OUTPUT_TYPE_LABEL[t]).join(" + ");
}

export const DEFAULT_SORT: SortState = { key: "date", dir: "desc" };

export function sortGenerations(
  list: Generation[],
  sort: SortState,
): Generation[] {
  const factor = sort.dir === "asc" ? 1 : -1;
  return [...list].sort((a, b) => {
    let cmp = 0;
    switch (sort.key) {
      case "date":
        cmp =
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        break;
      case "variations":
        cmp = (a.variations ?? 0) - (b.variations ?? 0);
        break;
      case "type":
        cmp = getTypeLabel(a).localeCompare(getTypeLabel(b));
        break;
      case "topic":
        cmp = (a.inputs.topic ?? "").localeCompare(b.inputs.topic ?? "");
        break;
      case "service":
        cmp = (a.inputs.service ?? "").localeCompare(b.inputs.service ?? "");
        break;
      case "platform":
        cmp = (a.inputs.platform ?? "").localeCompare(b.inputs.platform ?? "");
        break;
    }
    if (cmp !== 0) return cmp * factor;
    // Stable tiebreak: newest first.
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

export function matchesDatePreset(
  date: Date,
  preset: DatePreset,
  now: Date = new Date(),
): boolean {
  switch (preset) {
    case "all":
      return true;
    case "today":
      return isSameDay(date, now);
    case "yesterday":
      return differenceInCalendarDays(now, date) === 1;
    case "7d":
      return date.getTime() >= now.getTime() - 7 * DAY_MS;
    case "30d":
      return date.getTime() >= now.getTime() - 30 * DAY_MS;
    default:
      return true;
  }
}

export function filterGenerations(
  list: Generation[],
  filters: HistoryFilters,
  now: Date = new Date(),
): Generation[] {
  const query = filters.query.trim().toLowerCase();
  return list.filter((gen) => {
    if (query && !(gen.inputs.topic ?? "").toLowerCase().includes(query)) {
      return false;
    }
    if (filters.type !== "all" && !getOutputTypes(gen).includes(filters.type)) {
      return false;
    }
    if (
      filters.service !== "all" &&
      (gen.inputs.service ?? "") !== filters.service
    ) {
      return false;
    }
    if (
      filters.platform !== "all" &&
      (gen.inputs.platform ?? "") !== filters.platform
    ) {
      return false;
    }
    if (!matchesDatePreset(new Date(gen.createdAt), filters.datePreset, now)) {
      return false;
    }
    return true;
  });
}

const PAGE_SIZE_OPTIONS = [50, 100] as const;
const DEFAULT_PAGE_SIZE = 50;

const DATE_PRESETS: { value: DatePreset; label: string }[] = [
  { value: "all", label: "Any time" },
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
];

const TYPE_OPTIONS: { value: TypeFilter; label: string }[] = [
  { value: "all", label: "All types" },
  { value: "hooks", label: "Hooks" },
  { value: "scripts", label: "Scripts" },
  { value: "adCopy", label: "Ad Copy" },
];

/* Theme helper: overlays portal outside the .bb-theme scope, so they
   need the class re-applied to pick up the BlackBull tokens. */
function overlayThemeClass(): string {
  if (
    typeof document !== "undefined" &&
    document.documentElement.classList.contains("dark")
  ) {
    return "bb-theme dark";
  }
  return "bb-theme";
}

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === "undefined" || !window.matchMedia) return true;
    return window.matchMedia("(min-width: 768px)").matches;
  });
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mql = window.matchMedia("(min-width: 768px)");
    const handler = () => setIsDesktop(mql.matches);
    handler();
    mql.addEventListener("change", handler);
    return () => mql.removeEventListener("change", handler);
  }, []);
  return isDesktop;
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function History() {
  const { data: generations, isLoading } = useListGenerations();
  const deleteGeneration = useDeleteGeneration();
  const updateGeneration = useUpdateGenerationVariations();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const isDesktop = useIsDesktop();

  const [filters, setFilters] = useState<HistoryFilters>(DEFAULT_FILTERS);
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [page, setPage] = useState(1);
  const [selectedGen, setSelectedGen] = useState<Generation | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const all = useMemo(() => generations ?? [], [generations]);

  const serviceOptions = useMemo(
    () =>
      Array.from(
        new Set(
          all
            .map((g) => g.inputs.service)
            .filter((s): s is string => Boolean(s)),
        ),
      ).sort(),
    [all],
  );
  const platformOptions = useMemo(
    () =>
      Array.from(
        new Set(
          all
            .map((g) => g.inputs.platform)
            .filter((p): p is string => Boolean(p)),
        ),
      ).sort(),
    [all],
  );

  const filtered = useMemo(
    () => filterGenerations(all, filters),
    [all, filters],
  );
  const sorted = useMemo(() => sortGenerations(filtered, sort), [filtered, sort]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));

  // Reset to the first page whenever the result set, ordering, or page size changes.
  useEffect(() => {
    setPage(1);
  }, [filters, sort, pageSize]);

  // Clamp the page if the list shrinks (e.g. after a delete).
  useEffect(() => {
    setPage((p) => Math.min(p, totalPages));
  }, [totalPages]);

  const pageItems = useMemo(
    () => sorted.slice((page - 1) * pageSize, page * pageSize),
    [sorted, page, pageSize],
  );

  const toggleSort = (key: SortKey) =>
    setSort((s) =>
      s.key === key
        ? { key, dir: s.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "date" ? "desc" : "asc" },
    );

  const filtersActive =
    filters.query !== DEFAULT_FILTERS.query ||
    filters.datePreset !== DEFAULT_FILTERS.datePreset ||
    filters.type !== DEFAULT_FILTERS.type ||
    filters.service !== DEFAULT_FILTERS.service ||
    filters.platform !== DEFAULT_FILTERS.platform;

  const resetFilters = () => setFilters(DEFAULT_FILTERS);

  const openDetail = (gen: Generation) => {
    setSelectedGen(gen);
    setDetailOpen(true);
  };

  const handleDelete = (id: number) => {
    deleteGeneration.mutate(
      { id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({
            queryKey: getListGenerationsQueryKey(),
          });
          toast({ title: "Generation deleted" });
          if (selectedGen?.id === id) setDetailOpen(false);
          setConfirmDeleteId(null);
        },
        onError: () => {
          toast({ variant: "destructive", title: "Failed to delete" });
        },
      },
    );
  };

  const handleSaveEdit = (
    type: keyof GenerationOutput,
    idx: number,
    newText: string,
  ) => {
    if (!selectedGen) return;
    const newOutput = { ...selectedGen.output };
    if (newOutput[type] && Array.isArray(newOutput[type])) {
      const arr = [...(newOutput[type] as string[])];
      arr[idx] = newText;
      newOutput[type] = arr;
    }
    updateGeneration.mutate(
      { id: selectedGen.id, data: { output: newOutput } },
      {
        onSuccess: () => {
          setSelectedGen({ ...selectedGen, output: newOutput });
          queryClient.invalidateQueries({
            queryKey: getListGenerationsQueryKey(),
          });
          toast({ title: "Saved" });
        },
        onError: () => {
          toast({ variant: "destructive", title: "Failed to save" });
        },
      },
    );
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({ title: "Copied to clipboard" });
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (all.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeading />
        <div
          className="rounded-xl border border-dashed flex flex-col items-center justify-center p-12 text-center"
          style={{ borderColor: "var(--border)", background: "var(--surface)" }}
        >
          <div
            className="h-16 w-16 rounded-full flex items-center justify-center mb-6"
            style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
          >
            <FileText className="h-8 w-8" />
          </div>
          <h2 className="text-xl font-semibold mb-2">No generations yet</h2>
          <p className="mb-6 max-w-md" style={{ color: "var(--muted)" }}>
            Your content generation history will appear here. Create your first
            piece to get started.
          </p>
          <Link href="/">
            <Button variant="primary" className="rounded-lg">
              Create Generation <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      <PageHeading />

      {/* Filter bar */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2.5">
          <SearchField
            aria-label="Search by topic"
            value={filters.query}
            onChange={(query) => setFilters((f) => ({ ...f, query }))}
            className="w-full sm:max-w-xs"
          >
            <SearchField.Group className="h-10 rounded-lg">
              <SearchField.SearchIcon />
              <SearchField.Input
                placeholder="Search topics"
                data-testid="input-search-history"
              />
              <SearchField.ClearButton />
            </SearchField.Group>
          </SearchField>

          <FilterSelect
            ariaLabel="Filter by date"
            testId="select-filter-date"
            value={filters.datePreset}
            options={DATE_PRESETS}
            onChange={(v) =>
              setFilters((f) => ({ ...f, datePreset: v as DatePreset }))
            }
          />

          <FilterSelect
            ariaLabel="Filter by content type"
            testId="select-filter-type"
            value={filters.type}
            options={TYPE_OPTIONS}
            onChange={(v) =>
              setFilters((f) => ({ ...f, type: v as TypeFilter }))
            }
          />

          {serviceOptions.length > 1 && (
            <FilterSelect
              ariaLabel="Filter by service"
              testId="select-filter-service"
              value={filters.service}
              options={[
                { value: "all", label: "All services" },
                ...serviceOptions.map((s) => ({ value: s, label: s })),
              ]}
              onChange={(v) => setFilters((f) => ({ ...f, service: v }))}
            />
          )}

          {platformOptions.length > 1 && (
            <FilterSelect
              ariaLabel="Filter by platform"
              testId="select-filter-platform"
              value={filters.platform}
              options={[
                { value: "all", label: "All platforms" },
                ...platformOptions.map((p) => ({ value: p, label: p })),
              ]}
              onChange={(v) => setFilters((f) => ({ ...f, platform: v }))}
            />
          )}
        </div>

        <div className="flex items-center justify-between gap-3">
          <span
            className="text-xs"
            style={{ color: "var(--muted)" }}
            data-testid="text-result-count"
          >
            {filtered.length}{" "}
            {filtered.length === 1 ? "generation" : "generations"}
            {filtersActive ? ` of ${all.length}` : ""}
          </span>
          {filtersActive && (
            <Button
              variant="ghost"
              size="sm"
              onPress={resetFilters}
              data-testid="button-reset-filters"
            >
              <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
              Reset
            </Button>
          )}
        </div>
      </div>

      {/* Table or empty-filter state */}
      {filtered.length === 0 ? (
        <div
          className="rounded-xl border flex flex-col items-center justify-center p-10 text-center"
          style={{ borderColor: "var(--border)", background: "var(--surface)" }}
        >
          <h2 className="text-base font-semibold mb-1">No matches</h2>
          <p className="text-sm mb-4" style={{ color: "var(--muted)" }}>
            No generations match your current filters.
          </p>
          <Button
            variant="secondary"
            size="sm"
            className="rounded-lg"
            onPress={resetFilters}
            data-testid="button-reset-filters-empty"
          >
            Clear filters
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <HistoryTable
            items={pageItems}
            sort={sort}
            onSort={toggleSort}
            onOpen={openDetail}
            onDelete={(id) => setConfirmDeleteId(id)}
          />
          <PaginationBar
            page={page}
            totalPages={totalPages}
            pageSize={pageSize}
            total={sorted.length}
            onPrev={() => setPage((p) => Math.max(1, p - 1))}
            onNext={() => setPage((p) => Math.min(totalPages, p + 1))}
            onPageSize={setPageSize}
          />
        </div>
      )}

      {/* Detail: Modal on desktop, Drawer (bottom sheet) on mobile.
          Kept always mounted and toggled via `isOpen` (the react-aria
          pattern). Conditionally mounting the overlay open in the same
          tick as the row click made the triggering click leak to the
          overlay's outside-press handler, instantly dismissing it ("the
          detail flashes open then closes"). The lingering close-animation
          backdrop is handled by a global CSS rule in index.css. */}
      {isDesktop ? (
        <Modal isOpen={detailOpen} onOpenChange={setDetailOpen}>
          <Modal.Backdrop />
          <Modal.Container placement="center" size="lg" scroll="inside">
            <Modal.Dialog aria-label="Generation details">
              <div
                className={overlayThemeClass()}
                style={{
                  background: "var(--overlay)",
                  color: "var(--foreground)",
                }}
              >
                {selectedGen && (
                  <DetailBody
                    gen={selectedGen}
                    onClose={() => setDetailOpen(false)}
                    onCopy={handleCopy}
                    onSaveEdit={handleSaveEdit}
                    onDelete={() => setConfirmDeleteId(selectedGen.id)}
                  />
                )}
              </div>
            </Modal.Dialog>
          </Modal.Container>
        </Modal>
      ) : (
        <Drawer isOpen={detailOpen} onOpenChange={setDetailOpen}>
          <Drawer.Backdrop />
          <Drawer.Content
            placement="bottom"
            className="max-h-[88vh] rounded-t-2xl p-0"
          >
            <Drawer.Dialog className="h-full p-0" aria-label="Generation details">
              <div
                className={`${overlayThemeClass()} h-full`}
                style={{
                  background: "var(--overlay)",
                  color: "var(--foreground)",
                }}
              >
                {selectedGen && (
                  <DetailBody
                    gen={selectedGen}
                    onClose={() => setDetailOpen(false)}
                    onCopy={handleCopy}
                    onSaveEdit={handleSaveEdit}
                    onDelete={() => setConfirmDeleteId(selectedGen.id)}
                  />
                )}
              </div>
            </Drawer.Dialog>
          </Drawer.Content>
        </Drawer>
      )}

      {/* Delete confirm */}
      <Modal
        isOpen={confirmDeleteId !== null}
        onOpenChange={(o) => !o && setConfirmDeleteId(null)}
      >
        <Modal.Backdrop />
        <Modal.Container placement="center" size="xs">
          <Modal.Dialog aria-label="Delete confirmation">
            <div
              className={`${overlayThemeClass()} p-6 space-y-4`}
              style={{
                background: "var(--overlay)",
                color: "var(--foreground)",
              }}
            >
              <div>
                <h3 className="text-lg font-semibold">
                  Delete this generation?
                </h3>
                <p className="text-sm mt-1" style={{ color: "var(--muted)" }}>
                  This action can't be undone.
                </p>
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  variant="ghost"
                  onPress={() => setConfirmDeleteId(null)}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  className="rounded-lg"
                  onPress={() =>
                    confirmDeleteId !== null && handleDelete(confirmDeleteId)
                  }
                  isDisabled={deleteGeneration.isPending}
                  data-testid="button-confirm-delete"
                >
                  {deleteGeneration.isPending && (
                    <Spinner className="mr-2 h-3.5 w-3.5" />
                  )}
                  Delete
                </Button>
              </div>
            </div>
          </Modal.Dialog>
        </Modal.Container>
      </Modal>
    </div>
  );
}

function PageHeading() {
  return (
    <div>
      <h1
        className="text-2xl md:text-3xl font-semibold"
        style={{ color: "var(--foreground)" }}
      >
        History
      </h1>
      <p className="text-sm mt-1" style={{ color: "var(--muted)" }}>
        Review and manage your past generations.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Bucket table                                                        */
/* ------------------------------------------------------------------ */

function SortHeader({
  label,
  col,
  sort,
  onSort,
}: {
  label: string;
  col: SortKey;
  sort: SortState;
  onSort: (key: SortKey) => void;
}) {
  const active = sort.key === col;
  const Icon = !active ? ChevronsUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <Button
      variant="ghost"
      size="sm"
      onPress={() => onSort(col)}
      className="h-auto min-w-0 gap-1 px-0 py-0 font-medium bg-transparent hover:bg-transparent"
      aria-label={`Sort by ${label}`}
      data-testid={`sort-${col}`}
    >
      {label}
      <Icon className="h-3.5 w-3.5" style={{ opacity: active ? 1 : 0.4 }} />
    </Button>
  );
}

function HistoryTable({
  items,
  sort,
  onSort,
  onOpen,
  onDelete,
}: {
  items: Generation[];
  sort: SortState;
  onSort: (key: SortKey) => void;
  onOpen: (gen: Generation) => void;
  onDelete: (id: number) => void;
}) {
  return (
    <div
      className="rounded-xl border overflow-x-auto"
      style={{ borderColor: "var(--border)", background: "var(--surface)" }}
    >
      <Table className="w-full">
        <Table.Content aria-label="Generation history">
          <Table.Header>
            <Table.Column isRowHeader className="w-[110px]">
              <SortHeader label="Date" col="date" sort={sort} onSort={onSort} />
            </Table.Column>
            <Table.Column>
              <SortHeader label="Type" col="type" sort={sort} onSort={onSort} />
            </Table.Column>
            <Table.Column>
              <SortHeader label="Topic" col="topic" sort={sort} onSort={onSort} />
            </Table.Column>
            <Table.Column className="hidden md:table-cell">
              <SortHeader
                label="Service"
                col="service"
                sort={sort}
                onSort={onSort}
              />
            </Table.Column>
            <Table.Column className="hidden md:table-cell">
              <SortHeader
                label="Platform"
                col="platform"
                sort={sort}
                onSort={onSort}
              />
            </Table.Column>
            <Table.Column className="hidden sm:table-cell w-[100px]">
              <SortHeader
                label="Variations"
                col="variations"
                sort={sort}
                onSort={onSort}
              />
            </Table.Column>
            <Table.Column className="w-[56px]">
              <span className="sr-only">Actions</span>
            </Table.Column>
          </Table.Header>
          <Table.Body>
            {items.map((gen) => (
              <Table.Row
                key={gen.id}
                onAction={() => onOpen(gen)}
                className="cursor-pointer"
                data-testid={`row-generation-${gen.id}`}
              >
                <Table.Cell
                  className="whitespace-nowrap text-xs"
                  style={{ color: "var(--muted)" }}
                >
                  {format(new Date(gen.createdAt), "MMM d")}
                  <span className="block">
                    {format(new Date(gen.createdAt), "h:mm a")}
                  </span>
                </Table.Cell>
                <Table.Cell>
                  <Chip size="sm" variant="soft" className="whitespace-nowrap">
                    {getTypeLabel(gen)}
                  </Chip>
                </Table.Cell>
                <Table.Cell className="max-w-[260px]">
                  <span className="block truncate font-medium">
                    {gen.inputs.topic}
                  </span>
                </Table.Cell>
                <Table.Cell className="hidden md:table-cell text-sm capitalize">
                  {gen.inputs.service || "-"}
                </Table.Cell>
                <Table.Cell className="hidden md:table-cell text-sm capitalize">
                  {gen.inputs.platform || "-"}
                </Table.Cell>
                <Table.Cell className="hidden sm:table-cell text-sm tabular-nums">
                  {gen.variations}
                </Table.Cell>
                <Table.Cell>
                  {/* Stop row activation so deleting never opens the detail view. */}
                  <span
                    className="inline-flex"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0"
                      onPress={() => onDelete(gen.id)}
                      data-testid={`button-delete-${gen.id}`}
                      aria-label="Delete generation"
                    >
                      <Trash2
                        className="h-4 w-4"
                        style={{ color: "var(--danger)" }}
                      />
                    </Button>
                  </span>
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Content>
      </Table>
    </div>
  );
}

function PaginationBar({
  page,
  totalPages,
  pageSize,
  total,
  onPrev,
  onNext,
  onPageSize,
}: {
  page: number;
  totalPages: number;
  pageSize: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
  onPageSize: (size: number) => void;
}) {
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);
  return (
    <div
      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
      data-testid="pagination-controls"
    >
      <div className="flex items-center gap-2">
        <span className="text-xs" style={{ color: "var(--muted)" }}>
          Rows per page
        </span>
        <div className="relative">
          <select
            aria-label="Rows per page"
            value={String(pageSize)}
            onChange={(e) =>
              onPageSize(
                e.target.value === ""
                  ? DEFAULT_PAGE_SIZE
                  : Number(e.target.value),
              )
            }
            data-testid="select-page-size"
            className="appearance-none rounded-lg border h-9 pl-3 pr-9 text-sm font-medium focus:outline-none"
            style={{
              background: "var(--field-background)",
              color: "var(--field-foreground)",
              borderColor: "var(--border)",
            }}
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2"
            style={{ color: "var(--muted)" }}
          />
        </div>
      </div>

      <div className="flex items-center gap-3">
        <span
          className="text-xs tabular-nums"
          style={{ color: "var(--muted)" }}
          data-testid="text-page-info"
        >
          {start}-{end} of {total} · Page {page} of {totalPages}
        </span>
        <div className="flex items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            className="h-9 w-9 p-0 rounded-lg"
            onPress={onPrev}
            isDisabled={page <= 1}
            aria-label="Previous page"
            data-testid="button-prev-page"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className="h-9 w-9 p-0 rounded-lg"
            onPress={onNext}
            isDisabled={page >= totalPages}
            aria-label="Next page"
            data-testid="button-next-page"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Filter select                                                       */
/* ------------------------------------------------------------------ */

function FilterSelect({
  value,
  options,
  onChange,
  ariaLabel,
  testId,
}: {
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  ariaLabel: string;
  testId?: string;
}) {
  return (
    <div className="relative w-full sm:w-auto sm:min-w-[150px]">
      <select
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid={testId}
        className="w-full appearance-none rounded-lg border h-10 pl-3 pr-9 text-sm font-medium focus:outline-none"
        style={{
          background: "var(--field-background)",
          color: "var(--field-foreground)",
          borderColor: "var(--border)",
        }}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2"
        style={{ color: "var(--muted)" }}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Detail view                                                         */
/* ------------------------------------------------------------------ */

const BRIEF_FIELDS: { key: keyof GenerationInputs; label: string }[] = [
  { key: "service", label: "Service" },
  { key: "platform", label: "Platform" },
  { key: "audience", label: "Audience" },
  { key: "tone", label: "Tone" },
  { key: "length", label: "Length" },
  { key: "cta", label: "Call to action" },
  { key: "stage", label: "Stage" },
  { key: "format", label: "Format" },
  { key: "positioning", label: "Positioning" },
  { key: "emojis", label: "Emojis" },
  { key: "transcript", label: "Transcript" },
];

function briefValue(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") return null;
  return String(value);
}

function DetailBody({
  gen,
  onClose,
  onCopy,
  onSaveEdit,
  onDelete,
}: {
  gen: Generation;
  onClose: () => void;
  onCopy: (text: string) => void;
  onSaveEdit: (type: keyof GenerationOutput, idx: number, text: string) => void;
  onDelete: () => void;
}) {
  const briefItems = BRIEF_FIELDS.map((f) => ({
    label: f.label,
    value: briefValue(gen.inputs[f.key]),
    full: f.key === "transcript",
  })).filter((item) => item.value !== null);

  return (
    <>
      <div
        className="flex items-start justify-between gap-4 px-5 md:px-6 pt-5 md:pt-6 pb-4 border-b"
        style={{ borderColor: "var(--border)" }}
      >
        <div className="min-w-0 flex-1">
          <Chip size="sm" variant="soft" className="mb-2">
            {getTypeLabel(gen)}
          </Chip>
          <h2 className="text-lg md:text-xl font-semibold leading-snug break-words">
            {gen.inputs.topic}
          </h2>
          <p className="text-xs mt-1" style={{ color: "var(--muted)" }}>
            {format(new Date(gen.createdAt), "MMM d, yyyy 'at' h:mm a")}
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 w-8 p-0 shrink-0"
          onPress={onClose}
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="px-5 md:px-6 py-5 space-y-6 max-h-[68vh] overflow-y-auto">
        {briefItems.length > 0 && (
          <div
            className="rounded-lg p-4 text-sm grid grid-cols-2 md:grid-cols-3 gap-4"
            style={{ background: "var(--surface-secondary)" }}
          >
            {briefItems.map((item) => (
              <div
                key={item.label}
                className={item.full ? "col-span-full" : ""}
              >
                <span
                  className="font-semibold block mb-1 text-[11px] uppercase tracking-wide"
                  style={{ color: "var(--muted)" }}
                >
                  {item.label}
                </span>
                <span className="break-words text-sm">{item.value}</span>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-6">
          {gen.output?.hooks?.length ? (
            <DetailColumn
              title="Hooks"
              items={gen.output.hooks}
              onCopy={onCopy}
              onSave={(idx, t) => onSaveEdit("hooks", idx, t)}
            />
          ) : null}
          {gen.output?.scripts?.length ? (
            <DetailColumn
              title="Scripts"
              items={gen.output.scripts}
              onCopy={onCopy}
              onSave={(idx, t) => onSaveEdit("scripts", idx, t)}
            />
          ) : null}
          {gen.output?.adCopy?.length ? (
            <DetailColumn
              title="Ad Copy"
              items={gen.output.adCopy}
              onCopy={onCopy}
              onSave={(idx, t) => onSaveEdit("adCopy", idx, t)}
            />
          ) : null}
        </div>
      </div>

      <div
        className="flex justify-between items-center gap-3 px-5 md:px-6 py-4 border-t"
        style={{ borderColor: "var(--border)" }}
      >
        <Button
          variant="ghost"
          size="sm"
          onPress={onDelete}
          data-testid="button-delete-detail"
        >
          <Trash2
            className="h-4 w-4 mr-1.5"
            style={{ color: "var(--danger)" }}
          />
          Delete
        </Button>
        <Button variant="secondary" size="sm" onPress={onClose}>
          Close
        </Button>
      </div>
    </>
  );
}

function DetailColumn({
  title,
  items,
  onCopy,
  onSave,
}: {
  title: string;
  items: string[];
  onCopy: (text: string) => void;
  onSave: (idx: number, text: string) => void;
}) {
  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold">{title}</h3>
      {items.map((text, idx) => (
        <DetailVariationCard
          key={`${title}-${idx}`}
          text={text}
          onCopy={() => onCopy(text)}
          onSave={(t) => onSave(idx, t)}
        />
      ))}
    </div>
  );
}

function DetailVariationCard({
  text,
  onCopy,
  onSave,
}: {
  text: string;
  onCopy: () => void;
  onSave: (text: string) => void;
}) {
  const [value, setValue] = useState(text);
  const [isEditing, setIsEditing] = useState(false);

  useEffect(() => {
    setValue(text);
  }, [text]);

  return (
    <div
      className="rounded-lg border p-3 space-y-3"
      style={{ borderColor: "var(--border)", background: "var(--surface)" }}
    >
      {isEditing ? (
        <TextArea
          value={value}
          onChange={(e) =>
            setValue((e.target as HTMLTextAreaElement).value)
          }
          rows={4}
        />
      ) : (
        <div className="whitespace-pre-wrap text-sm leading-relaxed">
          {text}
        </div>
      )}
      <div className="flex items-center gap-1 justify-end">
        <Button variant="ghost" size="sm" onPress={onCopy}>
          <Copy className="h-3.5 w-3.5 mr-1.5" />
          Copy
        </Button>
        {isEditing ? (
          <Button
            variant="primary"
            size="sm"
            onPress={() => {
              onSave(value);
              setIsEditing(false);
            }}
          >
            <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
            Save
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            onPress={() => setIsEditing(true)}
          >
            <Edit2 className="h-3.5 w-3.5 mr-1.5" />
            Edit
          </Button>
        )}
      </div>
    </div>
  );
}
