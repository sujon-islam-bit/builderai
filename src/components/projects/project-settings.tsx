"use client";

import { LayersIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { deleteProject, updateProject, type ProjectSummary } from "@/lib/actions/projects";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/**
 * The Project settings tab, mirroring n8n's "Project info": icon + name,
 * description, members (owner row), and a Danger zone whose delete moves
 * every workflow and credential back to Personal first.
 */
export function ProjectSettings({
  project,
  userName,
  userEmail,
}: {
  project: ProjectSummary;
  userName: string;
  userEmail: string;
}) {
  const router = useRouter();
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description);
  const [pending, startTransition] = useTransition();
  const dirty = name.trim() !== project.name || description.trim() !== project.description;

  const save = () => {
    startTransition(async () => {
      const result = await updateProject(project.id, { name, description });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Project saved.");
      router.refresh();
    });
  };

  const remove = () => {
    startTransition(async () => {
      const result = await deleteProject(project.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Project deleted — its workflows and credentials moved to Personal.");
      router.push("/personal");
    });
  };

  return (
    <div className="max-w-2xl">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold">Project info</h2>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={!dirty || pending}
            onClick={() => {
              setName(project.name);
              setDescription(project.description);
            }}
          >
            Cancel
          </Button>
          <Button size="sm" disabled={!dirty || pending} onClick={save}>
            Save
          </Button>
        </div>
      </div>

      <div className="mt-5 grid gap-2">
        <Label htmlFor="project-name">Icon and name</Label>
        <div className="flex items-center gap-2">
          <span className="grid size-9 shrink-0 place-items-center rounded-md border bg-muted">
            <LayersIcon className="size-4 text-muted-foreground" />
          </span>
          <Input id="project-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
        </div>
      </div>

      <div className="mt-5 grid gap-2">
        <Label htmlFor="project-description">Description</Label>
        <Textarea
          id="project-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={500}
          rows={3}
          placeholder="What is this project for?"
        />
      </div>

      <div className="mt-8">
        <h3 className="text-sm font-semibold">Project members</h3>
        <div className="mt-3 flex items-center gap-3 rounded-xl border p-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
            {userName.slice(0, 1).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{userName} (you)</span>
            <span className="block truncate text-xs text-muted-foreground">{userEmail}</span>
          </span>
          <span className="text-xs font-medium text-muted-foreground">Full access</span>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Sharing a project with other people arrives with team plans — for now a project is yours alone.
        </p>
      </div>

      <div className="mt-8 rounded-xl border border-destructive/30 p-4">
        <h3 className="text-sm font-semibold text-destructive">Danger zone</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          When deleting a project, all of its workflows and credentials move to your Personal space first — nothing
          is lost.
        </p>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" size="sm" className="mt-3" disabled={pending}>
              Delete this project
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete “{project.name}”?</AlertDialogTitle>
              <AlertDialogDescription>
                Its workflows and credentials will move to Personal. The project itself cannot be brought back.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={remove}>Delete project</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
