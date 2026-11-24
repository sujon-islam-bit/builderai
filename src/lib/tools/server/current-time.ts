import "server-only";

import { z } from "zod";
import { configValue, defineClientTool, ToolInputError, type ToolImplementation } from "./types";

export const currentTimeTool: ToolImplementation = {
  id: "current_time",
  resolve(node) {
    const defaultTimezone = configValue(node.config, "defaultTimezone", "UTC");
    return defineClientTool({
      name: node.name,
      description: node.description,
      inputSchema: z.object({
        timezone: z.string().max(64).optional().describe("IANA timezone, e.g. 'Europe/London'. Defaults to the agent's timezone."),
      }),
      async run({ timezone }) {
        const tz = timezone || defaultTimezone;
        const now = new Date();
        try {
          const formatted = new Intl.DateTimeFormat("en-US", {
            timeZone: tz,
            dateStyle: "full",
            timeStyle: "long",
          }).format(now);
          return { timezone: tz, iso: now.toISOString(), formatted };
        } catch {
          throw new ToolInputError(`Unknown timezone "${tz}". Use an IANA name like "America/New_York".`);
        }
      },
    });
  },
};
