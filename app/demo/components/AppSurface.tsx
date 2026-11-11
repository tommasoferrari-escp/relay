/**
 * The made-up third-party app, framed on paper so it reads as someone else's product.
 * Everything the app shows and every control it offers goes inside; Relay's own record sits below it on graphite.
 */
export function AppSurface({ name, descriptor, children }: { name: string; descriptor: string; children: React.ReactNode }) {
  return (
    <div className="paper app" role="region" aria-label={`${name}, a made-up app`}>
      <div className="app-head">
        <span className="app-name">{name}</span>
        <span className="small muted">{descriptor}</span>
        <span className="chip">Made-up app</span>
      </div>
      {children}
    </div>
  );
}
