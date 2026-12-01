import { connectToDB } from "@/utils/database";
import { generaChiusureAutomatiche, periodoChiusuraAutomatica } from "@/lib/report-chiusure";

export function avviaCronChiusure() {
  if (globalThis.cronChiusure) return;
  let ultimoPeriodo = null;
  let inCorso = false;

  async function esegui() {
    const periodo = periodoChiusuraAutomatica();
    if (!periodo || inCorso || ultimoPeriodo === periodo.lastDay.getTime()) return;

    inCorso = true;
    try {
      await connectToDB();
      const risultato = await generaChiusureAutomatiche(periodo);
      ultimoPeriodo = periodo.lastDay.getTime();
      console.info("[Chiusure automatiche]", risultato);
    } catch (error) {
      console.error("[Chiusure automatiche]", error);
    } finally {
      inCorso = false;
    }
  }

  globalThis.cronChiusure = setInterval(esegui, 10 * 60 * 1000);
  globalThis.cronChiusure.unref();
  void esegui();
}
