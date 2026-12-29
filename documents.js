// Copyright (c) 2026 Hodheyfah Brahimi (Hobrix.dev). Licence MIT.
'use strict';
const ARABIC = /[\u0590-\u08ff\ufb1d-\ufefc]/;
async function makeStage(html) {
  const box = Object.assign(document.createElement('div'), {
    className: 'stage flow',
    innerHTML: html,
  });
  box
    .querySelectorAll('p,h1,h2,h3,h4,h5,h6,li,td,th,pre,blockquote,div')
    .forEach((n) => (n.dir = 'auto'));
  document.body.append(box);
  await Promise.all(
    [...box.querySelectorAll('img')].map((i) =>
      i.decode().catch(() => i.replaceWith(`[Image : ${i.alt || 'non disponible hors ligne'}]`)),
    ),
  );
  return box;
}
async function paginate(pdf, el, pageHeight, margin, first) {
  const box = el.getBoundingClientRect();
  const width = pdf.internal.pageSize.getWidth() - 2 * margin;
  const ratio = width / box.width;
  const bottoms = [...el.querySelectorAll('p,h1,h2,h3,h4,h5,h6,li,tr,img,pre')]
    .map((n) => n.getBoundingClientRect().bottom - box.top)
    .sort((a, b) => a - b);
  let y = 0;
  while (y < box.height - 2) {
    let end = y + pageHeight;
    if (end < box.height)
      end = bottoms.filter((b) => b > y + pageHeight / 3 && b <= end).pop() || end;
    end = Math.min(end, box.height);
    const canvas = await html2canvas(el, {
      scale: 2,
      y: box.top + scrollY + y,
      height: end - y,
      backgroundColor: '#fff',
      logging: false,
    });
    if (!first) pdf.addPage();
    first = false;
    pdf.addImage(
      canvas.toDataURL('image/jpeg', 0.92),
      'JPEG',
      margin,
      margin,
      width,
      (end - y) * ratio,
    );
    y = end;
  }
}
async function htmlToPdf(html) {
  const box = await makeStage(html);
  try {
    const pdf = new jspdf.jsPDF({ unit: 'pt', format: 'a4' });
    await paginate(pdf, box, (762 * 720) / 515, 40, true);
    return pdf.output('blob');
  } finally {
    box.remove();
  }
}
async function docxToPdf(file) {
  const box = Object.assign(document.createElement('div'), { className: 'stage' });
  document.body.append(box);
  try {
    await docx_preview.renderAsync(await file.arrayBuffer(), box, box, {
      inWrapper: false,
      useBase64URL: true,
    });
    await Promise.all([...box.querySelectorAll('img')].map((i) => i.decode().catch(() => {})));
    let pdf;
    for (const page of box.querySelectorAll('section')) {
      const w = page.offsetWidth,
        h = parseFloat(getComputedStyle(page).minHeight) || w * 1.414;
      const format = [w * 0.75, h * 0.75],
        orientation = w > h ? 'l' : 'p';
      const first = !pdf;
      if (first) pdf = new jspdf.jsPDF({ unit: 'pt', format, orientation });
      else pdf.addPage(format, orientation);
      await paginate(pdf, page, h, 0, true);
    }
    return pdf.output('blob');
  } finally {
    box.remove();
  }
}
function imageRun(img) {
  const canvas = draw(img, img.naturalWidth || 300, img.naturalHeight || 150);
  const width = Math.min(600, img.width || canvas.width);
  const data = Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]), (c) =>
    c.charCodeAt(0),
  );
  return new docx.ImageRun({
    data,
    transformation: { width, height: (width * canvas.height) / canvas.width },
  });
}
function runs(node, style = {}) {
  if (node.nodeType === 3)
    return [
      new docx.TextRun({
        text: node.textContent.replace(/\s+/g, ' '),
        rightToLeft: ARABIC.test(node.textContent),
        ...style,
      }),
    ];
  const tag = node.nodeName;
  if (tag === 'IMG') return [imageRun(node)];
  if (tag === 'BR') return [new docx.TextRun({ break: 1 })];
  const next = { ...style };
  if (tag === 'B' || tag === 'STRONG') next.bold = true;
  if (tag === 'I' || tag === 'EM') next.italics = true;
  if (tag === 'U') next.underline = {};
  if (tag === 'CODE') next.font = 'Consolas';
  return [...node.childNodes].flatMap((n) => runs(n, next));
}
const paragraph = (nodes, text, options = {}) =>
  new docx.Paragraph({ children: nodes, bidirectional: ARABIC.test(text), ...options });
const BLOCKS =
  /^(P|DIV|H[1-6]|UL|OL|LI|TABLE|PRE|BLOCKQUOTE|SECTION|ARTICLE|HEADER|FOOTER|MAIN|NAV|FIGURE)$/;
const cell = (c) => {
  const content = toDocx(c);
  return content.length ? content : [new docx.Paragraph('')];
};
function toDocx(parent, level = 0) {
  const out = [];
  let loose = [];
  const flush = () => {
    const text = loose.map((n) => n.textContent).join('');
    if (text.trim() || loose.some((n) => n.nodeName === 'IMG' || n.querySelector?.('img')))
      out.push(
        paragraph(
          loose.flatMap((n) => runs(n)),
          text,
        ),
      );
    loose = [];
  };
  for (const node of parent.childNodes) {
    const tag = node.nodeName;
    if (!BLOCKS.test(tag)) {
      loose.push(node);
      continue;
    }
    flush();
    const text = node.textContent;
    if (/^H\d/.test(tag)) out.push(paragraph(runs(node), text, { heading: 'Heading' + tag[1] }));
    else if (tag === 'P') out.push(paragraph(runs(node), text));
    else if (tag === 'PRE')
      text
        .split('\n')
        .forEach((line) =>
          out.push(paragraph([new docx.TextRun({ text: line, font: 'Consolas' })], line)),
        );
    else if (tag === 'UL' || tag === 'OL') {
      [...node.children].forEach((li, i) => {
        const own = [...li.childNodes].filter((n) => !/^(UL|OL)$/.test(n.nodeName));
        const nodes = own.flatMap((n) => runs(n));
        if (tag === 'OL') nodes.unshift(new docx.TextRun(`${i + 1}. `));
        out.push(
          paragraph(
            nodes,
            li.textContent,
            tag === 'UL' ? { bullet: { level } } : { indent: { left: 360 * (level + 1) } },
          ),
        );
        li.querySelectorAll(':scope > ul, :scope > ol').forEach((sub) =>
          out.push(...toDocx({ childNodes: [sub] }, level + 1)),
        );
      });
    } else if (tag === 'TABLE') {
      const rows = [...node.rows].map(
        (r) =>
          new docx.TableRow({
            children: [...r.cells].map(
              (c) => new docx.TableCell({ columnSpan: c.colSpan, children: cell(c) }),
            ),
          }),
      );
      if (rows.length) out.push(new docx.Table({ rows, width: { size: 100, type: 'pct' } }));
    } else out.push(...toDocx(node, level));
  }
  flush();
  return out;
}
async function htmlToDocx(html) {
  const box = await makeStage(html);
  try {
    return await docx.Packer.toBlob(new docx.Document({ sections: [{ children: toDocx(box) }] }));
  } finally {
    box.remove();
  }
}
function htmlToText(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('style,script').forEach((n) => n.remove());
  doc
    .querySelectorAll('img')
    .forEach((n) => n.replaceWith(`[Image : ${n.alt || 'sans description'}]`));
  doc.querySelectorAll('br').forEach((n) => n.replaceWith('\n'));
  doc.querySelectorAll('li').forEach((n) => n.prepend('- '));
  doc.querySelectorAll('td,th').forEach((n) => n.append('\t'));
  doc
    .querySelectorAll('p,h1,h2,h3,h4,h5,h6,li,tr,div,pre,blockquote')
    .forEach((n) => n.append('\n'));
  return doc.body.textContent.replace(/\n{3,}/g, '\n\n').trim();
}
function pageText(items) {
  const lines = new Map();
  for (const item of items.filter((i) => i.str.trim())) {
    const y = Math.round(item.transform[5] / 4);
    lines.set(y, [...(lines.get(y) || []), item]);
  }
  return [...lines]
    .sort((a, b) => b[0] - a[0])
    .map(([, line]) => {
      line.sort((a, b) => a.transform[4] - b.transform[4]);
      if (line.some((i) => ARABIC.test(i.str)))
        return line
          .reverse()
          .map((i) => i.str)
          .join(' ');
      return line.reduce(
        (s, i) => s.padEnd(Math.round(i.transform[4] / 5)) + (s ? ' ' : '') + i.str,
        '',
      );
    })
    .join('\n');
}
async function convertPdf(file, to) {
  const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false })
    .promise;
  const texts = [],
    sections = [],
    zip = new JSZip();
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    if (to === 'txt') {
      texts.push(pageText((await page.getTextContent()).items));
      continue;
    }
    const viewport = page.getViewport({ scale: 2 });
    const canvas = Object.assign(document.createElement('canvas'), {
      width: viewport.width,
      height: viewport.height,
    });
    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
    if (to === 'docx') {
      const w = viewport.width / 2,
        h = viewport.height / 2;
      const blob = await toBlob(canvas, 'image/png');
      const image = new docx.ImageRun({
        data: await blob.arrayBuffer(),
        transformation: { width: ((w * 4) / 3) * 0.98, height: ((h * 4) / 3) * 0.98 },
      });
      sections.push({
        properties: {
          page: {
            size: { width: w * 20, height: h * 20 },
            margin: { top: 0, bottom: 0, left: 0, right: 0 },
          },
        },
        children: [new docx.Paragraph({ children: [image] })],
      });
    } else {
      const blob = await toBlob(canvas, to === 'png' ? 'image/png' : 'image/jpeg');
      if (pdf.numPages === 1) return blob;
      zip.file(`page-${n}.${to}`, blob);
    }
  }
  if (to === 'txt') return textBlob(texts.join('\n\n'));
  if (to === 'docx') return docx.Packer.toBlob(new docx.Document({ sections }));
  return zip.generateAsync({ type: 'blob' });
}
