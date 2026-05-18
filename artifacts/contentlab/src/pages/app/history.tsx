import { useState } from "react";
import { Link } from "wouter";
import { format, isToday, isYesterday, isThisWeek } from "date-fns";
import {
  useListGenerations,
  useDeleteGeneration,
  useUpdateGenerationVariations,
  getListGenerationsQueryKey,
  Generation,
  GenerationOutput,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Card,
  Chip,
  Modal,
  Skeleton,
  Spinner,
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
} from "lucide-react";

export default function History() {
  const { data: generations, isLoading } = useListGenerations();
  const deleteGeneration = useDeleteGeneration();
  const updateGeneration = useUpdateGenerationVariations();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [selectedGen, setSelectedGen] = useState<Generation | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-48" />
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (!generations || generations.length === 0) {
    return (
      <div className="space-y-6">
        <h1
          className="text-2xl md:text-3xl font-semibold"
          style={{ color: "var(--foreground)" }}
        >
          History
        </h1>
        <Card className="border-dashed">
          <Card.Content className="flex flex-col items-center justify-center p-12 text-center">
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
            <Link href="/app">
              <Button variant="primary" className="rounded-lg">
                Create Generation <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
          </Card.Content>
        </Card>
      </div>
    );
  }

  const groups: Record<string, Generation[]> = {
    Today: [],
    Yesterday: [],
    "This Week": [],
    Older: [],
  };
  generations.forEach((gen) => {
    const date = new Date(gen.createdAt);
    if (isToday(date)) groups["Today"].push(gen);
    else if (isYesterday(date)) groups["Yesterday"].push(gen);
    else if (isThisWeek(date)) groups["This Week"].push(gen);
    else groups["Older"].push(gen);
  });

  const handleDelete = (id: number) => {
    deleteGeneration.mutate(
      { id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListGenerationsQueryKey() });
          toast({ title: "Generation deleted" });
          if (selectedGen?.id === id) setDialogOpen(false);
          setConfirmDeleteId(null);
        },
        onError: () => {
          toast({ variant: "destructive", title: "Failed to delete" });
        },
      },
    );
  };

  const handleSaveEdit = (type: keyof GenerationOutput, idx: number, newText: string) => {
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
          queryClient.invalidateQueries({ queryKey: getListGenerationsQueryKey() });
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

  return (
    <div className="space-y-8 pb-12">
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

      <div className="space-y-10">
        {Object.entries(groups).map(([groupName, items]) => {
          if (items.length === 0) return null;
          return (
            <div key={groupName} className="space-y-4">
              <h2
                className="text-xs font-semibold uppercase tracking-wider"
                style={{ color: "var(--muted)" }}
              >
                {groupName}
              </h2>
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                {items.map((gen) => (
                  <Card
                    key={gen.id}
                    className="cursor-pointer transition-colors flex flex-col h-full hover:shadow-sm"
                    onClick={() => {
                      setSelectedGen(gen);
                      setDialogOpen(true);
                    }}
                    data-testid={`card-generation-${gen.id}`}
                  >
                    <Card.Header className="pb-2">
                      <div className="flex justify-between items-start gap-2">
                        <Chip size="sm" variant="soft" className="capitalize">
                          {gen.mode.replace(/_/g, " ")}
                        </Chip>
                        <span className="text-xs" style={{ color: "var(--muted)" }}>
                          {format(new Date(gen.createdAt), "MMM d, h:mm a")}
                        </span>
                      </div>
                      <Card.Title className="text-base leading-snug mt-2 line-clamp-2">
                        {gen.inputs.topic}
                      </Card.Title>
                    </Card.Header>
                    <Card.Content className="flex-1">
                      <div
                        className="text-sm line-clamp-3"
                        style={{ color: "var(--muted)" }}
                      >
                        {gen.inputs.transcript ||
                          gen.inputs.audience ||
                          "No additional context"}
                      </div>
                    </Card.Content>
                    <Card.Footer
                      className="pt-2 border-t text-xs flex justify-between items-center"
                      style={{ borderColor: "var(--border)", color: "var(--muted)" }}
                    >
                      <span>{gen.variations} variations</span>
                      <span onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0"
                          onPress={() => setConfirmDeleteId(gen.id)}
                          data-testid={`button-delete-${gen.id}`}
                          aria-label="Delete generation"
                        >
                          <Trash2 className="h-3.5 w-3.5" style={{ color: "var(--danger)" }} />
                        </Button>
                      </span>
                    </Card.Footer>
                  </Card>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Detail modal */}
      <Modal isOpen={dialogOpen} onOpenChange={setDialogOpen}>
        <Modal.Backdrop />
        <Modal.Container placement="center" size="lg" scroll="inside">
          <Modal.Dialog aria-label="Generation details">
            <div
              className="bb-theme"
              style={{ background: "var(--overlay)", color: "var(--foreground)" }}
            >
              {selectedGen && (
                <>
                  <div
                    className="flex items-start justify-between gap-4 px-6 pt-6 pb-4 border-b"
                    style={{ borderColor: "var(--border)" }}
                  >
                    <div className="min-w-0 flex-1">
                      <Chip size="sm" variant="soft" className="capitalize mb-2">
                        {selectedGen.mode.replace(/_/g, " ")}
                      </Chip>
                      <h2 className="text-xl font-semibold leading-snug break-words">
                        {selectedGen.inputs.topic}
                      </h2>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0 shrink-0"
                      onPress={() => setDialogOpen(false)}
                      aria-label="Close"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                  <div className="px-6 py-5 space-y-6 max-h-[70vh] overflow-y-auto">
                    <div
                      className="rounded-lg p-4 text-sm grid grid-cols-2 md:grid-cols-4 gap-4"
                      style={{ background: "var(--surface-secondary)" }}
                    >
                      {Object.entries(selectedGen.inputs).map(([k, v]) => {
                        if (!v) return null;
                        return (
                          <div
                            key={k}
                            className={k === "transcript" ? "col-span-full" : ""}
                          >
                            <span
                              className="font-semibold capitalize block mb-1 text-xs uppercase tracking-wide"
                              style={{ color: "var(--muted)" }}
                            >
                              {k}
                            </span>
                            <span className="break-words line-clamp-3 text-sm">
                              {String(v)}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    <div className="grid lg:grid-cols-3 gap-6 items-start">
                      {selectedGen.output.hooks?.length ? (
                        <DetailColumn
                          title="Hooks"
                          items={selectedGen.output.hooks}
                          onCopy={handleCopy}
                          onSave={(idx, t) => handleSaveEdit("hooks", idx, t)}
                        />
                      ) : null}
                      {selectedGen.output.scripts?.length ? (
                        <DetailColumn
                          title="Scripts"
                          items={selectedGen.output.scripts}
                          onCopy={handleCopy}
                          onSave={(idx, t) => handleSaveEdit("scripts", idx, t)}
                        />
                      ) : null}
                      {selectedGen.output.adCopy?.length ? (
                        <DetailColumn
                          title="Ad Copy"
                          items={selectedGen.output.adCopy}
                          onCopy={handleCopy}
                          onSave={(idx, t) => handleSaveEdit("adCopy", idx, t)}
                        />
                      ) : null}
                    </div>
                  </div>
                </>
              )}
            </div>
          </Modal.Dialog>
        </Modal.Container>
      </Modal>

      {/* Delete confirm modal */}
      <Modal isOpen={confirmDeleteId !== null} onOpenChange={(o) => !o && setConfirmDeleteId(null)}>
        <Modal.Backdrop />
        <Modal.Container placement="center" size="xs">
          <Modal.Dialog aria-label="Delete confirmation">
            <div
              className="bb-theme p-6 space-y-4"
              style={{ background: "var(--overlay)", color: "var(--foreground)" }}
            >
              <div>
                <h3 className="text-lg font-semibold">Delete this generation?</h3>
                <p className="text-sm mt-1" style={{ color: "var(--muted)" }}>
                  This action can't be undone.
                </p>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" onPress={() => setConfirmDeleteId(null)}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  className="rounded-lg"
                  onPress={() => confirmDeleteId !== null && handleDelete(confirmDeleteId)}
                  isDisabled={deleteGeneration.isPending}
                >
                  {deleteGeneration.isPending && <Spinner className="mr-2 h-3.5 w-3.5" />}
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

function DetailColumn({
  title,
  items,
  onCopy,
  onSave,
}: {
  title: string;
  items: string[];
  onCopy: (t: string) => void;
  onSave: (idx: number, t: string) => void;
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

  return (
    <div
      className="rounded-lg border p-3 space-y-3"
      style={{ borderColor: "var(--border)", background: "var(--surface)" }}
    >
      {isEditing ? (
        <TextArea
          value={value}
          onChange={(e) => setValue((e.target as HTMLTextAreaElement).value)}
          rows={4}
        />
      ) : (
        <div className="whitespace-pre-wrap text-sm leading-relaxed">{text}</div>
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
          <Button variant="ghost" size="sm" onPress={() => setIsEditing(true)}>
            <Edit2 className="h-3.5 w-3.5 mr-1.5" />
            Edit
          </Button>
        )}
      </div>
    </div>
  );
}
