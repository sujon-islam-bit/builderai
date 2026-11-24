"use client";

import { Loader2Icon } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { updateAgentMeta } from "@/lib/actions/agents";
import { actionErrorMessage } from "./action-errors";

interface RenameAgentDialogProps {
  agent: { id: string; name: string; description: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRenamed?: (values: { name: string; description: string }) => void;
}

export function RenameAgentDialog({ agent, open, onOpenChange, onRenamed }: RenameAgentDialogProps) {
  const [pending, startTransition] = useTransition();

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    // Trimmed like the server stores them, so the builder shows exactly what was saved.
    const values = { name: String(form.get("name") ?? "").trim(), description: String(form.get("description") ?? "").trim() };
    startTransition(async () => {
      // Catch thrown action errors here: if one escaped the transition, React would rethrow it
      // during render and the page (in the builder: the unsaved canvas) would be replaced by the error screen.
      try {
        const result = await updateAgentMeta(agent.id, values);
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        toast.success("Agent updated");
        onRenamed?.(values);
        onOpenChange(false);
      } catch (error) {
        toast.error("Could not rename the agent", { description: actionErrorMessage(error) });
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={onSubmit} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>Rename agent</DialogTitle>
            <DialogDescription>Update the name and description shown on your dashboard.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor={`name-${agent.id}`}>Name</Label>
            <Input id={`name-${agent.id}`} name="name" defaultValue={agent.name} required maxLength={80} autoFocus />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`description-${agent.id}`}>Description</Label>
            <Textarea id={`description-${agent.id}`} name="description" defaultValue={agent.description} maxLength={300} rows={3} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2Icon className="animate-spin" />} Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
