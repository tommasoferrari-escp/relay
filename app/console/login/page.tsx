import { redirect } from "next/navigation";
import { currentAccount } from "@/lib/session";
import { loginAction, signupAction } from "../actions";
import { ActionForm } from "../Forms";

export default async function LoginPage() {
  if (await currentAccount()) redirect("/console");
  return (
    <div className="console-narrow stack l">
      <header className="stack s">
        <h1>Sign in</h1>
        <p className="muted">The console is where you set up Relay for your business: say which questions your app may ask, connect company data and watch every call.</p>
      </header>
      <div className="panel">
        <ActionForm action={loginAction} submit="Sign in">
          <label className="field"><span>Email</span><input type="email" name="email" autoComplete="username" required /></label>
          <label className="field"><span>Password</span><input type="password" name="password" autoComplete="current-password" required /></label>
        </ActionForm>
      </div>
      <details className="fold">
        <summary>Create an account</summary>
        <ActionForm action={signupAction} submit="Create account" tone="plain">
          <label className="field"><span>Name or company</span><input type="text" name="name" maxLength={80} required /></label>
          <label className="field"><span>Email</span><input type="email" name="email" autoComplete="username" required /></label>
          <label className="field"><span>Password (10 characters or more)</span><input type="password" name="password" autoComplete="new-password" minLength={10} required /></label>
          <label className="field"><span>Sign-up code</span><input type="text" name="code" required /><small>Accounts are by invitation for now. Ask the Relay team for a sign-up code.</small></label>
        </ActionForm>
      </details>
    </div>
  );
}
