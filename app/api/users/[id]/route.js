import { connectToDB } from "@/utils/database";
import { Azienda, Collaboratore, Contatto, Amministratore } from "@/models/User";
import Pagamenti from "@/models/Pagamenti";
import bcrypt from "bcrypt";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { canManageAccount, isPrivilegedAccount, isSuperAdmin, sameAccountEmail } from "@/lib/user-administration";
import { emailInUse } from "@/lib/user-email";

// ✨ FORZA DYNAMIC RENDERING - NO CACHE
export const dynamic = 'force-dynamic';
export const revalidate = 0;


export async function GET(req, { params }) {
  try {
    const { id: userId } = await params;
    const session = await getServerSession(authOptions);
    const viewer = session?.user;
    if (!viewer || viewer.status === "non_attivo") return Response.json({ message: "Non autenticato" }, { status: 401 });
    if (!["amministratore", "segretaria"].includes(viewer.role) && viewer.id !== userId) {
      return Response.json({ message: "Non autorizzato" }, { status: 403 });
    }
    await connectToDB();

    // Cerca l'utente in tutte le collezioni
    const models = [
      { model: Azienda, tipo: "azienda" },
      { model: Collaboratore, tipo: "collaboratore" },
      { model: Contatto, tipo: "contatto" },
      { model: Amministratore, tipo: "amministratore" },
    ];
    let user = null;
    let userModel = null;
    let userTipo = null;

    for (const { model, tipo } of models) {
      user = await model.findById(userId).select("-password");
      if (user) {
        userModel = model;
        userTipo = tipo;
        break;
      }
    }

    if (!user) {
      return new Response(
        JSON.stringify({ message: "Utente non trovato" }),
        { 
          status: 404,
          headers: {
            'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
            'Pragma': 'no-cache',
            'Expires': '0',
          }
        }
      );
    }

    // Se è un'Azienda, recupera lo stato del pagamento dal mese corrente
    if (userModel === Azienda) {
      const now = new Date();
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
      
      const pagamento = await Pagamenti.findOne({
        cliente: userId,
        data_fattura: { $gte: startOfMonth, $lte: endOfMonth }
      }).sort({ createdAt: -1 });

      // Sovrascrivi il campo pagamento con lo stato reale dal DB Pagamenti
      if (pagamento) {
        const userObj = user.toObject();
        userObj.tipo = userTipo;
        userObj.status = userObj.status || "attivo";
        // Converti lo stato del pagamento: "si" = true (pagato), "no"/"ragazzi" = false
        userObj.pagamento = pagamento.stato === "si";
        userObj.statoPagamentoReale = pagamento.stato; // Aggiungi anche lo stato originale
        
        return new Response(JSON.stringify(userObj), { 
          status: 200,
          headers: {
            'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
            'Pragma': 'no-cache',
            'Expires': '0',
          }
        });
      }
    }

    const userObj = user.toObject ? user.toObject() : user;
    userObj.tipo = userTipo;
    if (["collaboratore", "azienda"].includes(userTipo)) {
      userObj.status = userObj.status || "attivo";
    }

    return new Response(JSON.stringify(userObj), { 
      status: 200,
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
        'Pragma': 'no-cache',
        'Expires': '0',
      }
    });
  } catch (error) {
    console.error("Errore durante il recupero dell'utente:", error);
    return new Response(
      JSON.stringify({ message: "Errore interno al server" }),
      { status: 500 }
    );
  }
}

const fieldsByModel = new Map([
  [Azienda, ["etichetta", "partitaIva", "ragioneSociale", "indirizzo", "status", "pagamento"]],
  [Collaboratore, ["partitaIva", "subRoles", "subRole", "status", "noteAmministratore", "telefono", "percentuale_hoon"]],
  [Contatto, ["referente", "numero", "ragioneSociale", "indirizzo", "notes"]],
  [Amministratore, []],
]);

async function updateUser(req, { params }) {
  try {
    const { id } = await params;
    const actor = (await getServerSession(authOptions))?.user;
    if (!actor || actor.status === "non_attivo" || !["amministratore", "segretaria"].includes(actor.role)) {
      return Response.json({ message: "Non autorizzato" }, { status: 403 });
    }
    await connectToDB();
    let user;
    let Model;
    for (const candidate of fieldsByModel.keys()) {
      user = await candidate.findById(id);
      if (user) {
        Model = candidate;
        break;
      }
    }
    if (!user) return Response.json({ message: "Utente non trovato" }, { status: 404 });

    const tipo = Model === Amministratore ? "amministratore" : Model === Collaboratore ? "collaboratore" : "azienda";
    const secretaryCanEdit = actor.role === "segretaria" && !isPrivilegedAccount(user, tipo);
    if (!secretaryCanEdit && !canManageAccount(actor, user, tipo)) {
      return Response.json({ message: "Non puoi modificare questo account" }, { status: 403 });
    }

    const body = await req.json();
    const allowed = ["nome", "cognome", ...fieldsByModel.get(Model)];
    const updates = Object.fromEntries(allowed.filter((key) => Object.hasOwn(body, key)).map((key) => [key, body[key]]));
    if (Object.hasOwn(body, "email") && body.email !== user.email) {
      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Response.json({ message: "Email non valida" }, { status: 400 });
      if (sameAccountEmail(email)) return Response.json({ message: "Email riservata al Super Admin" }, { status: 403 });
      if (await emailInUse(email, user._id)) return Response.json({ message: "Email già in uso" }, { status: 409 });
      updates.email = email;
    }
    if (body.password) {
      if (actor.role !== "amministratore" || typeof body.password !== "string" || body.password.length < 6) {
        return Response.json({ message: "Cambio password non autorizzato o password non valida" }, { status: 400 });
      }
      updates.password = await bcrypt.hash(body.password, 10);
    }

    const filter = { _id: id };
    if (Model === Collaboratore && !isSuperAdmin(actor)) filter.isAdmin = { $ne: true };
    const updated = await Model.findOneAndUpdate(filter, { $set: updates }, { new: true, runValidators: true }).select("-password");
    if (!updated) return Response.json({ message: "I permessi dell’account sono cambiati. Ricarica la pagina." }, { status: 409 });
    return Response.json({ ...updated.toObject(), tipo });
  } catch (error) {
    if (error.code === 11000) return Response.json({ message: "Email già in uso" }, { status: 409 });
    if (error.name === "ValidationError" || error.name === "CastError") return Response.json({ message: "Dati utente non validi" }, { status: 400 });
    console.error("Errore aggiornamento utente:", error);
    return Response.json({ message: "Errore interno al server" }, { status: 500 });
  }
}

export const PUT = updateUser;
export const PATCH = updateUser;
