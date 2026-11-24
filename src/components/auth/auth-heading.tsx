/** Title and helper line at the top of the sign-in, sign-up and welcome cards. */
export function AuthHeading({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="text-center">
      <h1 className="text-2xl font-medium tracking-tight">{title}</h1>
      {children && <p className="mt-2 text-sm text-pretty text-muted-foreground">{children}</p>}
    </div>
  );
}
