'use client';

import { useEffect, useState } from 'react';
import { Download, Paperclip } from 'lucide-react';
import { dataRoma, FILE_TYPES, MAX_ALLEGATI, MAX_FILE_BYTES, trimestreCorrente } from '@/lib/valutazioni-social.mjs';

const button = 'inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-50 focus-visible:outline-blue-600 disabled:opacity-50';
const primary = 'inline-flex items-center gap-2 rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:outline-blue-600 disabled:opacity-50';
const input = 'rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus-visible:outline-blue-600';

function url(collaboratore, params = {}, download = false) {
  return '/api/valutazioni-social' + (download ? '/download' : '') + '?' +
    new URLSearchParams({ collaboratore, ...params });
}

async function richiesta(path, options) {
  const response = await fetch(path, options);
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.message || 'Operazione non riuscita. Riprova.');
  return data;
}

function useRaccolte(path) {
  const [raccolte, setRaccolte] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    richiesta(path, { signal: controller.signal }).then(setRaccolte).catch((failure) => {
      if (!controller.signal.aborted) setError(failure.message);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [path]);

  async function aggiorna() {
    setRaccolte(await richiesta(path));
  }

  return { raccolte, error, loading, aggiorna };
}

function trimestreLabel(value) {
  const [year, quarter] = value.split('-T');
  return quarter + '° trimestre ' + year;
}

function scadenzaLabel(value) {
  return value.split('-').reverse().join('/');
}

function FileRaccolta({ raccolta, collaboratore, collaborazione, aggiorna }) {
  const [attivo, setAttivo] = useState(raccolta.puoCaricare);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const params = { raccolta: raccolta._id, collaborazione };
  const disponibili = MAX_ALLEGATI - raccolta.allegati.length;

  async function carica(event) {
    const files = Array.from(event.target.files);
    event.target.value = '';
    if (!files.length || busy) return;
    setProgress('');
    setError('');
    if (files.length > disponibili) {
      setError('Puoi aggiungere ancora ' + disponibili + ' file.');
      return;
    }
    const invalid = files.find((file) => !Object.hasOwn(FILE_TYPES, file.type) || !file.size || file.size > MAX_FILE_BYTES);
    if (invalid) {
      setError(invalid.name + ' deve essere un’immagine supportata o un PDF fino a 4 MB.');
      return;
    }
    setBusy(true);
    let riusciti = 0;
    try {
      for (const file of files) {
        setProgress('Caricamento ' + (riusciti + 1) + ' di ' + files.length + '…');
        const body = new FormData();
        body.set('file', file);
        const id = crypto.randomUUID().replaceAll('-', '').slice(0, 24);
        await richiesta(url(collaboratore, { ...params, file: id }), { method: 'POST', body });
        riusciti++;
      }
    } catch (failure) {
      setError(failure.message);
    } finally {
      try {
        await aggiorna();
      } catch (failure) {
        setError(failure.message);
      }
      setProgress(riusciti ? 'File caricati: ' + riusciti + '.' : '');
      setBusy(false);
    }
  }

  return (
    <article className="rounded-xl border border-blue-100 bg-white p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" aria-expanded={attivo} onClick={() => setAttivo(!attivo)} className="rounded text-left focus-visible:outline-blue-600">
          <span className="block text-sm font-semibold text-gray-900">{trimestreLabel(raccolta.trimestre)}</span>
          <span className="block text-xs text-gray-600">
            {raccolta.chiusaIl || raccolta.scadenza < dataRoma() ? 'Raccolta chiusa' : 'Scadenza ' + scadenzaLabel(raccolta.scadenza)} · {raccolta.allegati.length} di {MAX_ALLEGATI} file
          </span>
        </button>
        {raccolta.allegati.length > 0 && (
          <a className={button} href={url(collaboratore, params, true)}>
            <Download className="h-4 w-4" aria-hidden="true" /> Scarica tutti
          </a>
        )}
      </div>
      {attivo && (
        <div className="mt-3 space-y-3">
          {raccolta.allegati.length > 0 && (
            <ul className="space-y-1.5 border-t border-gray-100 pt-3">
              {raccolta.allegati.map((file) => (
                <li key={file._id}>
                  <a className="flex items-start gap-2 break-all text-sm text-blue-800 underline-offset-2 hover:underline" href={url(collaboratore, { ...params, file: file._id }, true)}>
                    <Paperclip className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{file.nome}
                  </a>
                </li>
              ))}
            </ul>
          )}
          {raccolta.puoCaricare && disponibili > 0 && (
            <div className="space-y-1">
              <label className={primary + ' cursor-pointer focus-within:ring-2 focus-within:ring-blue-500'}>
                <Paperclip className="h-4 w-4" aria-hidden="true" /> Carica file per valutazione
                <input type="file" className="sr-only" multiple accept={Object.keys(FILE_TYPES).join(',') + ',.heic,.heif'} disabled={busy} onChange={carica} />
              </label>
              <p className="text-xs text-gray-600">Immagini e PDF fino a 4 MB per file.</p>
            </div>
          )}
          {progress && <p role="status" className="text-sm text-gray-700">{progress}</p>}
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        </div>
      )}
    </article>
  );
}

export function ValutazioniNelFeed({ collaboratore, collaborazione }) {
  const { raccolte, error, aggiorna } = useRaccolte(url(collaboratore, { collaborazione }));
  const [open, setOpen] = useState(false);
  if (error) return <p role="alert" className="px-3 py-2 text-sm text-red-700">{error}</p>;
  if (!raccolte.length) return null;
  const puoCaricare = raccolte.some((item) => item.puoCaricare && item.allegati.length < MAX_ALLEGATI);
  return (
    <section aria-label="Valutazioni trimestrali" className="shrink-0 border-b border-blue-100 bg-blue-50/50 px-3 py-2 sm:px-4">
      <button type="button" className={button} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Paperclip className="h-4 w-4" aria-hidden="true" />
        {puoCaricare ? 'Carica file per valutazione' : 'Allegati valutazioni trimestrali'}
      </button>
      {open && (
        <div className="mt-2 max-h-[35dvh] space-y-2 overflow-y-auto">
          {raccolte.map((raccolta) => (
            <FileRaccolta key={raccolta._id} {...{ raccolta, collaboratore, collaborazione, aggiorna }} />
          ))}
        </div>
      )}
    </section>
  );
}

export function ValutazioniAmministratore({ collaboratore, clienti }) {
  const path = url(collaboratore);
  const { raccolte, error: loadError, loading, aggiorna } = useRaccolte(path);
  const [selected, setSelected] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const current = raccolte.find(({ _id }) => _id === selected) || raccolte[0];
  const attivi = clienti.filter(({ stato }) => stato === 'attiva');

  async function modifica(path, options) {
    setBusy(true);
    setError('');
    try {
      const result = await richiesta(path, options);
      await aggiorna();
      setConfirmClose(false);
      if (options.method === 'POST') {
        setSelected(result.id);
        setFormOpen(false);
      }
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  function apriRaccolta(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void modifica(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        trimestre: fields.get('anno') + '-T' + fields.get('trimestre'),
        scadenza: fields.get('scadenza'),
        clienti: fields.getAll('clienti'),
      }),
    });
  }

  if (loading) return <p className="text-sm text-gray-600">Caricamento valutazioni…</p>;
  const [anno, trimestre] = trimestreCorrente().split('-T');

  return (
    <section aria-label="Valutazioni trimestrali" className="space-y-3 rounded-xl border border-blue-100 bg-blue-50/50 p-3 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-gray-900">Valutazioni trimestrali</h3>
          {current ? (
            <p className="mt-1 text-sm text-gray-700">
              Valutazioni caricate <strong>{current.caricati} di {current.totale}</strong> · {current.chiusaIl || current.scadenza < dataRoma() ? 'Raccolta chiusa' : 'Scadenza ' + scadenzaLabel(current.scadenza)}
            </p>
          ) : !loadError && <p className="mt-1 text-sm text-gray-600">Nessuna raccolta avviata.</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {raccolte.length > 0 && (
            <select className={input} aria-label="Trimestre valutazioni" value={current._id} onChange={(event) => { setSelected(event.target.value); setConfirmClose(false); }}>
              {raccolte.map((item) => <option key={item._id} value={item._id}>{trimestreLabel(item.trimestre)}</option>)}
            </select>
          )}
          {current?.caricati > 0 && <a className={button} href={url(collaboratore, { raccolta: current._id }, true)}><Download className="h-4 w-4" aria-hidden="true" /> Scarica tutte</a>}
          {attivi.length > 0 && !formOpen && !loadError && <button className={primary} type="button" onClick={() => setFormOpen(true)}>Apri raccolta</button>}
        </div>
      </div>
      {current && !current.chiusaIl && current.scadenza >= dataRoma() && (
        confirmClose ? (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span>Gli allegati resteranno scaricabili.</span>
            <button type="button" className={button} disabled={busy} onClick={() => modifica(url(collaboratore, { raccolta: current._id }), { method: 'PATCH' })}>Conferma chiusura</button>
            <button type="button" className={button} disabled={busy} onClick={() => setConfirmClose(false)}>Annulla</button>
          </div>
        ) : <button type="button" className="text-sm font-medium text-blue-800 underline underline-offset-2" onClick={() => setConfirmClose(true)}>Chiudi raccolta</button>
      )}
      {formOpen && (
        <form className="space-y-3 border-t border-blue-100 pt-3" onSubmit={apriRaccolta}>
          <div className="flex flex-wrap gap-3">
            <label className="grid gap-1 text-sm text-gray-700">Anno <input className={input + ' w-28'} name="anno" type="number" min="2000" max="2099" defaultValue={anno} required /></label>
            <label className="grid gap-1 text-sm text-gray-700">Trimestre
              <select className={input} name="trimestre" defaultValue={trimestre}>
                {[1, 2, 3, 4].map((value) => <option key={value} value={value}>{value}° trimestre</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm text-gray-700">Scadenza <input className={input} name="scadenza" type="date" min={dataRoma()} required /></label>
          </div>
          <fieldset>
            <legend className="mb-1 text-sm font-semibold text-gray-900">Clienti da valutare</legend>
            <div className="grid gap-1 sm:grid-cols-2">
              {attivi.map((cliente) => (
                <label key={cliente.id} className="flex items-center gap-2 text-sm text-gray-700">
                  <input type="checkbox" name="clienti" value={cliente.id} defaultChecked />{cliente.cliente}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primary} disabled={busy}>{busy ? 'Salvataggio…' : 'Attiva raccolta'}</button>
            <button type="button" className={button} disabled={busy} onClick={() => { setFormOpen(false); setError(''); }}>Annulla</button>
          </div>
        </form>
      )}
      {(error || loadError) && <p role="alert" className="text-sm text-red-700">{error || loadError}</p>}
    </section>
  );
}
