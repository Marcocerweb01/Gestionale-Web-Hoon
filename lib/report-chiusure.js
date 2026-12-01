import ExcelJS from "exceljs";
import Collaborazione from "@/models/Collaborazioni";
import ReportChiusura from "@/models/ReportChiusura";
import { createNotifica } from "@/utils/createNotifica";
import {
  getActiveSocialCollaborationFilter,
  getBusinessToday,
  getSocialCollaborationStatus,
} from "@/utils/socialCollaborationStatus";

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
    linkedinMensiliFatti: c.post_linkedin_fatti || 0,
    instagramTrimTotali: c.instagram_trim_totali || 0,
    instagramTrimFatti: c.instagram_trim_fatti || 0,
    tiktokTrimTotali: c.tiktok_trim_totali || 0,
    tiktokTrimFatti: c.tiktok_trim_fatti || 0,
    linkedinTrimTotali: c.linkedin_trim_totali || 0,
    linkedinTrimFatti: c.linkedin_trim_fatti || 0,
    appuntamentiTrimTotali: c.appuntamenti_trimestrale_totali || 0,
    appuntamentiTrimFatti: c.appuntamenti_trimestrale_fatti || 0,
    postTotaliStorici: c.post_totali || 0,
    appuntamentiTotaliStorici: c.appuntamenti_totali || 0,
    esclusoResetTrimestrale: Boolean(c.escludi_reset_trimestrale),
  };
}

async function buildWorkbook(report, rows) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Gestionale Hoon";
  const sheet = workbook.addWorksheet(report.titolo.slice(0, 31));
  sheet.columns = [
    ["Collaboratore", "collaboratore", 28], ["Cliente", "cliente", 28],
    ["App mese fatti", "appuntamentiMensiliFatti", 15], ["App mese previsti", "appuntamentiMensili", 17],
    ["IG mese fatti", "instagramMensiliFatti", 14], ["IG mese previsti", "instagramMensili", 16],
    ["TikTok mese fatti", "tiktokMensiliFatti", 18], ["TikTok mese previsti", "tiktokMensili", 20],
    ["LinkedIn mese fatti", "linkedinMensiliFatti", 19], ["LinkedIn mese previsti", "linkedinMensili", 21],
    ["IG trim fatti", "instagramTrimFatti", 14], ["IG trim previsti", "instagramTrimTotali", 16],
    ["TikTok trim fatti", "tiktokTrimFatti", 18], ["TikTok trim previsti", "tiktokTrimTotali", 20],
    ["LinkedIn trim fatti", "linkedinTrimFatti", 19], ["LinkedIn trim previsti", "linkedinTrimTotali", 21],
    ["App trim fatti", "appuntamentiTrimFatti", 15], ["App trim previsti", "appuntamentiTrimTotali", 17],
    ["Post storici", "postTotaliStorici", 14], ["App storici", "appuntamentiTotaliStorici", 14],
    ["Escluso reset trim", "esclusoResetTrimestrale", 18],
  ].map(([header, key, width]) => ({ header, key, width }));
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF4338CA" } };
  rows.forEach((row) => sheet.addRow(row));
  sheet.autoFilter = { from: "A1", to: "U1" };
  return Buffer.from(await workbook.xlsx.writeBuffer());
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
    const fileBuffer = await buildWorkbook(meta, rows);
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
