// Copyright (c) 2026 Hodheyfah Brahimi (Hobrix.dev). Licence MIT.
'use strict';
const $ = (s) => document.querySelector(s);
const list = $('#list'),
  drop = $('#drop'),
  input = $('#input');
const el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text || '' });

function add(file) {
  const li = el('li'),
    name = el('b', file.name),
    status = el('small');
  const kind = kindOf(file.name),
    targets = TARGETS[kind];
  li.append(name);
  if (!targets) {
    status.textContent = 'Format non pris en charge.';
  } else {
    const select = el('select'),
      go = el('button', 'Convertir');
    select.setAttribute('aria-label', 'Format de sortie pour ' + file.name);
    targets
      .filter((t) => t !== extOf(file.name))
      .forEach((t) => select.add(new Option(t.toUpperCase(), t)));
    let link;
    const reset = () => {
      if (link) {
        URL.revokeObjectURL(link.href);
        link.remove();
        link = null;
      }
    };
    select.onchange = () => {
      reset();
      status.textContent = '';
    };
    go.onclick = li.run = async () => {
      if (go.disabled) return;
      reset();
      go.disabled = true;
      status.textContent = 'Conversion en cours…';
      try {
        const to = select.value;
        const blob =
          kind === 'img' ? await convertImage(file, to) : await convertDoc(file, kind, to);
        const zipped = blob.type === 'application/zip';
        link = el('a', 'Télécharger');
        link.className = 'dl';
        link.href = URL.createObjectURL(blob);
        link.download = file.name.replace(/\.[^.]+$/, '') + '.' + (zipped ? 'zip' : to);
        go.after(link);
        status.textContent = `Terminé : ${Math.ceil(blob.size / 1024)} Ko`;
      } catch (e) {
        status.textContent = 'Échec : ' + e.message;
      }
      go.disabled = false;
    };
    li.append(select, go);
  }
  li.append(status);
  list.append(li);
  $('#bar').hidden = false;
}
input.onchange = () => {
  [...input.files].forEach(add);
  input.value = '';
};
for (const type of ['dragover', 'drop'])
  addEventListener(type, (e) => {
    e.preventDefault();
    drop.classList.toggle('over', type === 'dragover');
    if (type === 'drop') [...e.dataTransfer.files].forEach(add);
  });
addEventListener('dragleave', (e) => {
  if (!e.relatedTarget) drop.classList.remove('over');
});
$('#all').onclick = async () => {
  for (const li of list.children) if (li.run) await li.run();
};
$('#clear').onclick = () => {
  list.querySelectorAll('a').forEach((a) => URL.revokeObjectURL(a.href));
  list.replaceChildren();
  $('#bar').hidden = true;
};
