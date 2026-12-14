import { Schema, model, models } from 'mongoose';

const allegato = new Schema({
  nome: { type: String, required: true },
  mime: { type: String, required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });

const cliente = new Schema({
  collaborazione: { type: Schema.Types.ObjectId, required: true },
  nome: { type: String, required: true },
  allegati: [allegato],
}, { _id: false });

const raccolta = new Schema({
  collaboratore: { type: Schema.Types.ObjectId, required: true },
  nomeCollaboratore: { type: String, required: true },
  trimestre: { type: String, required: true },
  scadenza: { type: String, required: true },
  chiusaIl: Date,
  clienti: [cliente],
}, { timestamps: true });

raccolta.index({ collaboratore: 1, trimestre: 1 }, { unique: true });

const file = new Schema({ data: { type: Buffer, required: true } });

export const RaccoltaSocial = models.RaccoltaSocial || model('RaccoltaSocial', raccolta);
export const AllegatoSocial = models.AllegatoSocial || model('AllegatoSocial', file);
