// Copyright (c) 2026 Hodheyfah Brahimi (Hobrix.dev). Licence MIT.
'use strict';
const IMG = [
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'bmp',
  'svg',
  'avif',
  'heic',
  'heif',
  'tif',
  'tiff',
];
const TARGETS = {
  img: ['png', 'jpg', 'webp', 'bmp', 'ico', 'pdf'],
  pdf: ['txt', 'png', 'jpg', 'docx'],
  docx: ['pdf', 'html', 'md', 'txt'],
  md: ['pdf', 'html', 'docx', 'txt'],
  html: ['pdf', 'md', 'docx', 'txt'],
  txt: ['pdf', 'html', 'docx', 'md'],
  xlsx: ['csv', 'json', 'html'],
  xls: ['xlsx', 'csv', 'json', 'html'],
  csv: ['xlsx', 'json', 'html'],
  json: ['csv', 'xlsx'],
};
const extOf = (n) => n.split('.').pop().toLowerCase();
const kindOf = (n) => {
  const e = extOf(n);
  return IMG.includes(e) ? 'img' : e === 'htm' ? 'html' : e === 'markdown' ? 'md' : e;
};
const textBlob = (s, type = 'text/plain') => new Blob([s], { type: type + ';charset=utf-8' });
const toBlob = (canvas, type) =>
  new Promise((ok, ko) =>
    canvas.toBlob(
      (b) => (b ? ok(b) : ko(new Error('Image trop grande ou format non géré par ce navigateur'))),
      type,
      0.92,
    ),
  );

async function loadImage(file) {
  const ext = extOf(file.name);
  if (ext === 'tif' || ext === 'tiff') {
    const buffer = await file.arrayBuffer(),
      ifd = UTIF.decode(buffer)[0];
    UTIF.decodeImage(buffer, ifd);
    const canvas = document.createElement('canvas');
    canvas.width = ifd.width;
    canvas.height = ifd.height;
    canvas
      .getContext('2d')
      .putImageData(
        new ImageData(new Uint8ClampedArray(UTIF.toRGBA8(ifd)), ifd.width, ifd.height),
        0,
        0,
      );
    file = await toBlob(canvas, 'image/png');
  } else if (ext === 'heic' || ext === 'heif') {
    file = await HeicTo({ blob: file, type: 'image/png' });
  }
  const url = URL.createObjectURL(file),
    img = new Image();
  img.src = url;
  try {
    await img.decode();
  } catch {
    throw new Error('Image illisible');
  } finally {
    URL.revokeObjectURL(url);
  }
  return img;
}
function draw(img, w, h, white) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d');
  if (white) {
    x.fillStyle = '#fff';
    x.fillRect(0, 0, w, h);
  }
  x.drawImage(img, 0, 0, w, h);
  return c;
}
function bmp(canvas) {
  const { width: w, height: h } = canvas;
  const px = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const row = Math.ceil((w * 3) / 4) * 4,
    buf = new ArrayBuffer(54 + row * h),
    v = new DataView(buf);
  v.setUint16(0, 0x424d);
  v.setUint32(2, buf.byteLength, true);
  v.setUint32(10, 54, true);
  v.setUint32(14, 40, true);
  v.setInt32(18, w, true);
  v.setInt32(22, h, true);
  v.setUint16(26, 1, true);
  v.setUint16(28, 24, true);
  v.setUint32(34, row * h, true);
  const out = new Uint8Array(buf);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const s = (y * w + x) * 4,
        d = 54 + (h - 1 - y) * row + x * 3;
      out[d] = px[s + 2];
      out[d + 1] = px[s + 1];
      out[d + 2] = px[s];
    }
  return new Blob([buf], { type: 'image/bmp' });
}
async function convertImage(file, to) {
  const img = await loadImage(file);
  const w = img.naturalWidth || 1024,
    h = img.naturalHeight || 1024;
  if (to === 'ico') {
    const s = Math.min(256, Math.max(w, h)),
      r = s / Math.max(w, h);
    const c = document.createElement('canvas');
    c.width = c.height = s;
    c.getContext('2d').drawImage(img, (s - w * r) / 2, (s - h * r) / 2, w * r, h * r);
    const png = await toBlob(c, 'image/png');
    const head = new DataView(new ArrayBuffer(22));
    head.setUint16(2, 1, true);
    head.setUint16(4, 1, true);
    head.setUint8(6, s % 256);
    head.setUint8(7, s % 256);
    head.setUint16(10, 1, true);
    head.setUint16(12, 32, true);
    head.setUint32(14, png.size, true);
    head.setUint32(18, 22, true);
    return new Blob([head, png], { type: 'image/x-icon' });
  }
  const c = draw(img, w, h, ['jpg', 'bmp', 'pdf'].includes(to));
  if (to === 'bmp') return bmp(c);
  if (to === 'pdf') {
    const pdf = new jspdf.jsPDF({
      unit: 'px',
      format: [w, h],
      orientation: w > h ? 'l' : 'p',
      hotfixes: ['px_scaling'],
    });
    pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, w, h);
    return pdf.output('blob');
  }
  return toBlob(c, { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' }[to]);
}

const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const page = (body) => `<!doctype html><meta charset="utf-8">\n${body}`;
async function convertDoc(file, kind, to) {
  if (kind === 'pdf') return convertPdf(file, to);
  if (['xlsx', 'xls', 'csv', 'json'].includes(kind)) return convertSheet(file, kind, to);
  if (kind === 'docx' && to === 'pdf') return docxToPdf(file);
  let html, raw;
  if (kind === 'docx')
    html = (await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() })).value;
  else {
    raw = await file.text();
    html = kind === 'md' ? marked.parse(raw) : kind === 'html' ? raw : `<pre>${esc(raw)}</pre>`;
  }
  html = DOMPurify.sanitize(html);
  if (to === 'html') return textBlob(page(html), 'text/html');
  if (to === 'md')
    return textBlob(
      kind === 'txt' ? raw : new TurndownService({ headingStyle: 'atx' }).turndown(html),
      'text/markdown',
    );
  if (to === 'txt') return textBlob(kind === 'txt' ? raw : htmlToText(html));
  return to === 'pdf' ? htmlToPdf(html) : htmlToDocx(html);
}

async function convertSheet(file, kind, to) {
  let wb;
  if (kind === 'json') {
    const data = JSON.parse(await file.text());
    wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([].concat(data)), 'Feuille1');
  } else if (kind === 'csv') wb = XLSX.read(await file.text(), { type: 'string', raw: true });
  else wb = XLSX.read(await file.arrayBuffer());
  if (to === 'xlsx') return new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })]);
  const names = wb.SheetNames;
  const one = (n) => {
    const s = wb.Sheets[n];
    if (to === 'csv') return XLSX.utils.sheet_to_csv(s);
    if (to === 'json') return XLSX.utils.sheet_to_json(s, { defval: '' });
    return DOMPurify.sanitize(XLSX.utils.sheet_to_html(s));
  };
  if (to === 'json')
    return textBlob(
      JSON.stringify(
        names.length === 1 ? one(names[0]) : Object.fromEntries(names.map((n) => [n, one(n)])),
        null,
        2,
      ),
      'application/json',
    );
  if (to === 'html')
    return textBlob(page(names.map((n) => `<h2>${esc(n)}</h2>${one(n)}`).join('')), 'text/html');
  if (names.length === 1) return textBlob('\ufeff' + one(names[0]), 'text/csv');
  const zip = new JSZip();
  names.forEach((n) => zip.file(n + '.csv', '\ufeff' + one(n)));
  return zip.generateAsync({ type: 'blob' });
}
