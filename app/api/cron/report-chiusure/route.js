import { NextResponse } from "next/server";
import { connectToDB } from "@/utils/database";
import { generaChiusureAutomatiche, periodoChiusuraAutomatica } from "@/lib/report-chiusure";

export async function POST(req) {
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!process.env.CRON_SECRET || bearer !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Non autorizzato" }, { status: 403 });
  }
  const periodo = periodoChiusuraAutomatica();
  if (!periodo) {
    return NextResponse.json({ skipped: true, reason: "Fuori dalla finestra di chiusura (Europe/Rome)" });
  }
  await connectToDB();
  return NextResponse.json(await generaChiusureAutomatiche(periodo));
}
