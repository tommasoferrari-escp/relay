import Link from "next/link";
import { listApps } from "@/lib/apps";
import { requireAccount } from "@/lib/session";
import { Icon } from "../components/Icon";
import { createAppAction } from "./actions";
import { ActionForm } from "./Forms";

const day = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "Europe/Berlin" });

export default async function ConsoleHome() {
  const account = await requireAccount();
  const apps = await listApps(account.id);
  return (
    <>
      <header className="page-head">
        <h1>Your apps</h1>
        <p className="muted">Each app has its own API key, registered operations and log. Use personal mode when people approve access to their own data, and company mode when you protect data you already hold.</p>
      </header>

      {apps.length === 0 ? (
        <p className="notice"><Icon name="info" /><span>No apps yet. Create your first one below.</span></p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>App</th><th>Mode</th><th>API key</th><th>Registered definitions</th><th>Created</th></tr></thead>
            <tbody>
              {apps.map((a) => (
                <tr key={a.id}>
                  <td><Link href={`/console/apps/${a.id}`}><strong>{a.name}</strong></Link></td>
                  <td><span className="chip">{a.mode} mode</span></td>
                  <td><code>{a.key_prefix}…</code></td>
                  <td className="measured">{Object.values(a.config).reduce((n, sec) => n + Object.keys(sec ?? {}).length, 0)}</td>
                  <td className="muted nowrap">{day(a.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <section className="section tight" aria-labelledby="create">
        <div className="section-head"><h2 id="create">Create an app</h2></div>
        <ActionForm action={createAppAction} submit="Create app" result="app">
          <label className="field"><span>Name people will see on the consent screen</span><input type="text" name="name" maxLength={60} required /></label>
          <label className="field"><span>Mode</span><select name="mode" defaultValue="personal"><option value="personal">Personal: people approve access to their own data</option><option value="company">Company: protect data your company already holds</option></select></label>
          <label className="field"><span>Web addresses that may open the consent window (personal mode), separated by spaces</span><input type="text" name="origins" placeholder="https://app.example.com http://localhost:3000" /></label>
        </ActionForm>
      </section>
    </>
  );
}
