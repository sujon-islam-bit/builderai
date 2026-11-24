"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Loader2Icon } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "success", label: "Succeeded" },
  { value: "error", label: "Failed" },
  { value: "stopped", label: "Stopped" },
  { value: "running", label: "Running" },
];


/** One row of filters above the table. The URL holds the filter, so a view can be shared or reloaded. */
export function ExecutionsFilters({ agents }: { agents: { id: string; name: string }[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const agent = params.get("agent") ?? "all";
  const status = params.get("status") ?? "all";
  // Labels are passed to SelectValue so they render on the server too
  // (Radix only learns an item's text once the items mount in the browser).
  const agentLabel = agent === "all" ? "All agents" : (agents.find((a) => a.id === agent)?.name ?? "Unknown agent");
  const statusLabel = STATUS_OPTIONS.find((option) => option.value === status)?.label ?? "All statuses";

  function update(key: "agent" | "status", value: string) {
    const next = new URLSearchParams(params.toString());
    if (value === "all") next.delete(key);
    else next.set(key, value);
    next.delete("page"); // a new filter starts on page 1
    const query = next.toString();
    startTransition(() => {
      router.push(query ? `/executions?${query}` : "/executions", { scroll: false });
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={agent} onValueChange={(value) => update("agent", value)}>
        <SelectTrigger className="h-9 w-44" aria-label="Filter by agent">
          <SelectValue>{agentLabel}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All agents</SelectItem>
          {agents.map((agent) => (
            <SelectItem key={agent.id} value={agent.id}>
              {agent.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={status} onValueChange={(value) => update("status", value)}>
        <SelectTrigger className="h-9 w-44" aria-label="Filter by status">
          <SelectValue>{statusLabel}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {STATUS_OPTIONS.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {pending && <Loader2Icon className="size-4 animate-spin" aria-label="Loading" />}
    </div>
  );
}
