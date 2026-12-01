import CollaborazioneWebDesignV2 from '@/models/CollaborazioniWebDesignV2';
import WebDesignInterview from '@/models/WebDesignInterview';
import { connectToDB } from '@/utils/database';
import { Azienda, Collaboratore } from '@/models/User';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { createPublicationChecklist } from '@/lib/webdesign-v2-publication-checklist';
import { createWebDesignWorkflow, normalizeProjectType } from '@/lib/webdesign-v2-workflow.mjs';
import { createSeoCollaborationForWebProject, findSeoAssignee } from '@/lib/seo-collaborations';
import { queueUserNotifications } from '@/lib/user-notifications';
import { isObjectIdOrHexString } from 'mongoose';

const VALID_PROJECT_TYPES = ['vetrina', 'e-commerce', 'one-page', 'landing-page', 'blog'];

export async function POST(req) {
  try {
    await connectToDB();

    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return new Response(JSON.stringify({ message: 'Non autenticato' }), { status: 401 });
    }
    if (!['amministratore', 'segretaria'].includes(session.user.role)) {
      return new Response(JSON.stringify({ message: 'Non autorizzato' }), { status: 403 });
    }

    const { note, dataInizioContratto, progettoVetrinaId, ...body } = await req.json();
    let { tipoProgetto, clienteId, webDesignerId, designCollaboratoreId } = body;
    if (progettoVetrinaId !== undefined) {
      if (!isObjectIdOrHexString(progettoVetrinaId)) {
        return Response.json({ message: 'Progetto vetrina non valido' }, { status: 400 });
      }
      const vetrina = await CollaborazioneWebDesignV2.findOne({
        _id: progettoVetrinaId,
        tipoProgetto: 'vetrina',
        progettoVetrina: { $exists: false },
      }).select('cliente webDesigner designCollaboratore').lean();
      if (!vetrina) {
        return Response.json({ message: 'Progetto vetrina non trovato' }, { status: 404 });
      }
      tipoProgetto = 'e-commerce';
      clienteId = String(vetrina.cliente);
      webDesignerId = String(vetrina.webDesigner);
      designCollaboratoreId = vetrina.designCollaboratore?.toString();
    }

    if (!tipoProgetto || !clienteId || !webDesignerId || !dataInizioContratto) {
      return new Response(JSON.stringify({ message: 'Dati mancanti' }), { status: 400 });
    }
    if (!VALID_PROJECT_TYPES.includes(tipoProgetto)) {
      return new Response(JSON.stringify({ message: 'Tipo progetto non valido' }), { status: 400 });
    }
    if (designCollaboratoreId !== undefined && !isObjectIdOrHexString(designCollaboratoreId)) {
      return new Response(JSON.stringify({ message: 'Collaboratore Design non valido' }), { status: 400 });
    }

    const [azienda, collaboratore] = await Promise.all([
      Azienda.findById(clienteId),
      Collaboratore.findById(webDesignerId),
    ]);

    if (!azienda || !collaboratore) {
      return new Response(JSON.stringify({ message: 'Azienda o collaboratore non trovati' }), {
        status: 404,
      });
    }
    const designCollaboratore = designCollaboratoreId?.toLowerCase() ?? collaboratore.id;
    if (designCollaboratore !== collaboratore.id) {
      const delegato = await Collaboratore.findById(designCollaboratore).select('subRoles subRole').lean();
      if (!delegato) {
        return new Response(JSON.stringify({ message: 'Collaboratore Design non trovato' }), { status: 404 });
      }
      if (!delegato.subRoles?.includes('web designer') && delegato.subRole !== 'web designer') {
        return new Response(JSON.stringify({ message: 'Seleziona un Web Designer' }), { status: 400 });
      }
    }

    // One Page, Landing Page e Blog confluiscono nella timeline Vetrina finché
    // non verranno introdotti workflow dedicati.
    const normalizedProjectType = normalizeProjectType(tipoProgetto);
    const workflow = createWebDesignWorkflow({
      projectType: normalizedProjectType,
      operationalStart: dataInizioContratto,
    });
    if (!workflow.consegna.dataPrevista) {
      return Response.json({ message: 'Data di avvio non valida' }, { status: 400 });
    }
    if (progettoVetrinaId) await CollaborazioneWebDesignV2.init();
    const seo = await findSeoAssignee();
    const nuovaCollaborazione = await CollaborazioneWebDesignV2.create({
      ...workflow,
      tipoProgetto: normalizedProjectType,
      progettoVetrina: progettoVetrinaId,
      cliente: clienteId,
      webDesigner: webDesignerId,
      designCollaboratore,
      aziendaRagioneSociale: azienda.ragioneSociale,
      collaboratoreNome: collaboratore.nome,
      collaboratoreCognome: collaboratore.cognome,
      checklistPubblicazione: createPublicationChecklist(),
      note: note || '',
      dataInizioContratto,
      dataFineContratto: workflow.consegna.dataPrevista,
    });

    const nomeAutore =
      [session.user.nome, session.user.cognome].filter(Boolean).join(' ').trim() ||
      session.user.email ||
      'Utente';
    let intervistaIniziale;
    try {
      intervistaIniziale = await WebDesignInterview.create({
        collaborazione: nuovaCollaborazione._id,
        cliente: clienteId,
        webDesigner: webDesignerId,
        azienda: azienda.etichetta || azienda.ragioneSociale || azienda.nome || '',
        interview: {
          azienda: azienda.etichetta || azienda.ragioneSociale || azienda.nome || '',
          tipoSito: normalizedProjectType === 'e-commerce' ? 'E-commerce' : 'Sito vetrina',
        },
        risultatoTxt: '',
        autoreId: session.user.id || '',
        autoreNome: nomeAutore,
        autoreEmail: session.user.email || '',
        autoreRuolo: session.user.role || session.user.subrole || '',
      });
      const seoCollaboration = await createSeoCollaborationForWebProject({
        project: nuovaCollaborazione,
        sourceType: 'webdesign-v2',
        seo,
      });
      await queueUserNotifications([seo], {
        tipo: 'seo_assegnazione',
        titolo: `Nuovo servizio SEO: ${azienda.ragioneSociale}`,
        messaggio: `Ti è stato assegnato il servizio SEO collegato al nuovo progetto web di ${azienda.ragioneSociale}.`,
        link: '/',
        refId: String(seoCollaboration._id),
      }).catch((notificationError) =>
        console.error('Errore accodamento notifica SEO:', notificationError)
      );
    } catch (seoError) {
      if (intervistaIniziale?._id) {
        await WebDesignInterview.deleteOne({ _id: intervistaIniziale._id });
      }
      await CollaborazioneWebDesignV2.deleteOne({ _id: nuovaCollaborazione._id });
      throw seoError;
    }

    return new Response(
      JSON.stringify({
        ...nuovaCollaborazione.toObject(),
        interviewWorkflow: {
          id: intervistaIniziale._id,
          stato: 'da_compilare',
        },
      }),
      { status: 201 }
    );
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.progettoVetrina) {
      return Response.json(
        { message: 'Esiste già un e-commerce collegato a questa vetrina.' },
        { status: 409 }
      );
    }
    console.error('Errore durante la creazione della collaborazione v2:', error);
    return new Response(JSON.stringify({ message: error.message || 'Errore interno al server' }), {
      status: 500,
    });
  }
}
