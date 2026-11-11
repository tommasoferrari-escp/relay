import Link from "next/link";
import { listApps } from "@/lib/apps";
import { requireAccount } from "@/lib/session";
import { Icon } from "../components/Icon";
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
        <p className="lede">An app is one product or one AI agent of yours that gets answers through Relay. Each app has its own list of questions it may ask, its own key and its own log of every call.</p>
      </header>

      {first ? (
        <div className="c-kinds" aria-label="The two kinds of app">
          <div>
            <Icon name="person" className="person" />
            <h2>People approve</h2>
            <p className="muted">Your users approve each question in a small window. Use it when the answer comes from a person&apos;s own data, such as their calendar or bank account.</p>
          </div>
          <div>
            <Icon name="database" className="cool" />
            <h2>Your company decides</h2>
            <p className="muted">You set the rules for data you already hold, for example for an AI support agent. It gets a yes, a no or a rough range, and never the record itself.</p>
          </div>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>App</th><th>Kind</th><th>Questions registered</th><th>API key</th><th>Created</th></tr></thead>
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
          <p className="muted">It takes a name and a kind. You get a set-up list on the next page that walks you through the rest.</p>
        </div>
        <div className="c-create">
          <ActionForm action={createAppAction} submit="Create app" result="app" wide>
            <label className="field c-narrow"><span>Name</span><input type="text" name="name" maxLength={60} required /><small>People see this name in the approval window.</small></label>
            <fieldset className="c-fieldset">
              <legend>Who decides what may be answered?</legend>
              <div className="c-options">
                <label className="c-option">
                  <input type="radio" name="mode" value="personal" defaultChecked />
                  <span><b>People approve</b><span className="small muted">Your users approve each question in a small window. For answers from their own calendar, bank account or files.</span><span className="measured small muted">personal mode</span></span>
                </label>
                <label className="c-option">
                  <input type="radio" name="mode" value="company" />
                  <span><b>Your company decides</b><span className="small muted">You set the rules for data you already hold, for example for an AI support agent.</span><span className="measured small muted">company mode</span></span>
                </label>
              </div>
              <p className="small muted">The kind is fixed once the app exists. To change it later, create another app.</p>
            </fieldset>
            <label className="field c-narrow c-origins"><span>Your website&apos;s address (optional)</span><input type="text" name="origins" placeholder="https://app.example.com http://localhost:3000" /><small>Only these addresses may open the approval window. Separate several with spaces. You can add them later under Settings.</small></label>
          </ActionForm>
        </div>
      </section>
    </>
  );
}
