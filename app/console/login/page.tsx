import { redirect } from "next/navigation";
import { currentAccount } from "@/lib/session";
import { loginAction, signupAction } from "../actions";
import { ActionForm } from "../Forms";

export default async function LoginPage() {
  if (await currentAccount()) redirect("/console");
  return (
    <>
      <p className="eyebrow">Console</p>
      <h1>Sign in</h1>
      <p className="lede">The console is where you create apps, register operations, connect company data and watch every call.</p>
      <div className="grid g2">
        <div className="card">
          <h3>Sign in</h3>
          <ActionForm action={loginAction} submit="Sign in">
            <label className="field"><span>Email</span><input type="email" name="email" autoComplete="username" required /></label>
            <label className="field"><span>Password</span><input type="password" name="password" autoComplete="current-password" required /></label>
          </ActionForm>
        </div>
        <div className="card">
          <h3>Create an account</h3>
          <ActionForm action={signupAction} submit="Create account">
            <label className="field"><span>Name or company</span><input type="text" name="name" maxLength={80} required /></label>
            <label className="field"><span>Email</span><input type="email" name="email" autoComplete="username" required /></label>
            <label className="field"><span>Password (10 characters or more)</span><input type="password" name="password" autoComplete="new-password" minLength={10} required /></label>
            <label className="field"><span>Sign-up code</span><input type="text" name="code" required /></label>
          </ActionForm>
          <p className="sm muted" style={{ marginTop: 8 }}>Accounts are by invitation for now. Ask the Relay team for a sign-up code.</p>
        </div>
      </div>
    </>
  );
}
