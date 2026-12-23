"use client";

import { useState } from "react";
import { PERMISSIONS, PRESETS } from "@/lib/permissions";
import { btnPrimary, btnSecondary, card, smallInputClass } from "@/components/ui";

const GROUPS = ["Shops", "Deals", "Business"];
const label = (k) => PERMISSIONS.find((p) => p.key === k)?.label || k;

/** A fresh random password the admin can hand over (letters and digits, no look-alikes). */
function makePassword() {
  const chars = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint32Array(16));
  return Array.from(bytes, (n) => chars[n % chars.length]).join("");
}

/** Preset buttons + one tick box per permission, grouped. */
function PermissionPicker({ value, onChange, idPrefix }) {
  const has = new Set(value);
  const toggle = (k) => onChange(has.has(k) ? value.filter((x) => x !== k) : [...value, k]);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold text-stone-600">Quick set:</span>
        {PRESETS.map((p) => (
          <button key={p.id} type="button" onClick={() => onChange(p.keys)} className="rounded-full bg-stone-100 px-3 py-1 font-semibold text-stone-700 hover:bg-stone-200" data-testid={`preset-${p.id}`}>
            {p.label}
          </button>
        ))}
        <button type="button" onClick={() => onChange(PERMISSIONS.map((p) => p.key))} className="rounded-full bg-stone-100 px-3 py-1 font-semibold text-stone-700 hover:bg-stone-200">All</button>
        <button type="button" onClick={() => onChange([])} className="rounded-full bg-stone-100 px-3 py-1 font-semibold text-stone-700 hover:bg-stone-200">None</button>
      </div>
      {GROUPS.map((g) => (
        <fieldset key={g} className="space-y-1.5">
          <legend className="text-xs font-bold tracking-wide text-stone-500 uppercase">{g}</legend>
          {PERMISSIONS.filter((p) => p.group === g).map((p) => (
            <label key={p.key} className="flex cursor-pointer items-start gap-3 rounded-xl border border-stone-200 bg-white p-3 has-[:checked]:border-emerald-300 has-[:checked]:bg-emerald-50/50">
              <input type="checkbox" checked={has.has(p.key)} onChange={() => toggle(p.key)} className="mt-0.5 size-4 shrink-0" data-testid={`perm-${idPrefix}-${p.key}`} />
              <span className="min-w-0">
                <span className="block text-sm font-semibold">
                  {p.label}
                  {p.risky && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900 uppercase">sensitive</span>}
                </span>
                <span className="block text-xs text-muted">{p.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
      ))}
      {value.length > 0 && !has.has("shops_view") && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">“See shops” is not ticked, so this person can’t open the shop list. They can still open the pages they were given from the menu.</p>
      )}
    </div>
  );
}

function Status({ m }) {
  if (!m) return null;
  return <p role={m.ok ? "status" : "alert"} className={`rounded-lg px-3 py-2 text-xs ${m.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>{m.text}</p>;
}

function Member({ m, onChange, onRemoved }) {
  const [open, setOpen] = useState(false);
  const [perms, setPerms] = useState(m.permissions);
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [shownPw, setShownPw] = useState("");
  const changed = perms.length !== m.permissions.length || perms.some((k) => !m.permissions.includes(k));

  async function patch(body, okText) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/team/${m.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      onChange({ ...m, ...json.member });
      setPerms(json.member.permissions);
      setMsg({ ok: true, text: okText });
      return true;
    } catch (e) {
      setMsg({ ok: false, text: e.message });
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!window.confirm(`Remove ${m.name || m.email} for good? They will not be able to sign in again.`)) return;
    setBusy(true);
    const res = await fetch(`/api/admin/team/${m.id}`, { method: "DELETE" }).catch(() => null);
    if (res?.ok) return onRemoved(m.id);
    setMsg({ ok: false, text: "Couldn’t remove" });
    setBusy(false);
  }

  return (
    <li className={`${card} space-y-3 ${m.disabled ? "opacity-80" : ""}`} data-testid="team-member">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-semibold break-words">{m.name || "(no name)"} {m.disabled && <span className="ml-1 rounded-full bg-stone-200 px-2 py-0.5 text-xs font-semibold text-stone-700">Switched off</span>}</p>
          <p className="truncate text-sm text-muted">{m.email}</p>
        </div>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className={`${btnSecondary} !px-3 !py-1.5 !text-xs`} data-testid="edit-member">{open ? "Close" : "Edit"}</button>
      </div>
      <p className="flex flex-wrap gap-1.5">
        {m.permissions.length === 0 ? <span className="text-xs text-muted">No permissions yet: they can sign in but see nothing.</span> : m.permissions.map((k) => <span key={k} className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-800">{label(k)}</span>)}
      </p>
      {open && (
        <div className="space-y-4 border-t border-stone-100 pt-3">
          <PermissionPicker value={perms} onChange={setPerms} idPrefix={m.id} />
          <button type="button" disabled={busy || !changed} onClick={() => patch({ permissions: perms }, "Saved. It applies on their very next click.")} className={`${btnPrimary} !py-2`} data-testid="save-perms">Save permissions</button>
          <div className="space-y-2 rounded-xl bg-stone-50 p-3">
            <p className="text-sm font-semibold">Password</p>
            <div className="flex flex-wrap items-center gap-2">
              <input value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password (at least 12)" maxLength={72} autoComplete="off" className={`${smallInputClass} min-w-[12rem] flex-1`} aria-label="New password" />
              <button type="button" onClick={() => setPw(makePassword())} className={`${btnSecondary} !px-3 !py-1.5 !text-xs`}>Make one</button>
              <button type="button" disabled={busy || pw.length < 12} onClick={async () => { if (await patch({ password: pw }, "New password saved. They were signed out everywhere.")) { setShownPw(pw); setPw(""); } }} className={`${btnSecondary} !px-3 !py-1.5 !text-xs`}>Set password</button>
            </div>
            {shownPw && <p className="text-xs">Tell them the new password now. It can’t be shown again: <b className="font-mono">{shownPw}</b></p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => patch({ disabled: !m.disabled }, m.disabled ? "Switched on again." : "Switched off. They were signed out and can’t sign in.")} className={`${btnSecondary} !px-3 !py-1.5 !text-xs`}>{m.disabled ? "Switch on again" : "Switch off"}</button>
            <button type="button" disabled={busy} onClick={remove} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50">Remove for good</button>
          </div>
        </div>
      )}
      <Status m={msg} />
    </li>
  );
}

/** The super admin's team page: add people with their own login and exactly the permissions you tick. */
export default function TeamManager({ initial, loginUrl }) {
  const [team, setTeam] = useState(initial);
  const [adding, setAdding] = useState(initial.length === 0);
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [perms, setPerms] = useState(PRESETS[1].keys);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [created, setCreated] = useState(null);

  async function add(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/team", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...f, permissions: perms }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t add");
      setTeam((t) => [json.member, ...t]);
      setCreated({ name: f.name, email: f.email, password: f.password });
      setF({ name: "", email: "", password: "" });
      setAdding(false);
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  }
  const welcome = created ? `Hi ${created.name}, you can now sign in to the Review Booster admin.\nLink: ${loginUrl}\nEmail: ${created.email}\nPassword: ${created.password}\nPlease change the password after your first sign-in.` : "";

  return (
    <div className="space-y-4">
      {created && (
        <section className="space-y-2 rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-950 ring-1 ring-emerald-200" data-testid="created-note">
          <p className="font-semibold">✓ {created.name} was added. Send them this. The password can’t be shown again.</p>
          <pre className="rounded-lg bg-white p-3 text-xs break-words whitespace-pre-wrap">{welcome}</pre>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => navigator.clipboard?.writeText(welcome).catch(() => {})} className={`${btnSecondary} !px-3 !py-1.5 !text-xs`}>Copy message</button>
            <a href={`https://wa.me/?text=${encodeURIComponent(welcome)}`} target="_blank" rel="noreferrer" className={`${btnSecondary} !px-3 !py-1.5 !text-xs`}>Send on WhatsApp</a>
            <button type="button" onClick={() => setCreated(null)} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-emerald-900 underline">Done</button>
          </div>
        </section>
      )}

      {!adding ? (
        <button type="button" onClick={() => setAdding(true)} className={btnPrimary} data-testid="add-member">+ Add a team member</button>
      ) : (
        <form onSubmit={add} className={`${card} space-y-4`}>
          <h2 className="font-semibold">Add a team member</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-medium">Name
              <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={`${smallInputClass} mt-1`} maxLength={60} required data-testid="tm-name" />
            </label>
            <label className="block text-sm font-medium">Email (their login)
              <input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className={`${smallInputClass} mt-1`} maxLength={200} required autoCapitalize="none" data-testid="tm-email" />
            </label>
          </div>
          <label className="block text-sm font-medium">Password (at least 12 characters)
            <span className="mt-1 flex gap-2">
              <input value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} className={`${smallInputClass} flex-1`} maxLength={72} autoComplete="off" required data-testid="tm-password" />
              <button type="button" onClick={() => setF({ ...f, password: makePassword() })} className={`${btnSecondary} !px-3 !py-1.5 !text-xs`}>Make one</button>
            </span>
          </label>
          <div>
            <p className="mb-2 text-sm font-semibold">What can they do?</p>
            <PermissionPicker value={perms} onChange={setPerms} idPrefix="new" />
          </div>
          <Status m={msg} />
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className={btnPrimary} data-testid="tm-submit">{busy ? "Adding…" : "Add team member"}</button>
            {team.length > 0 && <button type="button" onClick={() => setAdding(false)} className={btnSecondary}>Cancel</button>}
          </div>
        </form>
      )}

      {team.length === 0 && !adding ? <p className={`${card} text-center text-muted`}>No team members yet.</p> : (
        <ul className="space-y-3">
          {team.map((m) => (
            <Member key={m.id} m={m} onChange={(next) => setTeam((t) => t.map((x) => (x.id === next.id ? next : x)))} onRemoved={(id) => setTeam((t) => t.filter((x) => x.id !== id))} />
          ))}
        </ul>
      )}
    </div>
  );
}
