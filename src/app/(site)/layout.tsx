/**
 * The old course marketing layout (header/footer) is gone: every page in
 * this group now redirects into the app, so the layout is a passthrough.
 */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
