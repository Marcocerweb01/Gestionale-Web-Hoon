"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CalendarDays, CalendarRange, MapPin, MessageSquareText, Pencil, Target, Trash2, UserRound } from "lucide-react";
import EventForm, { requestEventAvailability } from "./EventForm";
import EventAssignments from "./EventAssignments";

export default function EventoDetailClient({ eventId }) {
  const router = useRouter();
  const [event, setEvent] = useState(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [requesting, setRequesting] = useState(false);
  const [requestFeedback, setRequestFeedback] = useState(null);
  const requestAvailability = async () => {
    setRequesting(true);
    setRequestFeedback(null);
    try {
      const feedback = await requestEventAvailability(eventId);
      setRequestFeedback(feedback);
    } finally {
      setRequesting(false);
    }
  };
  const load = useCallback(async () => {
    const response = await fetch(`/api/eventi/${eventId}`, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message);
    setEvent(data);
  }, [eventId]);
  useEffect(() => { load().catch((err) => setError(err.message)); }, [load]);
  const remove = async () => {
    if (!window.confirm(`Eliminare definitivamente ${event?.tipo === "shooting" ? "lo shooting" : "l'evento"} e tutte le sue attività?`)) return;
    const response = await fetch(`/api/eventi/${eventId}`, { method: "DELETE" });
    if (response.ok) router.push("/Eventi"); else setError((await response.json()).message);
  };
  if (error) return <div className="rounded-xl bg-red-50 p-5 text-red-700">{error}</div>;
  if (!event) return <p className="py-12 text-center text-gray-500">Caricamento evento…</p>;

  return (
    <div className="space-y-6">
      <Link href="/Eventi" className="text-sm font-semibold text-blue-600 hover:text-blue-800">← Eventi & Shooting</Link>
      <header className="rounded-2xl bg-gradient-to-r from-slate-900 to-blue-900 p-6 text-white shadow-lg md:p-8">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start"><div><span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wide">{event.access === "admin" ? "Amministrazione" : event.access === "responsabile" ? `Responsabile ${event.tipo || "evento"}` : "La tua assegnazione"}</span><h1 className="mt-3 text-3xl font-bold">{event.nome}</h1><div className="mt-4 flex flex-wrap gap-4 text-sm text-blue-100"><span className="flex items-center gap-2"><CalendarDays className="h-4 w-4" /><strong className="text-white">DATE {event.tipo === "shooting" ? "SHOOTING" : "EVENTO"}:</strong> {formatEventDays(event.giornateEvento)}</span><span className="flex items-center gap-2"><MapPin className="h-4 w-4" /> {event.luogo}</span><span className="flex items-center gap-2"><UserRound className="h-4 w-4" /> {event.responsabile?.nome} {event.responsabile?.cognome}</span></div></div>{(event.access === "admin" || (event.access === "responsabile" && event.tipo !== "shooting")) && <div className="flex gap-2"><button onClick={() => setEditing(!editing)} className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 font-semibold text-slate-900"><Pencil className="h-4 w-4" /> Modifica</button>{event.access === "admin" && <button onClick={remove} className="rounded-lg bg-red-600 p-2.5 text-white" title={`Elimina ${event.tipo || "evento"}`}><Trash2 className="h-4 w-4" /></button>}</div>}</div>
      </header>

      {!!event.orariGiornate?.length && (
        <section className="rounded-2xl border border-gray-200 bg-white p-5">
          <h2 className="font-bold text-gray-900">Orari per giornata</h2>
          <ul className="mt-2 space-y-1 text-sm text-gray-700">
            {event.orariGiornate.map(({ data, fasciaId, inizio, fine }) => (
              <li key={fasciaId}>
                {formatDate(data)}{inizio && ` · Inizio ${inizio}`}{fine && ` · Fine ${fine}`}
              </li>
            ))}
          </ul>
        </section>
      )}

      {event.access === "admin" && !editing && (
        <div className="flex flex-wrap items-center gap-3">
          {event.teamConfermato !== true && (
            <button type="button" disabled={requesting} onClick={requestAvailability} className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700">
              {requesting ? "Invio in corso…" : "Richiedi disponibilità"}
            </button>
          )}
          <Link href={`/Disponibilita-Eventi-Shooting?evento=${eventId}`} className="rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-800 hover:bg-slate-50">
            Vedi risposte
          </Link>
          <p role="status" className={requestFeedback?.error ? "text-sm text-red-700" : "text-sm text-gray-700"}>
            {requestFeedback?.message || (event.teamConfermato === true ? "Team confermato. Disponibilità chiuse." : "")}
          </p>
        </div>
      )}

      {editing && <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm md:p-7"><EventForm event={event} access={event.access} onCancel={() => setEditing(false)} onSaved={(updated, feedback) => { setEvent(updated); setRequestFeedback(feedback); setEditing(false); }} /></div>}

      {event.access !== "collaboratore" && !editing && event.tipo !== "shooting" && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4 md:px-6">
            <div className="flex items-center gap-3">
              <span className="rounded-xl bg-blue-50 p-2.5 text-blue-700"><Target className="h-5 w-5" /></span>
              <div><h2 className="text-lg font-bold text-slate-900">Avanzamento e social</h2><p className="text-sm text-slate-500">Risultati operativi rispetto agli obiettivi dell’evento.</p></div>
            </div>
          </div>
          <div className="grid lg:grid-cols-[1.4fr_0.6fr]">
            <div className="grid gap-4 p-5 sm:grid-cols-2 md:p-6 lg:border-r lg:border-slate-100">
              <Progress label="Post" done={event.postFatti} total={event.postTotali} color="blue" />
              <Progress label="Appuntamenti" done={event.appuntamentiFatti} total={event.appuntamentiTotali} color="violet" />
            </div>
            <div className="grid grid-cols-2 gap-3 bg-slate-50/70 p-5 lg:grid-cols-1 lg:content-center md:p-6">
              <SocialDate label="GESTIONE SOCIAL · INIZIO" value={event.inizioSocial} />
              <SocialDate label="GESTIONE SOCIAL · FINE" value={event.fineSocial} />
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">SOCIAL GESTITI</p><div className="mt-2 flex flex-wrap gap-1.5">{event.socialGestiti?.length ? event.socialGestiti.map((social) => <span key={social} className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold capitalize text-blue-700">{social}</span>) : <span className="text-sm text-slate-500">Nessuno selezionato</span>}</div></div>
            </div>
          </div>
        </section>
      )}
      {event.tipo === "shooting" && event.noteShooting && <section className="flex gap-4 rounded-2xl border border-blue-200 bg-blue-50/70 p-5 shadow-sm"><span className="h-fit rounded-xl bg-white p-2.5 text-blue-700 shadow-sm"><MessageSquareText className="h-5 w-5" /></span><div className="min-w-0"><h2 className="font-bold text-slate-900">Note Shooting</h2><p className="mt-1 whitespace-pre-wrap leading-relaxed text-slate-700">{event.noteShooting}</p></div></section>}
      {event.noteInterne && <section className="flex gap-4 rounded-2xl border border-amber-200 bg-amber-50/70 p-5 shadow-sm"><span className="h-fit rounded-xl bg-white p-2.5 text-amber-700 shadow-sm"><MessageSquareText className="h-5 w-5" /></span><div className="min-w-0"><h2 className="font-bold text-slate-900">Note operative interne</h2><p className="mt-1 whitespace-pre-wrap leading-relaxed text-slate-700">{event.noteInterne}</p></div></section>}
      {event.access === "admin" ? (
        <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="font-bold text-slate-900">Note dei collaboratori</h2>
          {event.noteCollaboratori?.length ? (
            <ul className="mt-3 divide-y divide-slate-200">
              {event.noteCollaboratori.map((nota) => (
                <li key={nota.id} className="py-3">
                  <h3 className="text-sm font-semibold text-slate-900">{nota.autore}</h3>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-700">{nota.testo}</p>
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-slate-600">Nessun collaboratore ha ancora scritto una nota.</p>}
        </section>
      ) : (
        <NotaPersonale key={event._id} eventId={event._id} initialNote={event.notaPersonale} />
      )}
      <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm md:p-7"><EventAssignments event={event} /></div>

      {event.access === "admin" && <div className="grid gap-6 lg:grid-cols-2"><section className="rounded-2xl border border-gray-200 bg-white p-5"><h2 className="text-xl font-bold text-gray-900">Amministrazione</h2><p className="mt-4 text-3xl font-bold text-gray-900">€ {event.pagamentoTotale}</p><div className="mt-4 space-y-2">{event.tranche.map((item) => <div key={item._id} className="flex items-center justify-between rounded-lg bg-gray-50 p-3 text-sm"><span><strong>{item.descrizione}</strong><br /><span className="text-gray-500">{formatDate(item.scadenza)}</span></span><span className="text-right"><strong>€ {item.importo}</strong><br /><span className="text-gray-500">{item.stato.replace("_", " ")}</span></span></div>)}</div></section><section className="rounded-2xl border border-gray-200 bg-white p-5"><h2 className="text-xl font-bold text-gray-900">Chiusura {event.tipo || "evento"}</h2><div className="mt-5 space-y-3"><Status label="Materiale su Hard Disk" checked={event.hardDisk} /><Status label="Report finale" checked={event.report} /></div></section></div>}
    </div>
  );
}

function NotaPersonale({ eventId, initialNote }) {
  const [savedNote, setSavedNote] = useState(initialNote || "");
  const [draft, setDraft] = useState(initialNote || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/eventi/${eventId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notaPersonale: draft }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Salvataggio non riuscito.");
      setSavedNote(data.notaPersonale);
      setDraft(data.notaPersonale);
      setMessage(data.notaPersonale ? "Nota salvata." : "Nota rimossa.");
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-3 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <label className="block font-bold text-slate-900" htmlFor={`nota-personale-${eventId}`}>La tua nota</label>
      <p className="text-sm text-slate-600">Gli amministratori possono leggere questa nota.</p>
      <textarea
        id={`nota-personale-${eventId}`}
        className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus-visible:outline-blue-600"
        rows={4}
        maxLength={5000}
        value={draft}
        disabled={saving}
        onChange={(event) => {
          setDraft(event.target.value);
          setMessage("");
        }}
      />
      <button type="submit" disabled={saving || draft.trim() === savedNote} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:outline-blue-600 disabled:opacity-50">
        {saving ? "Salvataggio…" : "Salva nota"}
      </button>
      {message && <p role="status" className="text-sm text-green-700">{message}</p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </form>
  );
}

function Progress({ label, done = 0, total = 0, color = "blue" }) { const percentage = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0; const palette = color === "violet" ? { box: "border-violet-100 bg-violet-50/60", text: "text-violet-700", bar: "bg-violet-600" } : { box: "border-blue-100 bg-blue-50/60", text: "text-blue-700", bar: "bg-blue-600" }; return <div className={`rounded-2xl border p-4 ${palette.box}`}><div className="flex items-start justify-between gap-3"><div><p className="text-sm font-semibold text-slate-600">{label}</p><p className="mt-1 text-3xl font-black tracking-tight text-slate-900">{done}<span className="mx-1.5 text-lg font-medium text-slate-400">/</span><span className="text-xl text-slate-600">{total}</span></p><p className="text-xs text-slate-500">fatti su previsti</p></div><span className={`rounded-full bg-white px-2.5 py-1 text-sm font-extrabold shadow-sm ${palette.text}`}>{percentage}%</span></div><div className="mt-4 h-2 overflow-hidden rounded-full bg-white shadow-inner"><div className={`h-full rounded-full transition-all ${palette.bar}`} style={{ width: `${percentage}%` }} /></div>{done > total && <p className="mt-2 text-xs font-semibold text-amber-700">+{done - total} oltre l’obiettivo</p>}</div>; }
function SocialDate({ label, value }) { return <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"><span className="rounded-lg bg-slate-100 p-2 text-slate-600"><CalendarRange className="h-4 w-4" /></span><div><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p><p className="font-bold text-slate-900">{formatDate(value)}</p></div></div>; }
function Status({ label, checked }) { return <div className={`rounded-lg p-4 font-semibold ${checked ? "bg-green-50 text-green-700" : "bg-gray-50 text-gray-500"}`}>{checked ? "✓" : "○"} {label}</div>; }
function formatDate(value) { return value ? new Date(value).toLocaleDateString("it-IT", { timeZone: "UTC" }) : "—"; }
function formatEventDays(days = []) { if (!days.length) return "—"; const labels = days.map(formatDate); return labels.length <= 4 ? labels.join(" · ") : `${labels.slice(0, 3).join(" · ")} · +${labels.length - 3} giornate`; }
