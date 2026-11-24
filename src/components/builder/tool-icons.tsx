import { createElement } from "react";
import {
  CalculatorIcon,
  ClockIcon,
  CloudSunIcon,
  GlobeIcon,
  WebhookIcon,
  WrenchIcon,
  type LucideIcon,
} from "lucide-react";

/** Icon per tool id from the catalog. Unknown tools fall back to a wrench. */
const TOOL_ICONS: Record<string, LucideIcon> = {
  calculator: CalculatorIcon,
  web_search: GlobeIcon,
  http_request: WebhookIcon,
  weather: CloudSunIcon,
  current_time: ClockIcon,
};

export function toolIcon(toolId: string): LucideIcon {
  return TOOL_ICONS[toolId] ?? WrenchIcon;
}

/** Renders the icon for a tool id. */
export function ToolIcon({ toolId, className }: { toolId: string; className?: string }) {
  return createElement(toolIcon(toolId), { className });
}
