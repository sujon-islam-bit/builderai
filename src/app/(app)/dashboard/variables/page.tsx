import type { Metadata } from "next";
import { Suspense } from "react";
import { OverviewHeader } from "@/components/home/overview-header";
import { VariablesScreen } from "@/components/home/variables-screen";
import { Skeleton } from "@/components/ui/skeleton";
import { listProjects } from "@/lib/actions/projects";
import { listVariables } from "@/lib/actions/variables";

export const metadata: Metadata = { title: "Variables" };

async function VariablesData({ autoOpen }: { autoOpen: boolean }) {
  const [variables, projects] = await Promise.all([listVariables(), listProjects()]);
  return <VariablesScreen variables={variables} projects={projects} autoOpen={autoOpen} />;
}

export default async function VariablesPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const params = await searchParams;
  return (
    <>
      <Suspense fallback={<Skeleton className="m-6 h-40 rounded-xl" />}>
        <OverviewHeader active="variables" />
      </Suspense>
      <Suspense fallback={<Skeleton className="m-6 h-80 rounded-xl" />}>
        <VariablesData autoOpen={params.new === "1"} />
      </Suspense>
    </>
  );
}
