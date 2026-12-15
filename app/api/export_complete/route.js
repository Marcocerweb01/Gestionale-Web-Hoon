export const dynamic = "force-dynamic";

import { connectToDB } from "@/utils/database";
import Collaborazione from "@/models/Collaborazioni";
import { Collaboratore, Azienda } from "@/models/User";
import { buildCollaborazioniExcel } from "@/lib/collaborazioni-excel";
import { NextResponse } from "next/server";
import {
  getActiveSocialCollaborationFilter,
  syncSocialCollaborationStatuses,
} from "@/utils/socialCollaborationStatus";
import { requireAdminSession } from "@/lib/adminAuth";

export async function GET(req) {
  const auth = await requireAdminSession();
  if (auth.error) return auth.error;
  try {
    console.log("🚀 Inizio export completo (JSON + Excel)...");
    await connectToDB();
    await syncSocialCollaborationStatuses(Collaborazione);

    // Recupera tutte le collaborazioni attive con populate
    const collaborazioni = await Collaborazione.find(getActiveSocialCollaborationFilter())
      .populate("collaboratore")
      .populate("azienda")
      .lean();

    // Prepara i dati per export
    const exportData = collaborazioni
      .map(c => ({
        collaboratore: `${c.collaboratore?.nome || c.collaboratoreNome || ''} ${c.collaboratore?.cognome || c.collaboratoreCognome || ''}`.trim(),
        cliente: c.azienda?.etichetta || c.aziendaRagioneSociale || 'N/A',
        appuntamenti_mensili: c.numero_appuntamenti || 0,
        appuntamenti_fatti: c.appuntamenti_fatti || 0,
        post_ig_fb_mensili: c.post_ig_fb || 0,
        post_ig_fb_fatti: c.post_ig_fb_fatti || 0,
        post_tiktok_mensili: c.post_tiktok || 0,
        post_tiktok_fatti: c.post_tiktok_fatti || 0,
        post_linkedin_mensili: c.post_linkedin || 0,
        post_youtube_mensili: c.post_youtube || 0,
        post_linkedin_fatti: c.post_linkedin_fatti || 0,
        post_youtube_fatti: c.post_youtube_fatti || 0,
        // Campi TOTALI (che non si azzerano mai)
        post_totali: c.post_totali || 0,
        post_totali_previsti: c.post_totali_previsti || 0,
        appuntamenti_totali: c.appuntamenti_totali || 0,
        appuntamenti_totali_previsti: c.appuntamenti_totali_previsti || 0,
        durata_contratto: c.durata_contratto || '',
        data_inizio_contratto: c.data_inizio_contratto ? new Date(c.data_inizio_contratto).toLocaleDateString('it-IT') : '',
        data_fine_contratto: c.data_fine_contratto ? new Date(c.data_fine_contratto).toLocaleDateString('it-IT') : '',
        // Campi trimestrali Instagram
        instagram_trim_fatti: c.instagram_trim_fatti || 0,
        instagram_trim_totali: c.instagram_trim_totali || 0,
        // Campi trimestrali TikTok
        tiktok_trim_fatti: c.tiktok_trim_fatti || 0,
        tiktok_trim_totali: c.tiktok_trim_totali || 0,
        // Campi trimestrali LinkedIn
        linkedin_trim_fatti: c.linkedin_trim_fatti || 0,
        youtube_trim_fatti: c.youtube_trim_fatti || 0,
        linkedin_trim_totali: c.linkedin_trim_totali || 0,
        youtube_trim_totali: c.youtube_trim_totali || 0,
        // Campi appuntamenti trimestrali
        appuntamenti_trim_fatti: c.appuntamenti_trimestrale_fatti || 0,
        appuntamenti_trim_totali: c.appuntamenti_trimestrale_totali || 0,
        // Flag esclusione reset trimestrale
        escludi_reset_trimestrale: c.escludi_reset_trimestrale ? 'Sì' : 'No',
      }))
      .filter(row => row.collaboratore !== 'Hoon Web'); // Escludi Hoon Web

    // Ordina per collaboratore
    exportData.sort((a, b) => a.collaboratore.localeCompare(b.collaboratore));

    console.log(`✅ Dati preparati: ${exportData.length} collaborazioni attive`);

    // ===== GENERA JSON =====
    const jsonString = JSON.stringify(exportData, null, 2);
    const jsonBuffer = Buffer.from(jsonString, 'utf-8');

    // ===== GENERA EXCEL =====
    const monthNames = ["Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno",
      "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre"];
    const today = new Date();
    const currentMonthName = `${monthNames[today.getMonth()]} ${today.getFullYear()}`;
    const excelBuffer = await buildCollaborazioniExcel(exportData, currentMonthName);
    // ===== GENERA NOME FILE =====
    const now = new Date();
    const timestamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}-${String(now.getMinutes()).padStart(2, '0')}`;

    // Determina quale file scaricare in base al parametro query
    const { searchParams } = new URL(req.url);
    const format = searchParams.get('format') || 'excel';

    if (format === 'json') {
      console.log("📦 Download JSON");
      return new NextResponse(jsonBuffer, {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Content-Disposition": `attachment; filename="collaborazioni_${timestamp}.json"`,
          "Cache-Control": "no-store",
        },
      });
    } else {
      console.log("📦 Download Excel");
      return new NextResponse(excelBuffer, {
        status: 200,
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="collaborazioni_${timestamp}.xlsx"`,
          'Content-Length': excelBuffer.length.toString(),
          "Cache-Control": "no-store",
        }
      });
    }

  } catch (error) {
    console.error("❌ Errore export completo:", error);
    return NextResponse.json(
      { 
        message: "Errore durante l'export", 
        error: error.message 
      },
      { status: 500 }
    );
  }
}
