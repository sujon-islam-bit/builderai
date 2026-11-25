"use client";

import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  CheckIcon,
  HistoryIcon,
  Loader2Icon,
  MaximizeIcon,
  PanelRightCloseIcon,
  PanelRightOpenIcon,
  PlayIcon,
  SaveIcon,
} from "lucide-react";
import Link from "next/link";
import { LogoMark } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { GraphIssue } from "@/lib/agents/validate";
import { cn } from "@/lib/utils";
import { confirmLeave } from "./unsaved-changes";

interface BuilderTopbarProps {
  agentId: string;
  name: string;
  dirty: boolean;
  saving: boolean;
  issues: GraphIssue[];
  panelOpen: boolean;
  onRename: () => void;
  onRunWorkflow: () => void;
  onSave: () => void;
  onFitView: () => void;
  onShowIssues: () => void;
  onTogglePanel: () => void;
}

export function BuilderTopbar(props: BuilderTopbarProps) {
  const errors = props.issues.filter((i) => i.level === "error").length;
  const warnings = props.issues.length - errors;

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 overflow-x-auto border-b bg-background px-2 sm:px-3">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon-sm" asChild>
            <Link href="/dashboard" aria-label="Back to dashboard" onNavigate={confirmLeave}>
              <ArrowLeftIcon />
            </Link>
          </Button>
        </TooltipTrigger>
        <TooltipContent>Back to dashboard</TooltipContent>
      </Tooltip>
      <LogoMark className="hidden size-6 sm:inline-flex" />
      <button
        type="button"
        onClick={props.onRename}
        className="max-w-[40vw] truncate rounded-md px-1.5 py-1 text-sm font-medium hover:bg-muted"
        title="Rename agent"
      >
        {props.name}
      </button>
      <span
        className={cn(
          "hidden items-center gap-1 text-xs sm:inline-flex",
          props.dirty ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground",
        )}
      >
        {props.saving ? (
          <>
            <Loader2Icon className="size-3 animate-spin" /> Saving…
          </>
        ) : props.dirty ? (
          <>
            <span className="size-1.5 rounded-full bg-current" /> Unsaved changes
          </>
        ) : (
          <>
            <CheckIcon className="size-3" /> Saved
          </>
        )}
      </span>
      <div className="ml-auto flex items-center gap-1">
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
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon-sm" asChild>
              <Link href={`/executions?agent=${props.agentId}`} aria-label="This agent's runs" onNavigate={confirmLeave}>
                <HistoryIcon />
              </Link>
            </Button>
          </TooltipTrigger>
          <TooltipContent>This agent&apos;s runs</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon-sm" onClick={props.onFitView} aria-label="Fit view">
              <MaximizeIcon />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Fit to screen</TooltipContent>
        </Tooltip>
        <ThemeToggle size="icon-sm" />
        <Button size="sm" variant="secondary" onClick={props.onRunWorkflow}>
          <PlayIcon /> Run
        </Button>
        <Button size="sm" onClick={props.onSave} disabled={!props.dirty || props.saving}>
          {props.saving ? <Loader2Icon className="animate-spin" /> : <SaveIcon />} Save
        </Button>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon-sm" onClick={props.onTogglePanel} aria-label="Toggle side panel">
              {props.panelOpen ? <PanelRightCloseIcon /> : <PanelRightOpenIcon />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>{props.panelOpen ? "Hide panel" : "Show panel"}</TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}
