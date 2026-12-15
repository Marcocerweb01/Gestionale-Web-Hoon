import { connectToDB } from "@/utils/database";
import Collaborazione from "@/models/Collaborazioni";
import {
  getActiveSocialCollaborationFilter,
  syncSocialCollaborationStatuses,
} from "@/utils/socialCollaborationStatus";
import { requireAdminSession } from "@/lib/adminAuth";

export async function PATCH(req) {
  const auth = await requireAdminSession();
  if (auth.error) return auth.error;
  try {
    await connectToDB();
    await syncSocialCollaborationStatuses(Collaborazione);

    // 1. Recupera solo le collaborazioni attive per calcolare i valori da accumulare
    const collaborazioni = await Collaborazione.find(getActiveSocialCollaborationFilter());
    
    // 2. Per ogni collaborazione, aggiorna i contatori trimestrali
    const bulkOps = collaborazioni.map(collab => {
      // Prendi i post totali previsti questo mese (TUTTI i tipi di post)
      const postTotaliMese = (collab.post_ig_fb || 0) + (collab.post_tiktok || 0) + (collab.post_linkedin || 0) + (collab.post_youtube || 0);
      // Prendi gli appuntamenti previsti questo mese
      const appuntamentiMese = collab.numero_appuntamenti || 0;
      
      // Post per tipo
      const postIgMese = collab.post_ig_fb || 0;
      const postTiktokMese = collab.post_tiktok || 0;
      const postLinkedinMese = collab.post_linkedin || 0;
      const postYoutubeMese = collab.post_youtube || 0;
      
      return {
        updateOne: {
          filter: { _id: collab._id },
          update: {
            // Somma ai totali trimestrali (i fatti NON si toccano)
            $inc: {
              valutazione_trimestrale_totali: postTotaliMese,
              appuntamenti_trimestrale_totali: appuntamentiMese,
              // Totali trimestrali per tipo
              instagram_trim_totali: postIgMese,
              tiktok_trim_totali: postTiktokMese,
              linkedin_trim_totali: postLinkedinMese,
              youtube_trim_totali: postYoutubeMese,
            },
            // Azzera i contatori mensili
            $set: {
              post_linkedin_fatti: 0,
              post_youtube_fatti: 0,
              post_tiktok_fatti: 0,
              post_ig_fb_fatti: 0,
              appuntamenti_fatti: 0,
            }
          }
        }
      };
    });

    // 3. Esegui tutte le operazioni in bulk
    const result = await Collaborazione.bulkWrite(bulkOps);

    return new Response(
      JSON.stringify({
        message: "Reset eseguito - Totali trimestrali aggiornati",
        modifiedCount: result.modifiedCount,
      }),
      { status: 200 }
    );
  } catch (error) {
    console.error("Errore nel reset:", error);
    return new Response(
      JSON.stringify({ message: "Errore interno al server" }),
      { status: 500 }
    );
  }
}
