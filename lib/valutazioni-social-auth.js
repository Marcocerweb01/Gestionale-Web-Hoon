import { getServerSession } from 'next-auth';
import { isObjectIdOrHexString } from 'mongoose';
import { authOptions } from '@/lib/auth';

export function errore(message, status) {
  return Response.json({ message }, { status });
}

export async function accessoValutazioni(id) {
  const user = (await getServerSession(authOptions))?.user;
  if (!user?.id) return { error: errore('Accedi per continuare.', 401) };
  if (!isObjectIdOrHexString(id)) return { error: errore('Collaboratore non valido.', 400) };
  if (user.status === 'non_attivo') return { error: errore('Account non attivo.', 403) };
  const admin = user.role === 'amministratore';
  const owner = user.id === id && ['collaboratore', 'amministratore'].includes(user.role);
  if (!admin && !owner) return { error: errore('Accesso non autorizzato.', 403) };
  return { admin, owner };
}
