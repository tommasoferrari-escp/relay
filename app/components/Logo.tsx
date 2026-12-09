import { LOGOS, type LogoName } from "./logos";

/** One product mark, in the current text colour. Pass `label` to show the name beside it. */
export function Logo({ name, label = false, className }: { name: LogoName; label?: boolean; className?: string }) {
  const l = LOGOS[name];
  const svg = <svg className={`logo ${className ?? ""}`} viewBox="0 0 24 24" role="img" aria-label={label ? undefined : l.label} aria-hidden={label ? true : undefined}><path fill="currentColor" fillRule="evenodd" d={l.d} /></svg>;
  return label ? <span className="logo-name">{svg}{l.label}</span> : svg;
}
export const hasLogo = (name: string): name is LogoName => Object.prototype.hasOwnProperty.call(LOGOS, name);
