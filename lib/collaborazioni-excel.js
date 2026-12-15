import ExcelJS from "exceljs";

export async function buildCollaborazioniExcel(exportData, periodo) {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Collaborazioni");

  // Titolo
  const titleRow = worksheet.addRow([`Collaborazioni - ${periodo}`]);
  worksheet.mergeCells(`A${titleRow.number}:Z${titleRow.number}`);
  titleRow.font = { size: 16, bold: true };
  titleRow.alignment = { horizontal: "center" };

  // Riga vuota
  worksheet.addRow([]);

  // Intestazione
  const headerRow = worksheet.addRow([
    "Collaboratore",
    "Cliente",
    "App. Mensili",
    "App. Fatti",
    "Post IG/FB",
    "Post TikTok",
    "Post LinkedIn",
    "POST TOTALI",
    "POST PREVISTI",
    "APP. TOTALI",
    "APP. PREVISTI",
    "Durata Contratto",
    "Inizio Contratto",
    "Fine Contratto",
    "IG Trim Fatti",
    "IG Trim Totali",
    "TT Trim Fatti",
    "TT Trim Totali",
    "LI Trim Fatti",
    "LI Trim Totali",
    "App Trim Fatti",
    "App Trim Totali",
    "Escl. Reset",
    "Post YouTube",
    "YT Trim Fatti",
    "YT Trim Totali"
  ]);
  headerRow.font = { bold: true };
  headerRow.alignment = { horizontal: "center" };

  // Larghezza colonne
  worksheet.getColumn(1).width = 30; // Collaboratore
  worksheet.getColumn(2).width = 30; // Cliente
  worksheet.getColumn(3).width = 12; // App. Mensili
  worksheet.getColumn(4).width = 12; // App. Fatti
  worksheet.getColumn(5).width = 12; // Post IG/FB
  worksheet.getColumn(6).width = 12; // Post TikTok
  worksheet.getColumn(7).width = 12; // Post LinkedIn
  worksheet.getColumn(8).width = 13; // POST TOTALI
  worksheet.getColumn(9).width = 13; // POST PREVISTI
  worksheet.getColumn(10).width = 13; // APP. TOTALI
  worksheet.getColumn(11).width = 13; // APP. PREVISTI
  worksheet.getColumn(12).width = 16; // Durata Contratto
  worksheet.getColumn(13).width = 14; // Inizio Contratto
  worksheet.getColumn(14).width = 14; // Fine Contratto
  worksheet.getColumn(15).width = 12; // IG Trim Fatti
  worksheet.getColumn(16).width = 12; // IG Trim Totali
  worksheet.getColumn(17).width = 12; // TT Trim Fatti
  worksheet.getColumn(18).width = 12; // TT Trim Totali
  worksheet.getColumn(19).width = 12; // LI Trim Fatti
  worksheet.getColumn(20).width = 12; // LI Trim Totali
  worksheet.getColumn(21).width = 12; // App Trim Fatti
  worksheet.getColumn(22).width = 12; // App Trim Totali
  worksheet.getColumn(23).width = 12; // Escl. Reset

  worksheet.getColumn(24).width = 15; // Post YouTube
  worksheet.getColumn(25).width = 12; // YT Trim Fatti
  worksheet.getColumn(26).width = 12; // YT Trim Totali

  // Aggiungi righe dati con formattazione condizionale
  let previousCollaboratore = null;

  exportData.forEach((row, index) => {
    const excelRow = worksheet.addRow([
      row.collaboratore,
      row.cliente,
      row.appuntamenti_mensili,
      row.appuntamenti_fatti,
      `${row.post_ig_fb_fatti}/${row.post_ig_fb_mensili}`,
      `${row.post_tiktok_fatti}/${row.post_tiktok_mensili}`,
      `${row.post_linkedin_fatti}/${row.post_linkedin_mensili}`,
      row.post_totali,
      row.post_totali_previsti,
      row.appuntamenti_totali,
      row.appuntamenti_totali_previsti,
      row.durata_contratto,
      row.data_inizio_contratto,
      row.data_fine_contratto,
      row.instagram_trim_fatti,
      row.instagram_trim_totali,
      row.tiktok_trim_fatti,
      row.tiktok_trim_totali,
      row.linkedin_trim_fatti,
      row.linkedin_trim_totali,
      row.appuntamenti_trim_fatti,
      row.appuntamenti_trim_totali,
      row.escludi_reset_trimestrale,
      `${row.post_youtube_fatti ?? 0}/${row.post_youtube_mensili ?? 0}`,
      row.youtube_trim_fatti ?? 0,
      row.youtube_trim_totali ?? 0
    ]);

    // Formattazione Appuntamenti Fatti (colonna 4)
    const cellAppuntamenti = excelRow.getCell(4);
    if (row.appuntamenti_fatti >= row.appuntamenti_mensili && row.appuntamenti_mensili > 0) {
      // Verde se completati o superati
      cellAppuntamenti.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF90EE90' } // Verde chiaro
      };
    } else if (row.appuntamenti_fatti > 0) {
      // Arancione se parziali
      cellAppuntamenti.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFFFA500' } // Arancione
      };
    } else if (row.appuntamenti_mensili > 0) {
      // Rosso se non ne ha fatti nessuno ma dovrebbe
      cellAppuntamenti.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFFF6B6B' } // Rosso chiaro
      };
    }

    // Formattazione Post IG/FB (colonna 5)
    const cellIGFB = excelRow.getCell(5);
    if (row.post_ig_fb_fatti >= row.post_ig_fb_mensili && row.post_ig_fb_mensili > 0) {
      cellIGFB.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF90EE90' }
      };
    } else if (row.post_ig_fb_fatti > 0) {
      cellIGFB.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFFFA500' }
      };
    } else if (row.post_ig_fb_mensili > 0) {
      cellIGFB.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFFF6B6B' }
      };
    }

    // Formattazione Post TikTok (colonna 6)
    const cellTikTok = excelRow.getCell(6);
    if (row.post_tiktok_fatti >= row.post_tiktok_mensili && row.post_tiktok_mensili > 0) {
      cellTikTok.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF90EE90' }
      };
    } else if (row.post_tiktok_fatti > 0) {
      cellTikTok.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFFFA500' }
      };
    } else if (row.post_tiktok_mensili > 0) {
      cellTikTok.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFFF6B6B' }
      };
    }

    // Formattazione Post LinkedIn (colonna 7)
    const cellLinkedIn = excelRow.getCell(7);
    if (row.post_linkedin_fatti >= row.post_linkedin_mensili && row.post_linkedin_mensili > 0) {
      cellLinkedIn.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF90EE90' }
      };
    } else if (row.post_linkedin_fatti > 0) {
      cellLinkedIn.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFFFA500' }
      };
    } else if (row.post_linkedin_mensili > 0) {
      cellLinkedIn.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFFF6B6B' }
      };
    }

    // Formattazione colonne TOTALI e PREVISTI (sfondo viola chiaro)
    const cellPostTotali = excelRow.getCell(8);
    const cellPostPrevisti = excelRow.getCell(9);
    const cellAppTotali = excelRow.getCell(10);
    const cellAppPrevisti = excelRow.getCell(11);

    [cellPostTotali, cellPostPrevisti, cellAppTotali, cellAppPrevisti].forEach(cell => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFE6E0F8' } // Viola chiaro
      };
      cell.font = { bold: true };
    });

    // Aggiungi bordo spesso quando cambia collaboratore
    const nextRow = exportData[index + 1];
    if (nextRow && nextRow.collaboratore !== row.collaboratore) {
      // Bordo inferiore spesso su tutte le celle della riga
      for (let col = 1; col <= headerRow.cellCount; col++) {
        excelRow.getCell(col).border = {
          ...excelRow.getCell(col).border,
          bottom: { style: 'thick', color: { argb: 'FF000000' } }
        };
      }
    }
  });

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
