import { Readable } from 'node:stream';
import { isObjectIdOrHexString } from 'mongoose';
import archiver from 'archiver';
import { AllegatoSocial, RaccoltaSocial } from '@/models/ValutazioneSocial';
import { connectToDB } from '@/utils/database';
import { accessoValutazioni, errore } from '@/lib/valutazioni-social-auth';
import { nomeArchivio, nomeUnico } from '@/lib/valutazioni-social.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function intestazioni(name, mime) {
  return {
    'Content-Type': mime,
    'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(name.toWellFormed()).replace(/['()*]/g, (char) => '%' + char.charCodeAt(0).toString(16)),
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, no-store',
  };
}

async function* leggiFile(id) {
  const file = await AllegatoSocial.findById(id).select('data');
  if (!file) throw new Error('Allegato mancante: ' + id);
  yield file.data;
}

export async function GET(req) {
  const query = new URL(req.url).searchParams;
  const collaboratore = query.get('collaboratore');
  const collaborazione = query.get('collaborazione');
  const raccoltaId = query.get('raccolta');
  const fileId = query.get('file');
  const accesso = await accessoValutazioni(collaboratore);
  if (accesso.error) return accesso.error;
  if (!collaborazione && !accesso.admin) return errore('Accesso non autorizzato.', 403);
  if (!isObjectIdOrHexString(raccoltaId) || (collaborazione && !isObjectIdOrHexString(collaborazione))) {
    return errore('Raccolta o cliente non validi.', 400);
  }

  try {
    await connectToDB();
    const raccolta = await RaccoltaSocial.findOne({ _id: raccoltaId, collaboratore }).lean();
    if (!raccolta) return errore('Raccolta non trovata.', 404);
    const clienti = collaborazione
      ? raccolta.clienti.filter((item) => String(item.collaborazione) === collaborazione)
      : raccolta.clienti;
    if (!clienti.length) return errore('Cliente non trovato nella raccolta.', 404);

    if (fileId) {
      const allegato = collaborazione && clienti[0].allegati.find((item) => String(item._id) === fileId);
      if (!allegato) return errore('Allegato non trovato.', 404);
      const file = await AllegatoSocial.findById(allegato._id).select('data');
      if (!file) return errore('Allegato non trovato.', 404);
      return new Response(file.data, { headers: intestazioni(allegato.nome, allegato.mime) });
    }

    const root = nomeArchivio(collaborazione ? clienti[0].nome : raccolta.nomeCollaboratore);
    const archive = archiver('zip', { store: true });
    const output = Readable.toWeb(archive);
    archive.on('error', (error) => {
      console.error('Download valutazioni:', error);
      archive.destroy(error);
    });
    req.signal.addEventListener('abort', () => archive.destroy(), { once: true });
    const cartelle = new Set();

    for (const cliente of clienti) {
      const folder = collaborazione ? root : root + '/' + nomeUnico(nomeArchivio(cliente.nome), cartelle);
      archive.append(Buffer.alloc(0), { name: folder + '/', type: 'directory' });
      const nomi = new Set();
      for (const allegato of cliente.allegati) {
        const stream = Readable.from(leggiFile(allegato._id));
        stream.on('error', (error) => archive.destroy(error));
        archive.append(stream, { name: folder + '/' + nomeUnico(allegato.nome, nomi) });
      }
    }
    void archive.finalize().catch((error) => archive.destroy(error));
    return new Response(output, { headers: intestazioni(root + ' - ' + raccolta.trimestre + '.zip', 'application/zip') });
  } catch (error) {
    console.error('Download valutazioni:', error);
    return errore('Download non riuscito. Riprova.', 500);
  }
}
