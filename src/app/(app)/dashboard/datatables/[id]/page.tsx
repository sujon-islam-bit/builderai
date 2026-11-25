import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DataTableDetailScreen } from "@/components/home/data-table-detail-screen";
import { OverviewHeader } from "@/components/home/overview-header";
import { Skeleton } from "@/components/ui/skeleton";
import { getDataTable } from "@/lib/actions/data-tables";

export const metadata: Metadata = { title: "Data table" };

async function TableData({ id }: { id: string }) {
  const table = await getDataTable(id);
  if (!table) notFound();
  return <DataTableDetailScreen table={table} />;
}

export default async function DataTablePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <Suspense fallback={<Skeleton className="m-6 h-40 rounded-xl" />}>
        <OverviewHeader active="datatables" />
      </Suspense>
      <Suspense fallback={<Skeleton className="m-6 h-80 rounded-xl" />}>
        <TableData id={id} />
      </Suspense>
    </>
  );
}
