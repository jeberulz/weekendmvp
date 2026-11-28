"use client";

import { useAction, useMutation } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "@/convex/_generated/api";
import { ModuleSkeleton, PersonalModule } from "@/components/platform/home/module-states";

const button = "min-h-11 self-start rounded-[9px] border border-home-ink px-4 text-sm font-medium text-home-ink hover:bg-home-sunk focus-visible:outline-2 focus-visible:outline-home-orange-ink";

function PreferenceForm() {
  const read = useAction(api.accountBeehiiv.readPreference);
  const join = useMutation(api.accountBeehiiv.optInAtSignup);
  const decline = useMutation(api.accountBeehiiv.declinePreference);
  const [status, setStatus] = useState<Awaited<ReturnType<typeof read>>>();
  const [checked, setChecked] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let current = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const next = await read({});
        if (!current) return;
        setStatus(next);
        setChecked(["new", "existing", "active", "pending", "processing"].includes(next));
        setError(false);
        if (next === "processing") timer = setTimeout(load, 10000);
      } catch { if (current) setError(true); }
    }
    void load();
    return () => { current = false; clearTimeout(timer); };
  }, [read, refresh]);

  async function save() {
    setBusy(true);
    try {
      if (checked) await join({ source: "settings" });
      else await decline({ unsubscribePublication: leavesPublication });
      setStatus(undefined);
      setRefresh(n => n + 1);
    } catch { setError(true); }
    finally { setBusy(false); }
  }

  if (error) return <div role="alert">We couldn’t verify your email preference. <button className={button} onClick={() => { setError(false); setStatus(undefined); setRefresh(n => n + 1); }}>Check again</button></div>;
  if (!status) return <ModuleSkeleton label="Loading communications preference" className="h-16" />;
  if (status === "processing") return <p role="status">Saving your email preference…</p>;
  if (status === "failed") return <p role="status">Your newsletter request needs support. Contact hello@switchtoux.com.</p>;
  if (status === "suppressed") return <p>Newsletter email is off for this address in Beehiiv.</p>;
  const subscribed = status === "active" || status === "pending";
  const leavesPublication = subscribed || status === "existing";
  return <div className="flex flex-col gap-3">
    <label className="flex items-center gap-3 text-[15px] text-home-ink">
      <input type="checkbox" checked={checked} disabled={busy} onChange={e => setChecked(e.target.checked)} />
      Email me the Weekend MVP newsletter and product updates.
    </label>
    <p className="text-sm text-home-ink-2" role="status">
      {status === "active" ? "Subscribed." : status === "pending" ? "Your existing Beehiiv subscription is awaiting verification." :
        status === "existing" ? "You already subscribe to Design With AI. You can also join Weekend MVP updates." :
        status === "off" ? "Your saved preference is off." : "Choose Subscribe to start receiving updates."}
      {!checked && leavesPublication && " Unsubscribing stops all emails from the Design With AI publication."}
    </p>
    <button className={button} onClick={save} disabled={busy || (checked && subscribed) || (!checked && status === "off")}>
      {busy ? "Saving…" : checked ? subscribed ? status === "pending" ? "Awaiting verification" : "Subscribed" : "Subscribe to Weekend MVP updates" : leavesPublication ? "Unsubscribe from Design With AI" : "Keep updates off"}
    </button>
  </div>;
}

export function Communications() {
  return <PersonalModule skeleton={<ModuleSkeleton label="Loading communications preference" className="h-16" />}><PreferenceForm /></PersonalModule>;
}
