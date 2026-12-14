import { Types, isObjectIdOrHexString } from 'mongoose';
import Collaborazione from '@/models/Collaborazioni';
import { Collaboratore } from '@/models/User';
import { AllegatoSocial, RaccoltaSocial } from '@/models/ValutazioneSocial';
import { connectToDB } from '@/utils/database';
import { accessoValutazioni, errore } from '@/lib/valutazioni-social-auth';
import {
  MAX_ALLEGATI, MAX_FILE_BYTES, FILE_TYPES, contenutoValido, dataRoma, dataValida, nomeArchivio,
} from '@/lib/valutazioni-social.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function gestisci(req, action) {
  const query = new URL(req.url).searchParams;
  const collaboratore = query.get('collaboratore');
  const accesso = await accessoValutazioni(collaboratore);
  if (accesso.error) return accesso.error;

  try {
    await connectToDB();
    return await action(query, collaboratore, accesso);
  } catch (error) {
    if (error.code === 11000) return errore('Esiste già una raccolta per questo trimestre.', 409);
    console.error('Valutazioni social:', error);
    return errore('Operazione non riuscita. Riprova.', 500);
  }
}

export function GET(req) {
  return gestisci(req, async (query, collaboratore, { admin, owner }) => {
    const collaborazione = query.get('collaborazione');
    if (collaborazione && !isObjectIdOrHexString(collaborazione)) return errore('Cliente non valido.', 400);
    if (!collaborazione && !admin) return errore('Accesso non autorizzato.', 403);

    const filter = { collaboratore };
    if (collaborazione) filter['clienti.collaborazione'] = collaborazione;
    const raccolte = await RaccoltaSocial.find(filter).sort({ trimestre: -1 }).lean();
    if (!collaborazione) {
      return Response.json(raccolte.map(({ clienti, ...raccolta }) => ({
        ...raccolta,
        totale: clienti.length,
        caricati: clienti.filter(({ allegati }) => allegati.length > 0).length,
      })));
    }
    return Response.json(raccolte.map(({ clienti, ...raccolta }) => ({
      ...raccolta,
      puoCaricare: owner && !raccolta.chiusaIl && raccolta.scadenza >= dataRoma(),
      allegati: clienti.find((item) => String(item.collaborazione) === collaborazione).allegati,
    })));
  });
}

export function POST(req) {
  return gestisci(req, async (query, collaboratore, { admin, owner }) => {
    if (query.has('raccolta')) {
      if (!owner) return errore('Solo il collaboratore assegnato può caricare file.', 403);
      return caricaFile(req, query, collaboratore);
    }
    if (!admin) return errore('Accesso non autorizzato.', 403);
    const { trimestre, scadenza, clienti } = await req.json();
    if (!/^\d{4}-T[1-4]$/.test(trimestre) || !dataValida(scadenza) || scadenza < dataRoma()) {
      return errore('Scegli un trimestre e una scadenza valida.', 400);
    }
    if (!Array.isArray(clienti) || !clienti.length || !clienti.every(isObjectIdOrHexString)) {
      return errore('Seleziona almeno un cliente.', 400);
    }
    const ids = [...new Set(clienti)];
    const [persona, collaborazioni] = await Promise.all([
      Collaboratore.findById(collaboratore).select('nome cognome').lean(),
      Collaborazione.find({ _id: { $in: ids }, collaboratore, stato: 'attiva' })
        .select('aziendaRagioneSociale').populate('azienda', 'etichetta ragioneSociale').lean(),
    ]);
    if (!persona || collaborazioni.length !== ids.length) {
      return errore('La lista clienti è cambiata. Aggiorna la pagina e riprova.', 409);
    }
    await RaccoltaSocial.init();
    const creata = await RaccoltaSocial.create({
      collaboratore,
      nomeCollaboratore: [persona.nome, persona.cognome].filter(Boolean).join(' '),
      trimestre,
      scadenza,
      clienti: collaborazioni.map((item) => ({
        collaborazione: item._id,
        nome: item.azienda?.etichetta || item.azienda?.ragioneSociale || item.aziendaRagioneSociale,
      })),
    });
    return Response.json({ id: creata.id }, { status: 201 });
  });
}

export function PATCH(req) {
  return gestisci(req, async (query, collaboratore, { admin }) => {
    if (!admin) return errore('Accesso non autorizzato.', 403);
    const raccolta = query.get('raccolta');
    if (!isObjectIdOrHexString(raccolta)) return errore('Raccolta non valida.', 400);
    const result = await RaccoltaSocial.updateOne(
      { _id: raccolta, collaboratore, chiusaIl: null },
      { $set: { chiusaIl: new Date() } },
    );
    return result.matchedCount ? Response.json({ ok: true }) : errore('Raccolta già chiusa o non trovata.', 409);
  });
}

async function caricaFile(req, query, collaboratore) {
  const raccolta = query.get('raccolta');
  const collaborazione = query.get('collaborazione');
  const id = query.get('file');
  if (![raccolta, collaborazione, id].every(isObjectIdOrHexString)) return errore('Upload non valido.', 400);

  const filter = { _id: raccolta, collaboratore, 'clienti.collaborazione': collaborazione };
  const current = await RaccoltaSocial.findOne(filter).select({ clienti: { $elemMatch: { collaborazione: new Types.ObjectId(collaborazione) } }, scadenza: 1, chiusaIl: 1 }).lean();
  if (!current) return errore('Raccolta non trovata.', 404);
  const allegati = current.clienti[0].allegati;
  if (allegati.some((item) => String(item._id) === id)) return Response.json({ ok: true });
  if (current.chiusaIl || current.scadenza < dataRoma()) return errore('La raccolta è chiusa.', 409);
  if (allegati.length >= MAX_ALLEGATI) return errore('Hai raggiunto il limite di 10 allegati.', 409);

  const form = await req.formData();
  const file = form.get('file');
  if (!(file instanceof File) || !Object.hasOwn(FILE_TYPES, file.type)) {
    return errore('Carica un PDF o un’immagine JPG, PNG, WebP o HEIC.', 415);
  }
  if (file.size > MAX_FILE_BYTES) return errore('Il file supera il limite di 4 MB.', 413);
  const data = Buffer.from(await file.arrayBuffer());
  if (!contenutoValido(data, file.type)) return errore('Il contenuto del file non corrisponde al formato.', 415);
  const nome = nomeArchivio(file.name.replace(/\.[^.]+$/, '')) + '.' + FILE_TYPES[file.type];
  await AllegatoSocial.init();
  try {
    return await RaccoltaSocial.db.transaction(async (session) => {
      const result = await RaccoltaSocial.updateOne({
        _id: raccolta,
        collaboratore,
        chiusaIl: null,
        scadenza: { $gte: dataRoma() },
        clienti: { $elemMatch: {
          collaborazione,
          'allegati.9': { $exists: false },
          'allegati._id': { $ne: id },
        } },
      }, {
        $push: { 'clienti.$.allegati': { _id: id, nome, mime: file.type } },
      }, { session });

      if (!result.modifiedCount) {
        const exists = await RaccoltaSocial.exists({
          ...filter,
          clienti: { $elemMatch: { collaborazione, 'allegati._id': id } },
        }).session(session);
        return exists
          ? Response.json({ ok: true })
          : errore('La raccolta è chiusa o hai raggiunto il limite di 10 allegati.', 409);
      }
      await AllegatoSocial.create([{ _id: id, data }], { session });
      return Response.json({ ok: true }, { status: 201 });
    });
  } catch (error) {
    if (error.code === 11000) return errore('Identificativo allegato già utilizzato. Riprova.', 409);
    throw error;
  }
}
