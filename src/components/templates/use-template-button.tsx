"use client";

import { Loader2Icon, SparklesIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { actionErrorMessage } from "@/components/dashboard/action-errors";
import { Button } from "@/components/ui/button";
import { createAgentFromTemplate } from "@/lib/actions/agents";

export function UseTemplateButton({
  templateId,
  label = "Use template",
  ...props
}: { templateId: string; label?: string } & Omit<React.ComponentProps<typeof Button>, "onClick">) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Button
      {...props}
      disabled={pending || props.disabled}
      onClick={(event) => {
        event.stopPropagation();
        startTransition(async () => {
          // A thrown action error must not escape the transition (React would rethrow it during render).
          try {
            const result = await createAgentFromTemplate(templateId);
            if (!result.ok) {
              toast.error(result.error);
              return;
            }
            toast.success("Agent created from template");
            router.push(`/agents/${result.data.id}`);
          } catch (error) {
            toast.error("Could not create the agent", { description: actionErrorMessage(error) });
          }
        });
      }}
    >
      {pending ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
      {label}
    </Button>
  );
}
