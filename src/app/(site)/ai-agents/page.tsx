import { redirect } from "next/navigation";

/** Old course marketing page — removed. Everything old redirects into the app. */
export default function RemovedMarketingPage() {
  redirect("/");
}
