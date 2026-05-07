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
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { FileText, Copy, Trash2, Edit2, CheckCircle2, ArrowRight } from "lucide-react";

export default function History() {
  const { data: generations, isLoading } = useListGenerations();
  const deleteGeneration = useDeleteGeneration();
  const updateGeneration = useUpdateGenerationVariations();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [selectedGen, setSelectedGen] = useState<Generation | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-48" />
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-32 w-full" />)}
        </div>
      </div>
    );
  }

  if (!generations || generations.length === 0) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-serif font-bold">History</h1>
        <Card className="border-dashed border-2 bg-secondary/20">
          <CardContent className="flex flex-col items-center justify-center p-12 text-center">
            <div className="h-16 w-16 bg-primary/10 rounded-full flex items-center justify-center mb-6">
              <FileText className="h-8 w-8 text-primary" />
            </div>
            <h2 className="text-xl font-bold mb-2">No generations yet</h2>
            <p className="text-muted-foreground mb-6 max-w-md">
              Your content generation history will appear here. Create your first piece of content to get started.
            </p>
            <Link href="/app">
              <Button>
                Create Generation <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Grouping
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
        },
        onError: () => {
          toast({ variant: "destructive", title: "Failed to delete" });
        }
      }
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
      // @ts-ignore
      { id: selectedGen.id, data: { output: newOutput } },
      {
        onSuccess: () => {
          setSelectedGen({ ...selectedGen, output: newOutput });
          queryClient.invalidateQueries({ queryKey: getListGenerationsQueryKey() });
          toast({ title: "Edit saved" });
        },
        onError: () => {
          toast({ variant: "destructive", title: "Failed to save edit" });
        }
      }
    );
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({ title: "Copied to clipboard" });
  };

  return (
    <div className="space-y-8 pb-12">
      <div>
        <h1 className="text-3xl font-serif font-bold">History</h1>
        <p className="text-muted-foreground mt-1">Review and manage your past generations.</p>
      </div>

      <div className="space-y-12">
        {Object.entries(groups).map(([groupName, items]) => {
          if (items.length === 0) return null;
          return (
            <div key={groupName} className="space-y-4">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                {groupName}
              </h2>
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                {items.map((gen) => (
                  <Card 
                    key={gen.id} 
                    className="cursor-pointer hover:border-primary/50 transition-colors flex flex-col h-full"
                    onClick={() => { setSelectedGen(gen); setDialogOpen(true); }}
                    data-testid={`card-generation-${gen.id}`}
                  >
                    <CardHeader className="pb-2">
                      <div className="flex justify-between items-start">
                        <Badge variant="outline" className="capitalize bg-secondary/50">
                          {gen.mode.replace(/_/g, " ")}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          {format(new Date(gen.createdAt), "MMM d, h:mm a")}
                        </span>
                      </div>
                      <CardTitle className="text-lg leading-tight mt-2 line-clamp-2">
                        {gen.inputs.topic}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="flex-1">
                      <div className="text-sm text-muted-foreground line-clamp-3">
                        {gen.inputs.transcript || gen.inputs.audience || "No additional context"}
                      </div>
                    </CardContent>
                    <CardFooter className="pt-2 border-t border-border/50 text-xs text-muted-foreground flex justify-between">
                      <span>{gen.variations} variations generated</span>
                      
                      <AlertDialog>
                        <AlertDialogTrigger asChild onClick={(e) => e.stopPropagation()}>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10 hover:text-destructive" data-testid={`button-delete-${gen.id}`}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent onClick={(e) => e.stopPropagation()}>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Delete generation?</AlertDialogTitle>
                            <AlertDialogDescription>
                              This action cannot be undone. This will permanently delete this generation from your history.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={() => handleDelete(gen.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                              Delete
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </CardFooter>
                  </Card>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {selectedGen && (
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto flex flex-col">
            <DialogHeader>
              <div className="flex items-center justify-between mt-4">
                <DialogTitle className="text-2xl font-serif pr-8">
                  {selectedGen.inputs.topic}
                </DialogTitle>
                <Badge variant="secondary" className="mr-4 capitalize">
                  {selectedGen.mode.replace(/_/g, " ")}
                </Badge>
              </div>
            </DialogHeader>
            
            <div className="mt-4 space-y-6">
              <div className="bg-secondary/20 p-4 rounded-xl text-sm grid grid-cols-2 md:grid-cols-4 gap-4">
                {Object.entries(selectedGen.inputs).map(([k, v]) => {
                  if (!v) return null;
                  return (
                    <div key={k} className={k === 'transcript' ? 'col-span-full' : ''}>
                      <span className="font-semibold capitalize block mb-1 text-muted-foreground">{k}</span>
                      <span className="break-words line-clamp-3">{v}</span>
                    </div>
                  )
                })}
              </div>

              <div className="grid md:grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                {selectedGen.output.hooks && selectedGen.output.hooks.length > 0 && (
                  <div className="space-y-4">
                    <h3 className="text-lg font-medium flex items-center gap-2">Hooks</h3>
                    {selectedGen.output.hooks.map((text, idx) => (
                      <HistoryVariationCard 
                        key={`hook-${idx}`}
                        text={text}
                        onCopy={() => handleCopy(text)}
                        onSave={(newText) => handleSaveEdit("hooks", idx, newText)}
                      />
                    ))}
                  </div>
                )}
                {selectedGen.output.scripts && selectedGen.output.scripts.length > 0 && (
                  <div className="space-y-4">
                    <h3 className="text-lg font-medium flex items-center gap-2">Scripts</h3>
                    {selectedGen.output.scripts.map((text, idx) => (
                      <HistoryVariationCard 
                        key={`script-${idx}`}
                        text={text}
                        onCopy={() => handleCopy(text)}
                        onSave={(newText) => handleSaveEdit("scripts", idx, newText)}
                      />
                    ))}
                  </div>
                )}
                {selectedGen.output.adCopy && selectedGen.output.adCopy.length > 0 && (
                  <div className="space-y-4">
                    <h3 className="text-lg font-medium flex items-center gap-2">Ad Copy</h3>
                    {selectedGen.output.adCopy.map((text, idx) => (
                      <HistoryVariationCard 
                        key={`adcopy-${idx}`}
                        text={text}
                        onCopy={() => handleCopy(text)}
                        onSave={(newText) => handleSaveEdit("adCopy", idx, newText)}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function HistoryVariationCard({ 
  text, 
  onCopy, 
  onSave 
}: { 
  text: string; 
  onCopy: () => void; 
  onSave: (text: string) => void;
}) {
  const [value, setValue] = useState(text);
  const [isEditing, setIsEditing] = useState(false);

  const handleSave = () => {
    onSave(value);
    setIsEditing(false);
  };

  return (
    <Card>
      <CardContent className="p-4 space-y-4">
        {isEditing ? (
          <Textarea 
            value={value} 
            onChange={(e) => setValue(e.target.value)} 
            className="min-h-[100px] text-sm font-medium"
          />
        ) : (
          <div className="whitespace-pre-wrap text-sm">{text}</div>
        )}
        <div className="flex items-center gap-2 justify-end">
          <Button variant="outline" size="sm" onClick={onCopy}>
            <Copy className="h-4 w-4 mr-2" />
            Copy
          </Button>
          {isEditing ? (
            <Button variant="default" size="sm" onClick={handleSave}>
              <CheckCircle2 className="h-4 w-4 mr-2" />
              Save
            </Button>
          ) : (
            <Button variant="secondary" size="sm" onClick={() => setIsEditing(true)}>
              <Edit2 className="h-4 w-4 mr-2" />
              Edit
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
