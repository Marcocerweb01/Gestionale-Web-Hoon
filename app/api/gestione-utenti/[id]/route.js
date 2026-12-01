import { isObjectIdOrHexString } from "mongoose";
import bcrypt from "bcrypt";
import { connectToDB } from "@/utils/database";
import { Collaboratore, Amministratore, Azienda } from "@/models/User";
import { requireAdminSession } from "@/lib/adminAuth";
import { canManageAccount, isSuperAdmin, sameAccountEmail, staffRoles } from "@/lib/user-administration";
import { emailInUse } from "@/lib/user-email";

export const dynamic = "force-dynamic";
const models = new Map([["collaboratore", Collaboratore], ["amministratore", Amministratore], ["azienda", Azienda]]);
const errorResponse = (error, status) => Response.json({ error }, { status });

export async function PATCH(req, { params }) {
  try {
    const { session, error } = await requireAdminSession();
    if (error) return error;
    const { id } = await params;
    const { tipo, status, ruolo, isAdmin, newPassword, nome, cognome, email } = await req.json();
    const Model = models.get(tipo);
    if (!Model || !isObjectIdOrHexString(id)) return errorResponse("Utente non valido", 400);
    if ([status, ruolo, isAdmin, newPassword, nome, cognome, email].every((value) => value === undefined)) {
      return errorResponse("Nessun dato da aggiornare", 400);
    }

    await connectToDB();
    const user = await Model.findById(id);
    if (!user) return errorResponse("Utente non trovato", 404);
    if (id === session.user.id || !canManageAccount(session.user, user, tipo)) {
      return errorResponse("Non puoi modificare questo account", 403);
    }
    if (ruolo !== undefined && (tipo !== "amministratore" || !isSuperAdmin(session.user) || !staffRoles.includes(ruolo))) {
      return errorResponse("Ruolo amministrativo non valido o accesso non autorizzato", 403);
    }
    if (isAdmin !== undefined && (tipo !== "collaboratore" || !isSuperAdmin(session.user) || typeof isAdmin !== "boolean")) {
      return errorResponse("Solo il Super Admin può modificare i privilegi di un collaboratore", 403);
    }
    if (status !== undefined && !["attivo", "non_attivo"].includes(status)) return errorResponse("Status utente non valido", 400);
    if (newPassword !== undefined && (typeof newPassword !== "string" || newPassword.length < 6)) {
      return errorResponse("La password deve essere di almeno 6 caratteri", 400);
    }
    if (nome !== undefined && (typeof nome !== "string" || !nome.trim())) return errorResponse("Inserisci il nome", 400);
    if (cognome !== undefined && typeof cognome !== "string") return errorResponse("Cognome non valido", 400);
    if (email !== undefined) {
      const normalized = typeof email === "string" ? email.trim().toLowerCase() : "";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) return errorResponse("Email non valida", 400);
      if (sameAccountEmail(normalized)) return errorResponse("Email riservata al Super Admin", 403);
      if (normalized !== user.email && await emailInUse(normalized, user._id)) return errorResponse("Email già in uso", 409);
      user.email = normalized;
    }

    if (nome !== undefined) user.nome = nome.trim();
    if (cognome !== undefined) user.cognome = cognome.trim();
    if (status !== undefined) user.status = status;
    if (ruolo !== undefined) user.ruolo = ruolo;
    if (isAdmin !== undefined) user.isAdmin = isAdmin;
    if (newPassword !== undefined) user.password = await bcrypt.hash(newPassword, 10);
    if (tipo === "collaboratore" && !isSuperAdmin(session.user)) user.$where = { isAdmin: { $ne: true } };
    await user.save();

    return Response.json({ message: "Utente aggiornato", user: {
      _id: user._id, nome: user.nome, cognome: user.cognome || "", email: user.email,
      tipo, status: user.status || "attivo", ruolo: user.ruolo || "amministratore", isAdmin: Boolean(user.isAdmin),
    } });
  } catch (error) {
    if (error.name === "DocumentNotFoundError") return errorResponse("I permessi dell’account sono cambiati. Ricarica la pagina.", 409);
    if (error.code === 11000) return errorResponse("Email già in uso", 409);
    if (error.name === "ValidationError") return errorResponse("Controlla i dati dell’account", 400);
    console.error("Errore aggiornamento utente:", error);
    return errorResponse("Errore del server", 500);
  }
}
