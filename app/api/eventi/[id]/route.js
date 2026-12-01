import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { connectToDB } from "@/utils/database";
import Evento from "@/models/Evento";
import AssegnazioneEvento from "@/models/AssegnazioneEvento";
import DisponibilitaEvento from "@/models/DisponibilitaEvento";
import {
  eventAccess,
  isAdmin,
  isValidId,
  populateEvent,
  serializeEvent,
  validateAdminEventPayload,
  validateResponsibleEventPayload,
} from "@/lib/eventi";

export const dynamic = "force-dynamic";

async function context(params) {
  const { id } = await params;
  if (!isValidId(id)) return { error: NextResponse.json({ message: "Evento non valido" }, { status: 400 }) };
  const session = await getServerSession(authOptions);
  if (!session?.user) return { error: NextResponse.json({ message: "Non autenticato" }, { status: 401 }) };
  await connectToDB();
  const event = await populateEvent(Evento.findById(id));
  if (!event) return { error: NextResponse.json({ message: "Evento non trovato" }, { status: 404 }) };
  const access = eventAccess(event, session);
  if (access === "none") return { error: NextResponse.json({ message: "Non autorizzato" }, { status: 403 }) };
  return { event, session, access };
}

function dettaglioEvento({ event, session, access }) {
  const serialized = serializeEvent(event, access);
  if (access === "admin") {
    return {
      ...serialized,
      noteCollaboratori: Array.from(event.notePersonali || [], ([id, nota]) => ({
        id, autore: nota.autore, testo: nota.testo,
      })).sort((a, b) => a.autore.localeCompare(b.autore, "it")),
    };
  }
  return {
    ...serialized,
    noteShooting: event.noteShooting || "",
    noteInterne: event.noteInterne || "",
    notaPersonale: event.notePersonali?.get(String(session.user.id))?.testo || "",
  };
}

async function salvaNotaPersonale({ event, session, access }, testo) {
  const user = session.user;
  const autoreId = String(user.id);
  if (access === "admin" || !isValidId(autoreId)) {
    return NextResponse.json({ message: "Non autorizzato" }, { status: 403 });
  }
  if (typeof testo !== "string" || testo.length > 5000) {
    return NextResponse.json({ message: "La nota può contenere al massimo 5.000 caratteri." }, { status: 400 });
  }

  const notaPersonale = testo.trim();
  const field = `notePersonali.${autoreId}`;
  const autore = [user.nome, user.cognome].filter(Boolean).join(" ") || user.name || "Collaboratore";
  const update = notaPersonale
    ? { $set: { [field]: { autore, testo: notaPersonale } } }
    : { $unset: { [field]: 1 } };
  const saved = await Evento.updateOne({
    _id: event._id,
    $and: [
      { $or: [{ teamConfermato: { $ne: false } }, { partecipantiIniziali: autoreId }] },
      { $or: [{ responsabile: autoreId }, { collaboratori: autoreId }] },
    ],
  }, update, { runValidators: true });
  if (!saved.matchedCount) {
    return NextResponse.json({ message: "Non sei più assegnato a questo evento." }, { status: 403 });
  }
  return NextResponse.json({ notaPersonale });
}

export async function GET(req, { params }) {
  try {
    const result = await context(params);
    if (result.error) return result.error;
    return NextResponse.json(dettaglioEvento(result));
  } catch (error) {
    console.error("Errore dettaglio evento:", error);
    return NextResponse.json({ message: "Errore nel recupero dell'evento" }, { status: 500 });
  }
}

export async function PATCH(req, { params }) {
  try {
    const result = await context(params);
    if (result.error) return result.error;
    const body = await req.json();
    if (body && Object.hasOwn(body, "notaPersonale")) return await salvaNotaPersonale(result, body.notaPersonale);
    if (result.access === "collaboratore" || (result.access === "responsabile" && result.event.tipo === "shooting")) {
      return NextResponse.json({ message: "Non autorizzato" }, { status: 403 });
    }
    const updates = result.access === "admin"
      ? await validateAdminEventPayload(body, result.event)
      : validateResponsibleEventPayload({
          ...body,
          currentInizioSocial: result.event.inizioSocial,
          currentFineSocial: result.event.fineSocial,
        });
    if (result.access === "admin") {
      const giorni = new Set(updates.giornateEvento.map((day) => day.toISOString().slice(0, 10)));
      const fasce = updates.orariGiornate ?? result.event.orariGiornate;
      const fascePerGiorno = new Set(fasce.map(({ data, fasciaId }) => `${data}:${fasciaId || data}`));
      const attivita = await AssegnazioneEvento.find({ evento: result.event._id }).select("dataLavoro fasciaId").lean();
      if (attivita.some(({ dataLavoro, fasciaId }) => {
        const giorno = dataLavoro.toISOString().slice(0, 10);
        return !giorni.has(giorno) || (fasciaId && !fascePerGiorno.has(`${giorno}:${fasciaId}`));
      })) {
        return NextResponse.json({ message: "Riassegna le attività prima di rimuovere una giornata o una fascia in uso." }, { status: 400 });
      }
      const retained = new Set(updates.collaboratori.map(String));
      const removed = result.event.collaboratori
        .map((item) => String(item._id || item))
        .filter((id) => !retained.has(id));
      if (removed.length) {
        const assigned = await AssegnazioneEvento.exists({ evento: result.event._id, collaboratore: { $in: removed } });
        if (assigned) return NextResponse.json({ message: "Prima di rimuovere un collaboratore elimina o riassegna le sue attività" }, { status: 400 });
      }
    }
    updates.updatedBy = result.session.user.id;
    const updated = await populateEvent(Evento.findByIdAndUpdate(result.event._id, { $set: updates }, { new: true, runValidators: true }));
    return NextResponse.json(dettaglioEvento({ ...result, event: updated }));
  } catch (error) {
    console.error("Errore modifica evento:", error);
    return NextResponse.json({ message: error.message || "Errore nella modifica" }, { status: 400 });
  }
}

export async function DELETE(req, { params }) {
  try {
    const result = await context(params);
    if (result.error) return result.error;
    if (!isAdmin(result.session)) return NextResponse.json({ message: "Solo l'amministratore può eliminare eventi" }, { status: 403 });
    await AssegnazioneEvento.deleteMany({ evento: result.event._id });
    await DisponibilitaEvento.deleteMany({ evento: result.event._id });
    await Evento.deleteOne({ _id: result.event._id });
    return NextResponse.json({ message: "Evento eliminato" });
  } catch (error) {
    console.error("Errore eliminazione evento:", error);
    return NextResponse.json({ message: "Errore nell'eliminazione" }, { status: 500 });
  }
}
