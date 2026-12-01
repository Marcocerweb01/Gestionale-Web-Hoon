export const SUPER_ADMIN_EMAIL = "marcocerasaweb@gmail.com";
const SUPER_ADMIN_ID = "676351b52ad8b69f1780cb42";

export const sameAccountEmail = (email) =>
  typeof email === "string" && email.trim().toLowerCase() === SUPER_ADMIN_EMAIL;

const hasSuperAdminId = (user) => String(user?._id ?? user?.id) === SUPER_ADMIN_ID;

export const isSuperAdminAccount = (user) => hasSuperAdminId(user) && sameAccountEmail(user?.email);

export const isSuperAdmin = (user) =>
  user?.role === "amministratore" && user.status !== "non_attivo" && isSuperAdminAccount(user);

export const isPrivilegedAccount = (user, tipo) =>
  tipo === "amministratore" || Boolean(user?.isAdmin) || hasSuperAdminId(user);

export const canManageAccount = (actor, target, tipo) =>
  actor?.role === "amministratore" && actor.status !== "non_attivo" &&
  !hasSuperAdminId(target) && (!isPrivilegedAccount(target, tipo) || isSuperAdmin(actor));

export const staffRoles = ["amministratore", "segretaria", "hoon_lab"];
