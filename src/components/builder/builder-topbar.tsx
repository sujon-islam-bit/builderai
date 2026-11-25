"use client";

import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  CheckIcon,
  ChevronDownIcon,
  Loader2Icon,
} from "lucide-react";
import Link from "next/link";
import { useRef } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { GraphIssue } from "@/lib/agents/validate";
import { cn } from "@/lib/utils";
import { confirmLeave } from "./unsaved-changes";

interface BuilderTopbarProps {
  agentId: string;
  name: string;
  /** The owning space for the breadcrumb: "Personal" or the project name. */
  spaceName?: string;
  spaceHref?: string;
  favorite: boolean;
  published: boolean;
  dirty: boolean;
  saving: boolean;
  issues: GraphIssue[];
  onRename: () => void;
  onSave: () => void;
  onShowIssues: () => void;
  onExport: () => void;
  onImport: (file: File) => void;
  onImportUrl: () => void;
  onDuplicate: () => void;
  onToggleFavorite: () => void;
  onPublish: () => void;
  onUnpublish: () => void;
  onArchive: () => void;
  onOpenSettings: () => void;
}

/** The editor header, structured like n8n's: breadcrumb + name + ⋯ menu on the
    left, Editor/Executions/Evaluations tabs in the centre, Publish on the right. */
export function BuilderTopbar(props: BuilderTopbarProps) {
  const errors = props.issues.filter((i) => i.level === "error").length;
  const warnings = props.issues.length - errors;
  const fileRef = useRef<HTMLInputElement>(null);

  function share() {
    const url = `${window.location.origin}/agents/${props.agentId}`;
    void navigator.clipboard.writeText(url).then(
      () => toast.success("Link copied", { description: "Anyone with your login can open this workflow." }),
      () => toast.error("Could not copy the link"),
    );
  }

  return (
    <header className="flex h-[52px] shrink-0 items-center gap-1.5 border-b bg-background px-2 sm:px-3">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon-sm" asChild>
            <Link href={props.spaceHref ?? "/personal"} aria-label="Back to workflows" onNavigate={confirmLeave}>
              <ArrowLeftIcon />
            </Link>
          </Button>
        </TooltipTrigger>
        <TooltipContent>Back to workflows</TooltipContent>
      </Tooltip>
      <nav className="flex min-w-0 items-center gap-1 text-sm">
        <Link href={props.spaceHref ?? "/personal"} onNavigate={confirmLeave} className="hidden shrink-0 text-muted-foreground hover:text-foreground sm:block">
          {props.spaceName ?? "Personal"}
        </Link>
        <span className="hidden text-muted-foreground sm:block">/</span>
        <button
          type="button"
          onClick={props.onRename}
          className="max-w-[38vw] truncate rounded-md px-1.5 py-1 font-medium hover:bg-muted"
          title="Rename workflow"
        >
          {props.name}
        </button>
      </nav>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Workflow actions">
            <span className="text-base leading-none">•••</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-60">
          <DropdownMenuItem onClick={props.onRename}>Rename</DropdownMenuItem>
          <DropdownMenuItem onClick={props.onRename}>Edit description</DropdownMenuItem>
          <DropdownMenuItem onClick={props.onToggleFavorite}>{props.favorite ? "Unfavorite" : "Favorite"}</DropdownMenuItem>
          <DropdownMenuItem disabled>Move — soon</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={props.onDuplicate}>Duplicate</DropdownMenuItem>
          <DropdownMenuItem onClick={share}>Share...</DropdownMenuItem>
          <DropdownMenuItem onClick={props.onExport}>Export JSON</DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>Import</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem onClick={props.onImportUrl}>From URL</DropdownMenuItem>
              <DropdownMenuItem onClick={() => fileRef.current?.click()}>From file</DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuItem disabled>Push to git — soon</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href={`/agents/${props.agentId}/history`}>Version history</Link>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={props.onOpenSettings}>Settings</DropdownMenuItem>
          <DropdownMenuItem disabled>Production checklist — soon</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={props.onArchive}>Archive</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <input
        ref={fileRef}
        type="file"
        accept="application/json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) props.onImport(file);
          e.target.value = "";
        }}
      />

      <div className="mx-auto hidden items-center rounded-full bg-muted p-0.5 md:flex" role="tablist" aria-label="Workflow views">
        <span className="rounded-full bg-background px-3.5 py-1 text-[13px] font-medium shadow-sm">Editor</span>
        <Link
          href={`/executions?agent=${props.agentId}`}
          onNavigate={confirmLeave}
          className="rounded-full px-3.5 py-1 text-[13px] text-muted-foreground hover:text-foreground"
        >
          Executions
        </Link>
        <Link
          href={`/agents/${props.agentId}/evaluations`}
          onNavigate={confirmLeave}
          className="rounded-full px-3.5 py-1 text-[13px] text-muted-foreground hover:text-foreground"
        >
          Evaluations
        </Link>
      </div>

      <div className="ml-auto flex items-center gap-1.5 md:ml-0">
        <span
          className={cn(
            "hidden items-center gap-1 text-xs lg:inline-flex",
            props.dirty ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground",
          )}
        >
          {props.saving ? (
            <>
              <Loader2Icon className="size-3 animate-spin" /> Saving…
            </>
          ) : props.dirty ? (
            <>
              <span className="size-1.5 rounded-full bg-current" /> Unsaved
            </>
          ) : (
            <>
              <CheckIcon className="size-3" /> Saved
            </>
          )}
        </span>
        {props.issues.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={props.onShowIssues}
            className={errors ? "text-destructive" : "text-amber-600 dark:text-amber-400"}
          >
            <AlertTriangleIcon />
            {errors > 0 && `${errors} error${errors > 1 ? "s" : ""}`}
            {errors > 0 && warnings > 0 && " · "}
            {warnings > 0 && `${warnings} warning${warnings > 1 ? "s" : ""}`}
          </Button>
        )}
        <div className="flex items-center">
          <Button
            size="sm"
            variant={props.published && !props.dirty ? "secondary" : "default"}
            className="rounded-full pr-3 pl-4"
            onClick={props.published && !props.dirty ? undefined : props.onPublish}
            disabled={props.saving}
          >
            {props.published && !props.dirty ? (
              <>
                <CheckIcon /> Published
              </>
            ) : (
              "Publish"
            )}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant={props.published && !props.dirty ? "secondary" : "default"} className="-ml-2 rounded-full px-1.5" aria-label="Publish options">
                <ChevronDownIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onClick={props.onPublish}>Publish</DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={`/agents/${props.agentId}/history?tab=timeline`}>View timeline</Link>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={props.onUnpublish} disabled={!props.published}>
                Unpublish
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
