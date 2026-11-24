import {
  BotIcon,
  CalculatorIcon,
  CloudSunIcon,
  GitPullRequestIcon,
  MessageCircleIcon,
  SearchIcon,
  WebhookIcon,
  type LucideIcon,
} from "lucide-react";
import type { AgentTemplate } from "@/lib/agents/templates";
import { AGENT_TEMPLATES } from "@/lib/agents/templates";
import { cn } from "@/lib/utils";

const ICONS: Record<AgentTemplate["icon"], LucideIcon> = {
  search: SearchIcon,
  message: MessageCircleIcon,
  git: GitPullRequestIcon,
  cloud: CloudSunIcon,
  calculator: CalculatorIcon,
  webhook: WebhookIcon,
};

const COLORS: Record<AgentTemplate["icon"], string> = {
  search: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
  message: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
  git: "bg-orange-500/10 text-orange-600 dark:text-orange-400",
  cloud: "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400",
  calculator: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  webhook: "bg-pink-500/10 text-pink-600 dark:text-pink-400",
};

/** Icon tile for a template id (falls back to a bot for agents built from scratch). */
export function AgentIcon({ templateId, className }: { templateId?: string | null; className?: string }) {
  const template = AGENT_TEMPLATES.find((t) => t.id === templateId);
  const Icon = template ? ICONS[template.icon] : BotIcon;
  const color = template ? COLORS[template.icon] : "bg-brand/10 text-brand";
  return (
    <span className={cn("inline-flex size-10 shrink-0 items-center justify-center rounded-xl", color, className)}>
      <Icon className="size-5" />
    </span>
  );
}
