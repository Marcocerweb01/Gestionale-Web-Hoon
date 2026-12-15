import { buildCollaborazioniExcel } from "@/lib/collaborazioni-excel";
import Collaborazione from "@/models/Collaborazioni";
import ReportChiusura from "@/models/ReportChiusura";
import { createNotifica } from "@/utils/createNotifica";
import {
  getActiveSocialCollaborationFilter,
  getBusinessToday,
  getSocialCollaborationStatus,
} from "@/utils/socialCollaborationStatus";

export function dettagliContratto(c) {
  const format = (date) => date ? new Date(date).toLocaleDateString("it-IT", { timeZone: "Europe/Rome" }) : "";
  return {
    postTotaliPrevisti: c.post_totali_previsti || 0,
    appuntamentiTotaliPrevisti: c.appuntamenti_totali_previsti || 0,
    durataContratto: c.durata_contratto || "",
    inizioContratto: format(c.data_inizio_contratto),
    fineContratto: format(c.data_fine_contratto),
  };
}

const MONTHS = ["Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno", "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre"];

function periodMetadata(tipo, now = new Date()) {
  const date = getBusinessToday(now);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  if (tipo === "trimestrale") {
    const quarter = Math.floor(month / 3) + 1;
    return {
      periodoKey: `${year}-Q${quarter}`,
      titolo: `Report ${quarter}° trimestre ${year}`,
      periodoInizio: new Date(year, (quarter - 1) * 3, 1),
      periodoFine: new Date(year, quarter * 3, 0, 23, 59, 59, 999),
      fileNome: `collaborazione ${quarter} trimestre ${year}.xlsx`,
    };
  }
  return {
    periodoKey: `${year}-${String(month + 1).padStart(2, "0")}`,
    titolo: `Report mensile ${MONTHS[month]} ${year}`,
    periodoInizio: new Date(year, month, 1),
    periodoFine: new Date(year, month + 1, 0, 23, 59, 59, 999),
    fileNome: `collaborazione ${MONTHS[month].toLowerCase()} ${year}.xlsx`,
  };
}

function snapshotRow(c) {
  return {
    collaborazioneId: String(c._id),
    collaboratore: `${c.collaboratore?.nome || c.collaboratoreNome || ""} ${c.collaboratore?.cognome || c.collaboratoreCognome || ""}`.trim(),
    cliente: c.azienda?.etichetta || c.aziendaRagioneSociale || "N/A",
    appuntamentiMensili: c.numero_appuntamenti || 0,
    appuntamentiMensiliFatti: c.appuntamenti_fatti || 0,
    instagramMensili: c.post_ig_fb || 0,
    instagramMensiliFatti: c.post_ig_fb_fatti || 0,
    tiktokMensili: c.post_tiktok || 0,
    tiktokMensiliFatti: c.post_tiktok_fatti || 0,
    linkedinMensili: c.post_linkedin || 0,
    youtubeMensili: c.post_youtube || 0,
    linkedinMensiliFatti: c.post_linkedin_fatti || 0,
    youtubeMensiliFatti: c.post_youtube_fatti || 0,
    instagramTrimTotali: c.instagram_trim_totali || 0,
    instagramTrimFatti: c.instagram_trim_fatti || 0,
    tiktokTrimTotali: c.tiktok_trim_totali || 0,
    tiktokTrimFatti: c.tiktok_trim_fatti || 0,
    linkedinTrimTotali: c.linkedin_trim_totali || 0,
    youtubeTrimTotali: c.youtube_trim_totali || 0,
    linkedinTrimFatti: c.linkedin_trim_fatti || 0,
    youtubeTrimFatti: c.youtube_trim_fatti || 0,
    appuntamentiTrimTotali: c.appuntamenti_trimestrale_totali || 0,
    appuntamentiTrimFatti: c.appuntamenti_trimestrale_fatti || 0,
    postTotaliStorici: c.post_totali || 0,
    appuntamentiTotaliStorici: c.appuntamenti_totali || 0,
    esclusoResetTrimestrale: Boolean(c.escludi_reset_trimestrale),
    ...dettagliContratto(c),
  };
}

export function buildWorkbook(report, rows) {
  const [year, period] = report.periodoKey.split("-");
  const label = report.tipo === "trimestrale"
    ? `${period.slice(1)}° trimestre ${year}`
    : `${MONTHS[Number(period) - 1]} ${year}`;
  const exportData = rows.map((row) => ({
    collaboratore: row.collaboratore,
    cliente: row.cliente,
    appuntamenti_mensili: row.appuntamentiMensili,
    appuntamenti_fatti: row.appuntamentiMensiliFatti,
    post_ig_fb_mensili: row.instagramMensili,
    post_ig_fb_fatti: row.instagramMensiliFatti,
    post_tiktok_mensili: row.tiktokMensili,
    post_tiktok_fatti: row.tiktokMensiliFatti,
    post_linkedin_mensili: row.linkedinMensili,
    post_youtube_mensili: row.youtubeMensili ?? 0,
    post_linkedin_fatti: row.linkedinMensiliFatti,
    post_youtube_fatti: row.youtubeMensiliFatti ?? 0,
    post_totali: row.postTotaliStorici,
    post_totali_previsti: row.postTotaliPrevisti,
    appuntamenti_totali: row.appuntamentiTotaliStorici,
    appuntamenti_totali_previsti: row.appuntamentiTotaliPrevisti,
    durata_contratto: row.durataContratto,
    data_inizio_contratto: row.inizioContratto,
    data_fine_contratto: row.fineContratto,
    instagram_trim_fatti: row.instagramTrimFatti,
    instagram_trim_totali: row.instagramTrimTotali,
    tiktok_trim_fatti: row.tiktokTrimFatti,
    tiktok_trim_totali: row.tiktokTrimTotali,
    linkedin_trim_fatti: row.linkedinTrimFatti,
    youtube_trim_fatti: row.youtubeTrimFatti ?? 0,
    linkedin_trim_totali: row.linkedinTrimTotali,
    youtube_trim_totali: row.youtubeTrimTotali ?? 0,
    appuntamenti_trim_fatti: row.appuntamentiTrimFatti,
    appuntamenti_trim_totali: row.appuntamentiTrimTotali,
    escludi_reset_trimestrale: row.esclusoResetTrimestrale ? "Sì" : "No",
  })).sort((a, b) => a.collaboratore.localeCompare(b.collaboratore));
  return buildCollaborazioniExcel(exportData, label);
}

export async function generaReportChiusura(tipo, now = new Date(), { notify = createNotifica, activeAt = new Date() } = {}) {
  const meta = periodMetadata(tipo, now);
  let report = await ReportChiusura.findOne({ tipo, periodoKey: meta.periodoKey });
  if (report?.stato === "da_visionare" || report?.stato === "completato" || report?.stato === "reset_in_corso") return { report, created: false };

  report ||= await ReportChiusura.findOneAndUpdate(
    { tipo, periodoKey: meta.periodoKey },
    { $setOnInsert: { tipo, ...meta, stato: "generazione" } },
    { upsert: true, new: true },
  );
  if (!["generazione", "errore"].includes(report.stato)) return { report, created: false };
  await notify({
    tipo: "report_chiusura",
    titolo: `Preparazione ${meta.titolo} iniziata`,
    messaggio: "Il sistema sta creando lo snapshot e il file Excel. Riceverai una seconda notifica appena sarà disponibile.",
    link: "/Report-chiusure",
    refId: `start:${tipo}:${meta.periodoKey}`,
  });

  try {
    const captureAt = new Date();
    const filter = getActiveSocialCollaborationFilter(activeAt);
    filter.stato.$nin = ["terminata", "in sospeso"];
    const collabs = await Collaborazione.find(filter)
      .populate("collaboratore").populate("azienda").lean();
    const rows = collabs
      .filter((item) => getSocialCollaborationStatus(item.data_inizio_contratto, item.stato, activeAt) === "attiva")
      .map(snapshotRow).filter((row) => row.collaboratore !== "Hoon Web");
    const fileBuffer = await buildWorkbook({ ...meta, tipo }, rows);
    const updated = await ReportChiusura.findOneAndUpdate(
      { _id: report._id, stato: { $in: ["generazione", "errore"] } },
      { $set: {
        ...meta,
        stato: "da_visionare",
        collaborazioniSnapshot: rows,
        numeroCollaborazioni: rows.length,
        fileBuffer,
        generatoAt: captureAt,
        errore: "",
      } },
      { new: true },
    );
    if (!updated) return { report: await ReportChiusura.findById(report._id), created: false };
    report = updated;
    await notify({
      tipo: "report_chiusura",
      titolo: `${meta.titolo} pronto`,
      messaggio: `Snapshot completato: ${rows.length} collaborazioni. Il file Excel è allegato ed è disponibile nella Dashboard per la visione e l'approvazione del reset.`,
      link: "/Report-chiusure",
      refId: `ready:${tipo}:${meta.periodoKey}`,
      attachmentSnapshotId: report._id,
      attachmentFilename: meta.fileNome,
    });
    return { report, created: true };
  } catch (error) {
    await ReportChiusura.updateOne(
      { _id: report._id, stato: { $in: ["generazione", "errore"] } },
      { $set: { stato: "errore", errore: error.message } },
    );
    throw error;
  }
}

export function periodoChiusuraAutomatica(now = new Date()) {
  const today = getBusinessToday(now);
  const hour = Number(new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Rome", hour: "2-digit", hourCycle: "h23",
  }).format(now));
  if (today.getUTCDate() !== 1 || hour >= 6) return null;

  const lastDay = new Date(today);
  lastDay.setUTCHours(-12);
  return { lastDay, isQuarterEnd: [2, 5, 8, 11].includes(lastDay.getUTCMonth()) };
}

export async function generaChiusureAutomatiche({ lastDay, isQuarterEnd }) {
  const mensile = await generaReportChiusura("mensile", lastDay, { activeAt: lastDay });
  const trimestrale = isQuarterEnd ? await generaReportChiusura("trimestrale", lastDay, { activeAt: lastDay }) : null;
  return { mensile: String(mensile.report._id), trimestrale: trimestrale ? String(trimestrale.report._id) : null };
}
