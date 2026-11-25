import "server-only";

import { AGENT_TEMPLATES, getTemplate, type AgentTemplate } from "./templates";
import type { AgentGraph } from "./schema";
import { getAdminSettings } from "@/lib/admin/settings";

/**
 * Built-in templates + the owner's custom templates (admin panel), with
 * publish state. The course pages read AGENT_TEMPLATES directly; these
 * helpers are the merged view the app now uses.
 */
export interface ListedTemplate extends AgentTemplate {
  custom: boolean;
  published: boolean;
}

export async function listAllTemplates(): Promise<ListedTemplate[]> {
  const settings = await getAdminSettings();
  const unpublished = new Set(settings.unpublishedTemplates);
  const builtins: ListedTemplate[] = AGENT_TEMPLATES.map((t) => ({
    ...t,
    custom: false,
    published: !unpublished.has(t.id),
  }));
  const customs: ListedTemplate[] = settings.customTemplates.map((t) => ({
    id: t.id,
    name: t.name,
    description: t.description,
    icon: "message" as const,
    category: "Custom",
    tags: ["Custom"],
    build: () => JSON.parse(JSON.stringify(t.graph)) as AgentGraph,
    custom: true,
    published: !unpublished.has(t.id),
  }));
  return [...builtins, ...customs];
}

export async function listPublishedTemplates(): Promise<ListedTemplate[]> {
  return (await listAllTemplates()).filter((t) => t.published);
}

/** Find any template (built-in or custom) for createAgentFromTemplate. */
export async function findTemplate(
  id: string,
): Promise<{ template: AgentTemplate; published: boolean } | undefined> {
  const builtin = getTemplate(id);
  const settings = await getAdminSettings();
  const published = !settings.unpublishedTemplates.includes(id);
  if (builtin) return { template: builtin, published };
  const custom = settings.customTemplates.find((t) => t.id === id);
  if (!custom) return undefined;
  return {
    template: {
      id: custom.id,
      name: custom.name,
      description: custom.description,
      icon: "message",
      category: "Custom",
      tags: ["Custom"],
      build: () => JSON.parse(JSON.stringify(custom.graph)) as AgentGraph,
    },
    published,
  };
}
