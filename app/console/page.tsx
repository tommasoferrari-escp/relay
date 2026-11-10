import Link from "next/link";
import { listApps } from "@/lib/apps";
import { requireAccount } from "@/lib/session";
import { createAppAction } from "./actions";
import { ActionForm } from "./Forms";

export default async function ConsoleHome() {
  const account = await requireAccount();
  const apps = await listApps(account.id);
  return (
    <>
      <p className="eyebrow">Console</p>
      <h1>Your apps</h1>
      <p className="lede">Each app has its own API key, registered operations and log. Use personal mode when people approve access to their own data, and company mode when you protect data you already hold.</p>
      <div className="grid g3">
        {apps.map((a) => (
          <Link key={a.id} href={`/console/apps/${a.id}`} className="card">
            <p className="lab">{a.mode} mode</p>
            <h3>{a.name}</h3>
            <p className="sm muted">Key {a.key_prefix}… · {Object.values(a.config).reduce((n, sec) => n + Object.keys(sec ?? {}).length, 0)} registered definitions</p>
          </Link>
        ))}
        {apps.length === 0 && <div className="card sand"><p>No apps yet. Create your first one below.</p></div>}
      </div>
      <section className="rule">
        <h2>Create an app</h2>
        <div className="card" style={{ maxWidth: 620 }}>
          <ActionForm action={createAppAction} submit="Create app" result="app">
            <label className="field"><span>Name people will see on the consent screen</span><input type="text" name="name" maxLength={60} required /></label>
            <label className="field"><span>Mode</span><select name="mode" defaultValue="personal"><option value="personal">Personal: people approve access to their own data</option><option value="company">Company: protect data your company already holds</option></select></label>
            <label className="field"><span>Web addresses that may open the consent window (personal mode), separated by spaces</span><input type="text" name="origins" placeholder="https://app.example.com http://localhost:3000" /></label>
          </ActionForm>
        </div>
      </section>
    </>
  );
}
