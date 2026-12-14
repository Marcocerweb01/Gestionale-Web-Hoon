export const MAX_ALLEGATI = 10;
export const MAX_FILE_BYTES = 4 * 1024 * 1024;
export const FILE_TYPES = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

export function dataRoma(value = new Date()) {
  const parts = new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(value);
  return ['year', 'month', 'day'].map((type) => parts.find((part) => part.type === type).value).join('-');
}

export function trimestreCorrente() {
  const [year, month] = dataRoma().split('-');
  return year + '-T' + Math.ceil(Number(month) / 3);
}

export function dataValida(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function nomeArchivio(value) {
  const name = String(value || '').normalize('NFC')
    .replace(/[<>:"/\\|?*\p{Cc}]/gu, '_')
    .trim().replace(/^[.]+|[. ]+$/g, '').slice(0, 100);
  if (!name) return 'Documento';
  return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name) ? '_' + name : name;
}

export function nomeUnico(name, used) {
  const extensionIndex = name.lastIndexOf('.');
  const extension = extensionIndex > 0 ? name.slice(extensionIndex) : '';
  const stem = extension ? name.slice(0, extensionIndex) : name;
  let candidate = name;
  for (let suffix = 2; used.has(candidate.toLowerCase()); suffix++) {
    candidate = stem + ' (' + suffix + ')' + extension;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

export function contenutoValido(data, mime) {
  const ascii = (start, end) => data.toString('ascii', start, end);
  switch (mime) {
    case 'application/pdf': return ascii(0, 5) === '%PDF-';
    case 'image/png': return data.subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
    case 'image/jpeg': return data.subarray(0, 3).toString('hex') === 'ffd8ff';
    case 'image/webp': return ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP';
    case 'image/heic':
    case 'image/heif': return ascii(4, 8) === 'ftyp' && /^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(ascii(8, 12));
    default: return false;
  }
}
