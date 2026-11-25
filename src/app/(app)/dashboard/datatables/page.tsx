import type { Metadata } from "next";
import { Suspense } from "react";
import { DataTablesScreen } from "@/components/home/data-tables-screen";
import { OverviewHeader } from "@/components/home/overview-header";
import { Skeleton } from "@/components/ui/skeleton";
import { listDataTables } from "@/lib/actions/data-tables";
import { listProjects } from "@/lib/actions/projects";

export const metadata: Metadata = { title: "Data tables" };

async function DataTablesData({ autoOpen }: { autoOpen: boolean }) {
  const [tables, projects] = await Promise.all([listDataTables(), listProjects()]);
  return <DataTablesScreen tables={tables} projects={projects} autoOpen={autoOpen} />;
}

export default async function DataTablesPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const params = await searchParams;
  return (
    <>
      <Suspense fallback={<Skeleton className="m-6 h-40 rounded-xl" />}>
        <OverviewHeader active="datatables" />
      </Suspense>
      <Suspense fallback={<Skeleton className="m-6 h-80 rounded-xl" />}>
        <DataTablesData autoOpen={params.new === "1"} />
      </Suspense>
    </>
  );
}
