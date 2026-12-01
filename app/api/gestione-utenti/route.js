import { NextResponse } from 'next/server';
import { connectToDB } from '@/utils/database';
import { Collaboratore, Amministratore, Azienda } from '@/models/User';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { canManageAccount, isSuperAdminAccount } from '@/lib/user-administration';

export const dynamic = 'force-dynamic';

// GET - Lista tutti gli utenti (solo per amministratori)
export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== 'amministratore') {
      return NextResponse.json({ error: 'Non autorizzato' }, { status: 403 });
    }

    await connectToDB();

    const [collaboratori, amministratori, aziende] = await Promise.all([
      Collaboratore.find({}, '_id nome cognome email status subRoles isAdmin').lean(),
      Amministratore.find({}, '_id nome cognome email ruolo status').lean(),
      Azienda.find({}, '_id nome cognome email ragioneSociale status').lean(),
    ]);

    const result = [
      ...amministratori.map(u => ({
        _id: u._id,
        nome: u.nome,
        cognome: u.cognome || '',
        email: u.email,
        tipo: 'amministratore',
        status: u.status || 'attivo',
        ruolo: u.ruolo || 'amministratore',
        etichetta: isSuperAdminAccount(u) ? 'Super Admin' : u.ruolo === 'segretaria'
          ? 'Segretaria'
          : u.ruolo === 'hoon_lab'
            ? 'Hoon Lab'
            : 'Amministratore',
      })),
      ...collaboratori.map(u => ({
        _id: u._id,
        nome: u.nome,
        cognome: u.cognome,
        email: u.email,
        tipo: 'collaboratore',
        etichetta: 'Collaboratore',
        status: u.status,
        subRoles: u.subRoles || [],
        isAdmin: Boolean(u.isAdmin),
      })),
      ...aziende.map(u => ({
        _id: u._id,
        nome: u.ragioneSociale || u.nome || '',
        cognome: '',
        email: u.email,
        tipo: 'azienda',
        etichetta: 'Azienda',
        status: u.status || 'attivo',
      })),
    ];

    return NextResponse.json(result.map((user) => ({
      ...user,
      canManage: String(user._id) !== session.user.id && canManageAccount(session.user, user, user.tipo),
    })));
  } catch (error) {
    console.error('Errore lista utenti:', error);
    return NextResponse.json({ error: 'Errore del server' }, { status: 500 });
  }
}
