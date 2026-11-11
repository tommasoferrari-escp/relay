"use client";
import { useActionState, useState } from "react";
import { Icon, Mark } from "../components/Icon";
import { saveBrandingAction } from "./actions";

/** Branding of the approval window: the company's own logo in place of Relay's, taken from a file or from its website. */
export function Branding({ appId, appName, initial }: { appId: string; appName: string; initial: { logo: string | null; hide_relay: boolean; source: string | null } }) {
  const [state, run, pending] = useActionState(saveBrandingAction, null);
  const saved = state?.ok && state.data ? (state.data as typeof initial) : initial;
  const [picked, setPicked] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [hide, setHide] = useState(initial.hide_relay);
  const logo = picked ?? saved.logo;

  const choose = (file: File | undefined) => {
    setFileError(null);
    if (!file) return;
    if (file.size > 150_000) { setFileError("That file is larger than 150 KB."); return; }
    const reader = new FileReader();
    reader.onload = () => setPicked(String(reader.result));
    reader.onerror = () => setFileError("That file could not be read.");
    reader.readAsDataURL(file);
  };

  return (
    <div className="brand-grid">
      <form action={(fd) => { run(fd); setPicked(null); }} className="form wide">
        <input type="hidden" name="app_id" value={appId} />
        <input type="hidden" name="logo" value={picked ?? ""} />
        <label className="field">
          <span>Upload your logo</span>
          <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,image/x-icon" onChange={(e) => choose(e.target.files?.[0])} />
          <small>PNG, JPEG, WebP, SVG or ICO, up to 150 KB. A square mark works best.</small>
        </label>
        <label className="field">
          <span>Or take it from your website</span>
          <span className="row" style={{ flexWrap: "nowrap" }}>
            <input type="text" name="website" placeholder="yourcompany.com" inputMode="url" autoComplete="url" />
            <button className="btn" name="intent" value="fetch" disabled={pending}>Fetch logo</button>
          </span>
          <small>Relay reads the site once and keeps a copy of its icon.</small>
        </label>
        <label className="choice">
          <input type="checkbox" name="hide_relay" checked={hide} onChange={(e) => setHide(e.target.checked)} />
          <span>Hide &ldquo;Secured by Relay&rdquo; in the window</span>
        </label>
        <div className="row">
          <button className="btn primary" name="intent" value="save" disabled={pending} aria-busy={pending || undefined}>{pending ? <span className="spin" aria-hidden="true" /> : null}Save branding</button>
          {saved.logo ? <button className="btn danger" name="intent" value="remove" disabled={pending}>Remove logo</button> : null}
        </div>
        <div aria-live="polite">
          {fileError && <p className="err">{fileError}</p>}
          {state?.error && <p className="err">{state.error}</p>}
          {state?.ok && <p className="okmsg">Saved.{saved.source && saved.source !== "upload" && saved.logo ? ` Logo taken from ${saved.source}.` : ""}</p>}
        </div>
      </form>

      <div className="brand-preview" aria-label="Preview of the approval window">
        <span className="label">Preview</span>
        <div className="brand-window">
          <div className="brand-head">
            {logo ? <img src={logo} alt="" /> : <Mark />}
            <span>{logo ? appName : "Relay"}</span>
          </div>
          <p className="brand-title">{appName} wants an answer, not your data</p>
          <ul className="marks small">
            <li><Icon name="check" className="s ok" />What the app gets</li>
            <li><Icon name="x" className="s bad" />What it never sees</li>
          </ul>
          <span className="btn primary small block">Continue</span>
          {hide ? null : <span className="brand-foot">Secured by Relay</span>}
        </div>
      </div>
    </div>
  );
}
