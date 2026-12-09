import Link from "next/link";
import { listApps } from "@/lib/apps";
import { requireAccount } from "@/lib/session";
import { createAppAction } from "./actions";
import { ActionForm } from "./Forms";

const day = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "Europe/Berlin" });
const KIND: Record<string, string> = { personal: "People approve", company: "Your company decides" };

export default async function ConsoleHome() {
  const account = await requireAccount();
  const apps = await listApps(account.id);
  const first = apps.length === 0;
  return (
    <>
      <header className="page-head">
        <h1>{first ? "Welcome to Relay" : "Your apps"}</h1>
        <p className="lede">An app is one company with its sources and AI tools, or one product that asks people.</p>
      </header>

      {first ? null : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>App</th><th>Kind</th><th>Questions</th><th>API key</th><th>Created</th></tr></thead>
            <tbody>
              {apps.map((a) => (
                <tr key={a.id}>
                  <td><Link href={`/console/apps/${a.id}`}><strong>{a.name}</strong></Link></td>
                  <td>{KIND[a.mode] ?? a.mode}<br /><span className="measured small muted">{a.mode} mode</span></td>
                  <td className="measured">{Object.values(a.config).reduce((n, sec) => n + Object.keys(sec ?? {}).length, 0)}</td>
                  <td><code>{a.key_prefix}…</code></td>
                  <td className="muted nowrap">{day(a.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <section className="section tight" aria-labelledby="create">
        <div className="section-head">
          <h2 id="create">{first ? "Create your first app" : "Create another app"}</h2>
          <p className="muted">Name it, pick a kind, then follow the set-up list.</p>
        </div>
        <div className="c-create">
          <ActionForm action={createAppAction} submit="Create app" result="app" wide>
            <label className="field c-narrow"><span>Name</span><input type="text" name="name" maxLength={60} required /><small>Your company or product. People see it when they approve.</small></label>
            <fieldset className="c-fieldset">
              <legend>Who decides?</legend>
              <div className="c-options">
                <label className="c-option">
                  <input type="radio" name="mode" value="company" defaultChecked />
                  <span><b>Your company decides</b><span className="small muted">Connect your sources once. Say what each AI agent may ask.</span><span className="measured small muted">company mode</span></span>
                </label>
                <label className="c-option">
                  <input type="radio" name="mode" value="personal" />
                  <span><b>People approve</b><span className="small muted">Users approve each question about their own data.</span><span className="measured small muted">personal mode</span></span>
                </label>
              </div>
              <p className="small muted">The kind cannot be changed later.</p>
            </fieldset>
            <label className="field c-narrow c-origins"><span>Your website&apos;s address (optional)</span><input type="text" name="origins" placeholder="https://app.example.com http://localhost:3000" /><small>Space-separated. Only these may open the approval window.</small></label>
          </ActionForm>
        </div>
      </section>
    </>
  );
}
