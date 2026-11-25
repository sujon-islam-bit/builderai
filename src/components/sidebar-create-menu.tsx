"use client";

import { FileUserIcon, GlobeIcon, LayersIcon, PlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { createAgent } from "@/lib/actions/agents";
import { createStandaloneAgent } from "@/lib/actions/agents-studio";
import { listProjects, type ProjectSummary } from "@/lib/actions/projects";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/**
 * The sidebar "+" create menu, cloned from n8n's (desktop = mobile, same items,
 * same order): New workflow / New agent / New credential / New variable /
 * New folder / New data table / New project (Upgrade, disabled) / New AI chat.
 * Every "›" opens a "Create in" flyout whose rows carry n8n's icons — a
 * document icon for Personal, a stacked-tray icon for a project — and every
 * destination WORKS: creating files the new item into that space. Rows whose
 * feature is not built yet stay visibly "Soon" (never fake); New project is
 * disabled with an Upgrade pill, same as n8n's (extra projects are paid).
 */
function SoonTag() {
  return (
    <span className="ml-auto rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
      Soon
    </span>
  );
}

function CreateInLabel() {
  return <DropdownMenuLabel className="text-xs text-muted-foreground">Create in</DropdownMenuLabel>;
}

export function SidebarCreateMenu({ className }: { className?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [projects, setProjects] = useState<ProjectSummary[]>([]);

  useEffect(() => {
    let live = true;
    listProjects()
      .then((rows) => {
        if (live) setProjects(rows);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const newAgent = (projectId: string | null) => {
    startTransition(async () => {
      const result = await createStandaloneAgent(projectId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      router.push(`/agents/${result.data.id}/studio`);
    });
  };

  const newWorkflow = (projectId: string | null) => {
    startTransition(async () => {
      const result = await createAgent({ name: "Untitled workflow", projectId });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      router.push(`/agents/${result.data.id}`);
    });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "inline-flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-sidebar-accent",
          className,
        )}
        aria-label="Add new item"
      >
        <PlusIcon className="size-[18px]" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuLabel className="text-xs text-muted-foreground">Add new item</DropdownMenuLabel>

        <DropdownMenuSub>
          <DropdownMenuSubTrigger>New workflow</DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-52">
            <CreateInLabel />
            <DropdownMenuItem onClick={() => newWorkflow(null)} disabled={pending}>
              <FileUserIcon className="size-4 text-muted-foreground" /> Personal
            </DropdownMenuItem>
            {projects.map((project) => (
              <DropdownMenuItem
                key={project.id}
                onClick={() => newWorkflow(project.id)}
                disabled={pending}
              >
                <LayersIcon className="size-4 text-muted-foreground" /> {project.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>

        <DropdownMenuSub>
          <DropdownMenuSubTrigger>New agent</DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-52">
            <CreateInLabel />
            <DropdownMenuItem onClick={() => newAgent(null)} disabled={pending}>
              <FileUserIcon className="size-4 text-muted-foreground" /> Personal
            </DropdownMenuItem>
            {projects.map((project) => (
              <DropdownMenuItem key={project.id} onClick={() => newAgent(project.id)} disabled={pending}>
                <LayersIcon className="size-4 text-muted-foreground" /> {project.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>

        <DropdownMenuSub>
          <DropdownMenuSubTrigger>New credential</DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-52">
            <CreateInLabel />
            <DropdownMenuItem onClick={() => router.push("/personal/credentials?create=1")}>
              <FileUserIcon className="size-4 text-muted-foreground" /> Personal
            </DropdownMenuItem>
            {projects.map((project) => (
              <DropdownMenuItem
                key={project.id}
                onClick={() => router.push(`/projects/${project.id}?tab=credentials&create=1`)}
              >
                <LayersIcon className="size-4 text-muted-foreground" /> {project.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>

        <DropdownMenuSub>
          <DropdownMenuSubTrigger>New variable</DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-52">
            <CreateInLabel />
            <DropdownMenuItem disabled>
              <GlobeIcon className="size-4 text-muted-foreground" /> Global <SoonTag />
            </DropdownMenuItem>
            <DropdownMenuItem disabled>
              <FileUserIcon className="size-4 text-muted-foreground" /> Personal <SoonTag />
            </DropdownMenuItem>
            {projects.map((project) => (
              <DropdownMenuItem key={project.id} disabled>
                <LayersIcon className="size-4 text-muted-foreground" /> {project.name} <SoonTag />
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>

        <DropdownMenuItem disabled>
          New folder <SoonTag />
        </DropdownMenuItem>

        <DropdownMenuSub>
          <DropdownMenuSubTrigger>New data table</DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-52">
            <CreateInLabel />
            <DropdownMenuItem disabled>
              <FileUserIcon className="size-4 text-muted-foreground" /> Personal <SoonTag />
            </DropdownMenuItem>
            {projects.map((project) => (
              <DropdownMenuItem key={project.id} disabled>
                <LayersIcon className="size-4 text-muted-foreground" /> {project.name} <SoonTag />
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>

        <DropdownMenuItem disabled>
          New project
          <span className="ml-auto rounded-full bg-brand/15 px-1.5 py-0.5 text-[10px] font-semibold text-brand">
            Upgrade
          </span>
        </DropdownMenuItem>

        <DropdownMenuItem onClick={() => router.push("/build")}>New AI chat</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
