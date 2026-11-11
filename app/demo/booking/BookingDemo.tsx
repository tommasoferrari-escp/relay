"use client";

import { useState } from "react";
import { Boundary } from "../components/Boundary";
import { Icon } from "@/app/components/Icon";
import { AppSurface } from "../components/AppSurface";
import { ActionButton, ConsentStatus, type Failure, Gets, failureOf } from "../components/Consent";
import { post, useRelayGrant } from "../lib/client";
import type { ContractInfo, Run } from "../lib/types";

const APP = "Luma Tutoring";
type Slot = { start: string; end: string };
type SlotRun = Run<{ slots: Slot[] }>;

const dayOf = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
const browserZone = () => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Berlin"; } catch { return "Europe/Berlin"; }
};

export function BookingDemo({ contract }: { contract: ContractInfo }) {
  const consent = useRelayGrant("booking");
  const [minutes, setMinutes] = useState(60);
  const [days, setDays] = useState(7);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Failure | null>(null);
  const [found, setFound] = useState<{ run: SlotRun; minutes: number; days: number; zone: string } | null>(null);
  const [booked, setBooked] = useState<Slot | null>(null);

  async function find() {
    if (busy) return;
    setError(null);
    setBooked(null);
    const grant = consent.grantId ?? (await consent.connect());
    if (!grant) return;
    const zone = browserZone();
    setBusy(true);
    try {
      const r = await post<{ run: SlotRun }>("/api/demo/booking/run", { grant_id: grant, slot_minutes: minutes, window_days: days, timezone: zone });
      setFound({ run: r.run, minutes, days, zone });
    } catch (e) {
      setFound(null);
      setError(failureOf(consent, e));
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setFound(null);
    setBooked(null);
    setError(null);
  }

  const slots = found?.run.result.slots ?? [];
  return (
    <>
      <AppSurface name={APP} descriptor="Online tutoring">
        <div className="app-split">
          <section>
            <h2>Book a lesson</h2>
            <div className="app-fields">
              <label className="field">
                <span>Lesson length</span>
                <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
                  <option value={30}>30 minutes</option>
                  <option value={45}>45 minutes</option>
                  <option value={60}>60 minutes</option>
                </select>
              </label>
              <label className="field">
                <span>How far ahead</span>
                <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
                  <option value={3}>The next 3 days</option>
                  <option value={7}>The next 7 days</option>
                  <option value={14}>The next 14 days</option>
                </select>
              </label>
            </div>
            <div className="stack s">
              <div><ActionButton consent={consent} busy={busy} working="Finding free times" onClick={find}>Find free times</ActionButton></div>
              <p className="small muted">Weekdays, 08:00 to 20:00.</p>
            </div>
            <Gets app={APP} contract={contract} />
            <ConsentStatus app={APP} consent={consent} failure={error} onForget={reset} />
          </section>

          <div className="app-out" aria-live="polite">
            {found ? (
              <section className="stack">
                <h2>{slots.length ? "Times that suit you" : "No free time found"}</h2>
                {slots.length ? (
                  <>
                    <p className="small muted">
                      {found.minutes} minutes, next {found.days} days. Times in {found.zone}.
                    </p>
                    <ul className="ruled">
                      {slots.map((s) => {
                        const on = booked?.start === s.start;
                        return (
                          <li className="slot" key={s.start}>
                            <span className="label">{dayOf(s.start)}</span>
                            <span className="measured">{timeOf(s.start)} to {timeOf(s.end)}</span>
                            <button type="button" className="btn small" aria-pressed={on} onClick={() => setBooked(s)} aria-label={`${on ? "Booked" : "Book"} ${dayOf(s.start)}, ${timeOf(s.start)} to ${timeOf(s.end)}`}>
                              {on ? <><Icon name="check" className="s" />Booked</> : "Book"}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                    {booked ? (
                      <p className="notice ok">
                        <Icon name="check" />
                        <span><b>Booked.</b> {dayOf(booked.start)}, {timeOf(booked.start)} to {timeOf(booked.end)}. Demo only: nothing added to your calendar.</span>
                      </p>
                    ) : null}
                  </>
                ) : (
                  <p className="muted">Try a longer window or a shorter lesson.</p>
                )}
              </section>
            ) : (
              <p className="app-empty">No times yet.</p>
            )}
          </div>
        </div>
      </AppSurface>

      {found ? <Boundary receiver={APP} runs={[{ run: found.run }]} contract={contract} ask={`Up to three free weekday times, ${found.minutes} minutes, next ${found.days} days.`} /> : null}
    </>
  );
}
