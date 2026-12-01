import { Amministratore, Azienda, Collaboratore, Contatto } from "@/models/User";

export async function emailInUse(email, id) {
  const match = id ? { email, _id: { $ne: id } } : { email };
  const existing = await Promise.all(
    [Amministratore, Azienda, Collaboratore, Contatto].map((model) => model.exists(match)),
  );
  return existing.some(Boolean);
}
