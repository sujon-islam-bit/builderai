"use client";

import { Loader2Icon, PlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createAgent } from "@/lib/actions/agents";
import { actionErrorMessage } from "./action-errors";

export function NewAgentDialog({ trigger }: { trigger?: React.ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(async () => {
      // A thrown action error must not escape the transition (React would rethrow it during render).
      try {
        const result = await createAgent({
          name: String(form.get("name") ?? ""),
          description: String(form.get("description") ?? ""),
        });
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        toast.success("Agent created");
        setOpen(false);
        router.push(`/agents/${result.data.id}`);
      } catch (error) {
        toast.error("Could not create the agent", { description: actionErrorMessage(error) });
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button>
            <PlusIcon /> New agent
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={onSubmit} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>Create a new agent</DialogTitle>
            <DialogDescription>Starts with Start → Agent → End. You can change everything on the canvas.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="agent-name">Name</Label>
            <Input id="agent-name" name="name" required maxLength={80} placeholder="Customer Support Agent" autoFocus />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="agent-description">Description (optional)</Label>
            <Textarea id="agent-description" name="description" maxLength={300} rows={3} placeholder="What does this agent do?" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2Icon className="animate-spin" />} Create agent
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
