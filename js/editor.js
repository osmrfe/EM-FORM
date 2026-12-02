(function () {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const store = window.EmikaStore;
  const uid = store.uid;
  const clone = store.clone;
  const world = $('#world'), viewport = $('#viewport'), nodesLayer = $('#nodesLayer'), edgesSvg = $('#edgesSvg');
  const builderLayout = $('#builderLayout');

  const TYPE = {
    start: 'Kezdés', customer: 'Ügyféladatok', page: 'Oldal / kérdéscsoport', question: 'Kérdésblokk',
    answer: 'Válaszblokk', condition: 'Feltétel', action: 'Művelet', review: 'Felülvizsgálat', end: 'Befejezés'
  };
  const ICON = { start: '▶', customer: '♙', page: '▤', question: '?', answer: '✓', condition: '◇', action: '⚙', review: '!', end: '■' };
  const FIELD = {
    select: 'Legördülő lista', radio: 'Egyszeres választás', multi: 'Több válasz', text: 'Egysoros szöveg',
    textarea: 'Hosszú szöveg', number: 'Számmező', date: 'Dátum', file: 'Fájl feltöltése'
  };
  const RESPONSE_FIELD = { none: 'Nincs kiegészítő mező', text: 'Egysoros szövegmező', textarea: 'Hosszú szövegmező', number: 'Számmező', date: 'Dátum', file: 'Fájl feltöltése' };
  const CHOICE_FIELDS = ['select', 'radio', 'multi'];

  let flow = store.getDraft();
  let selectedIds = new Set(), selectedEdge = null, connecting = null, contextNodeId = null, editingNodeId = null;
  let zoom = 1, panX = 25, panY = 25, history = [], future = [], clipboard = null, isPanning = false;
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const getNode = id => flow.nodes.find(n => n.id === id);
  const edgesFrom = (id, handle) => flow.edges.filter(e => e.source === id && (handle == null || e.sourceHandle === handle));
  const outgoingOne = (id, handle) => flow.edges.find(e => e.source === id && e.sourceHandle === handle);
  const questionAnswers = q => flow.edges.filter(e => e.source === q.id && (e.sourceHandle === 'answers' || e.sourceHandle?.startsWith('answer:'))).map(e => getNode(e.target)).filter(n => n && n.type === 'answer');
  const pageQuestions = p => flow.edges.filter(e => e.source === p.id && e.sourceHandle === 'questions').map(e => getNode(e.target)).filter(n => n && n.type === 'question');
  const parentPage = q => flow.edges.filter(e => e.target === q.id && e.sourceHandle === 'questions').map(e => getNode(e.source)).find(n => n && n.type === 'page');
  const isChoice = n => n?.type === 'question' && CHOICE_FIELDS.includes(n.data.fieldType);
  const primarySelected = () => [...selectedIds][0] || null;

  function defaultCustomerFields() {
    return [
      { id: uid('field'), key: 'company', label: 'Cégnév / Név', fieldType: 'text', required: true, placeholder: 'Vállalkozás vagy magánszemély neve' },
      { id: uid('field'), key: 'contact', label: 'Kapcsolattartó', fieldType: 'text', required: true, placeholder: 'Kapcsolattartó neve' },
      { id: uid('field'), key: 'email', label: 'E-mail-cím', fieldType: 'email', required: true, placeholder: 'nev@ceg.hu' },
      { id: uid('field'), key: 'phone', label: 'Telefonszám', fieldType: 'tel', required: false, placeholder: '+36 …' },
      { id: uid('field'), key: 'subject', label: 'Ajánlatkérés tárgya', fieldType: 'text', required: false, placeholder: 'Az ajánlatkérés tárgya' }
    ];
  }
  function defaults(type) {
    const base = {
      start: { title: 'Kezdés' },
      customer: { title: 'Ügyféladatok', description: 'Kérjük, adja meg az elérhetőségeit.', fields: defaultCustomerFields() },
      page: { title: 'Új oldal', description: 'Kérjük, válaszoljon az alábbi kérdésekre.' },
      question: { title: 'Új kérdés', prompt: 'Írd ide a kérdést…', help: '', fieldType: 'select', required: false },
      answer: { title: 'Új válasz', value: 'Új válasz', responseType: 'none', responseRequired: false, responseLabel: 'Kiegészítő adat', responsePlaceholder: 'Írja ide a választ…' },
      condition: { title: 'Feltétel vizsgálata', questionId: '', operator: 'equals', value: '', logic: 'AND' },
      action: { title: 'Művelet', actionType: 'set_category', categoryName: 'Új kategória' },
      review: { title: 'Műszaki felülvizsgálat', message: 'A megadott igény szakmai ellenőrzést igényel.' },
      end: { title: 'Befejezés', message: 'Köszönjük az igényfelmérés kitöltését!' }
    };
    return clone(base[type] || base.question);
  }
  function makeNode(type, x, y, data = {}) { return { id: uid('block'), type, x, y, data: { ...defaults(type), ...clone(data) } }; }
  function snapshot() { return JSON.stringify(flow); }
  function pushHistory() { history.push(snapshot()); if (history.length > 100) history.shift(); future = []; }
  function changed() {
    flow.updatedAt = new Date().toISOString();
    $('#saveIndicator').textContent = 'Módosítva';
    $('#statusText').textContent = 'Nem mentett módosítás';
  }
  function toast(message) {
    const el = $('#toast'); el.textContent = message; el.classList.add('show');
    clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove('show'), 2600);
  }
  function saveDraft() {
    store.saveDraft(flow); $('#saveIndicator').textContent = 'Mentve'; $('#statusText').textContent = 'Piszkozat mentve a böngészőbe'; toast('A piszkozat mentve.');
  }
  function publish() {
    const issues = validate(true);
    if (issues.length) { showInfo('Közzététel előtti ellenőrzés', `<p>A közzététel előtt javítsd a következőket:</p><ul>${issues.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`); return; }
    store.saveDraft(flow); const published = store.publishFlow(flow); flow.version = published.version;
    $('#saveIndicator').textContent = `Közzétéve · v${published.version}`; $('#statusText').textContent = 'Az aktuális űrlap közzétéve'; toast('Az űrlap közzétéve.');
  }

  function outputHandles(n) {
    if (n.type === 'end') return [];
    if (n.type === 'page') return [{ id: 'questions', label: `Kérdések (${pageQuestions(n).length})`, kind: 'multi' }, { id: 'next', label: 'Tovább' }];
    if (n.type === 'question') {
      if (isChoice(n)) {
        const opts = questionAnswers(n).map(a => ({ id: `answer:${a.id}`, label: a.data.value || a.data.title || 'Válasz' }));
        opts.push({ id: 'addOption', label: '+ Új válasz', kind: 'add' });
        return opts;
      }
      return [{ id: 'next', label: 'Tovább' }];
    }
    if (n.type === 'condition') return [{ id: 'true', label: 'IGAZ' }, { id: 'false', label: 'HAMIS' }];
    return [{ id: 'next', label: 'Tovább' }];
  }
  function nodeBody(n) {
    const d = n.data;
    if (n.type === 'customer') return `<div>${esc(d.description || 'Ügyféladatok bekérése')}</div><div class="node-meta">${(d.fields || []).length} szerkeszthető adatmező</div>`;
    if (n.type === 'page') return `<div>${esc(d.description || 'Kérdéscsoport')}</div><div class="node-meta"><b>${pageQuestions(n).length}</b> kérdés jelenik meg ezen az oldalon</div>`;
    if (n.type === 'question') {
      const opts = questionAnswers(n);
      const choiceSummary = isChoice(n) ? opts.map(a => `<span class="node-option-chip">${esc(a.data.value || a.data.title)}${a.data.responseType && a.data.responseType !== 'none' ? ' ↳' : ''}</span>`).join('') : '';
      return `<div>${esc(d.prompt || 'A kérdés szövege nincs megadva.')}</div><div class="node-meta">${esc(FIELD[d.fieldType] || d.fieldType)} · ${d.required ? '<b class="required-star">★ Kötelező</b>' : 'Opcionális'}</div>${choiceSummary ? `<div class="node-option-list">${choiceSummary}</div>` : ''}${parentPage(n) ? `<div class="node-meta">Oldal: ${esc(parentPage(n).data.title)}</div>` : '<div class="node-meta">Nincs Oldal blokkhoz kapcsolva</div>'}`;
    }
    if (n.type === 'answer') return `<div>Válasz: <b>${esc(d.value || d.title)}</b></div><div class="node-meta">${esc(RESPONSE_FIELD[d.responseType || 'none'])}${d.responseRequired ? ' · kötelező kiegészítő adat' : ''}</div>`;
    if (n.type === 'condition') return `<div>${esc(questionTitle(d.questionId))} ${operatorLabel(d.operator)} ${esc(d.value || '…')}</div><span class="node-chip">${esc(d.logic || 'ÉS')}</span>`;
    if (n.type === 'action') return `<div>${esc(d.actionType === 'set_category' ? 'Kategória / címke' : 'Belső megjegyzés')}: <b>${esc(d.categoryName || 'Nincs megadva')}</b></div>`;
    if (n.type === 'review') return `<div>${esc(d.message || 'Szakmai felülvizsgálat szükséges.')}</div>`;
    if (n.type === 'end') return `<div>${esc(d.message || 'A folyamat befejeződött.')}</div>`;
    return '<div>A vevői igényfelmérés indítása.</div>';
  }
  function renderNodes() {
    nodesLayer.innerHTML = '';
    flow.nodes.forEach(n => {
      const el = document.createElement('div');
      el.className = `flow-node node-${n.type}${selectedIds.has(n.id) ? ' selected' : ''}`;
      el.dataset.id = n.id; el.style.left = `${n.x}px`; el.style.top = `${n.y}px`;
      const input = n.type === 'start' ? '' : '<span class="node-port input" title="Bemenet"></span>';
      const handles = outputHandles(n);
      const outputs = handles.length ? `<div class="node-outputs">${handles.map(h => `<button class="node-output ${h.kind === 'add' ? 'add-output' : ''}" data-node="${n.id}" data-handle="${esc(h.id)}" title="${esc(h.label)}"><i></i><span>${esc(h.label)}</span></button>`).join('')}</div>` : '';
      el.innerHTML = `${input}<div class="flow-node-head"><span class="flow-node-icon">${ICON[n.type] || '?'}</span><div class="node-heading-text"><div class="flow-node-type">${TYPE[n.type]}</div><div class="flow-node-title">${esc(n.data.title || TYPE[n.type])}${n.type === 'question' && n.data.required ? '<span class="required-star"> *</span>' : ''}</div></div><button class="node-open" title="Adatlap megnyitása">↗</button></div><div class="flow-node-body">${nodeBody(n)}</div>${outputs}`;
      el.addEventListener('click', e => {
        if (e.target.closest('.node-port') || e.target.closest('.node-output') || e.target.closest('.node-open')) return;
        selectNode(n.id, e.ctrlKey || e.metaKey || e.shiftKey);
      });
      el.addEventListener('dblclick', e => { if (e.target.closest('.node-port') || e.target.closest('.node-output')) return; e.preventDefault(); openNodeModal(n.id); });
      el.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); if (!selectedIds.has(n.id)) selectNode(n.id); openContext(n.id, e.clientX, e.clientY); });
      el.querySelector('.node-open').addEventListener('click', e => { e.stopPropagation(); openNodeModal(n.id); });
      el.querySelector('.flow-node-head').addEventListener('pointerdown', e => { if (e.button !== 0 || e.target.closest('button')) return; dragNodes(e, n.id); });
      el.querySelectorAll('.node-output').forEach(button => button.addEventListener('click', e => { e.stopPropagation(); startConnect(n.id, button.dataset.handle, button); }));
      el.querySelectorAll('.node-port.input').forEach(port => port.addEventListener('click', e => { e.stopPropagation(); finishConnect(n.id); }));
      nodesLayer.appendChild(el);
    });
  }
  function renderEdges() {
    edgesSvg.innerHTML = `<defs><marker id="edgeArrow" markerWidth="10" markerHeight="8" refX="8" refY="4" orient="auto"><path d="M0,0 L9,4 L0,8 z" fill="#91a0ad"></path></marker><marker id="edgeArrowActive" markerWidth="10" markerHeight="8" refX="8" refY="4" orient="auto"><path d="M0,0 L9,4 L0,8 z" fill="#c49b18"></path></marker></defs>`;
    flow.edges.forEach(edge => {
      const sourceEl = nodesLayer.querySelector(`[data-id="${CSS.escape(edge.source)}"]`);
      const targetEl = nodesLayer.querySelector(`[data-id="${CSS.escape(edge.target)}"]`);
      if (!sourceEl || !targetEl) return;
      let out = sourceEl.querySelector(`.node-output[data-handle="${CSS.escape(edge.sourceHandle)}"]`);
      if (!out && edge.sourceHandle === 'answers') out = sourceEl.querySelector('.node-output[data-handle="addOption"]');
      const input = targetEl.querySelector('.node-port.input');
      if (!out || !input) return;
      const sx = sourceEl.offsetLeft + out.offsetLeft + out.offsetWidth - 1;
      const sy = sourceEl.offsetTop + out.offsetTop + out.offsetHeight / 2;
      const tx = targetEl.offsetLeft + 1;
      const ty = targetEl.offsetTop + input.offsetTop + input.offsetHeight / 2;
      const dx = Math.max(50, Math.abs(tx - sx) * .46);
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', `M ${sx} ${sy} C ${sx + dx} ${sy}, ${tx - dx} ${ty}, ${tx} ${ty}`);
      path.setAttribute('class', `flow-edge${selectedEdge === edge.id ? ' selected' : ''}`);
      path.setAttribute('marker-end', selectedEdge === edge.id ? 'url(#edgeArrowActive)' : 'url(#edgeArrow)');
      path.addEventListener('click', e => { e.stopPropagation(); selectedEdge = edge.id; selectedIds.clear(); renderAll(); });
      edgesSvg.appendChild(path);
    });
  }

  function renderInspector() {
    const panel = $('#inspectorContent');
    const n = getNode(primarySelected());
    if (!n) {
      panel.innerHTML = `<div class="empty-inspector"><div>⌖</div><b>Nincs kijelölt blokk</b><p>Kattints egy blokkra, duplán kattintva vagy jobb gombbal nyisd meg az adatlapját.</p></div>`;
      return;
    }
    const d = n.data;
    let html = `<div class="inspector-type"><span class="flow-node-icon">${ICON[n.type]}</span><div><div class="inspector-kicker">${selectedIds.size > 1 ? `${selectedIds.size} kijelölt blokk` : 'Kiválasztott blokk'}</div><b>${TYPE[n.type]}</b></div></div>`;
    if (selectedIds.size === 1) {
      html += `<div class="field"><label for="quickTitle">Blokk megnevezése</label><input id="quickTitle" value="${esc(d.title || '')}"></div>`;
      if (n.type === 'question') {
        html += `<div class="field"><label for="quickPrompt">Kérdés szövege</label><textarea id="quickPrompt" rows="3">${esc(d.prompt || '')}</textarea></div><div class="field"><label for="quickField">Beviteli mező</label><select id="quickField">${Object.entries(FIELD).map(([v, l]) => `<option value="${v}" ${d.fieldType === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div><label class="required-setting"><input type="checkbox" id="quickRequired" ${d.required ? 'checked' : ''}><span><b>★ Kötelező kérdés</b><small>Ha be van kapcsolva, a vevő nem léphet tovább üresen.</small></span></label><div class="notice">Egy Oldal blokk „Kérdések” kimenetére több kérdést kapcsolva egy oldalon jelennek meg.</div>`;
      } else if (n.type === 'page') {
        html += `<div class="notice"><b>${pageQuestions(n).length} kérdés kapcsolódik ehhez az oldalhoz.</b><br>Ahány kérdésblokkot a „Kérdések” kimenetre kötsz, annyi kérdés jelenik meg a vevő egy oldalán.</div>`;
      } else if (n.type === 'customer') {
        html += `<div class="notice">${(d.fields || []).length} ügyféladat-mező. Az adatlapban minden mezőt átnevezhetsz, kötelezővé tehetsz vagy törölhetsz.</div>`;
      } else if (n.type === 'answer') {
        html += `<div class="field"><label for="quickAnswer">Válasz értéke</label><input id="quickAnswer" value="${esc(d.value || '')}"></div><div class="field"><label for="quickResponse">Kiegészítő mező</label><select id="quickResponse">${Object.entries(RESPONSE_FIELD).map(([v, l]) => `<option value="${v}" ${(d.responseType || 'none') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`;
      }
      html += `<button class="btn primary full-width" id="openSelectedModal">⌑ Részletes adatlap megnyitása</button>`;
    } else {
      html += `<p class="muted small-copy">Több blokk van kijelölve. Ctrl+C másolja, Ctrl+V beilleszti a kijelölt blokkokat a kapcsolataikkal együtt.</p>`;
    }
    html += `<div class="inspector-actions"><button class="btn danger" id="deleteSelected">Kijelöltek törlése</button></div>`;
    panel.innerHTML = html;
    const bindQuick = (selector, apply) => { const el = $(selector); if (!el) return; el.addEventListener('change', () => { pushHistory(); apply(el); changed(); renderNodes(); renderEdges(); }); };
    if (selectedIds.size === 1) {
      bindQuick('#quickTitle', el => { d.title = el.value; });
      bindQuick('#quickPrompt', el => { d.prompt = el.value; });
      bindQuick('#quickField', el => { d.fieldType = el.value; });
      bindQuick('#quickRequired', el => { d.required = el.checked; });
      bindQuick('#quickAnswer', el => { d.value = el.value; d.title = el.value; });
      bindQuick('#quickResponse', el => { d.responseType = el.value; });
      $('#openSelectedModal')?.addEventListener('click', () => openNodeModal(n.id));
    }
    $('#deleteSelected')?.addEventListener('click', deleteSelected);
  }

  function selectNode(id, additive = false) {
    if (!additive) selectedIds.clear();
    if (additive && selectedIds.has(id)) selectedIds.delete(id); else selectedIds.add(id);
    selectedEdge = null; closeContext();
    // Do not rebuild the node DOM here: a rebuild on the first click would cancel the browser's dblclick event.
    $$('.flow-node').forEach(el => el.classList.toggle('selected', selectedIds.has(el.dataset.id)));
    renderInspector(); updateStatus();
  }
  function questionTitle(id) { const q = getNode(id); return q ? (q.data.title || q.data.prompt) : 'Nincs kiválasztva kérdés'; }
  function operatorLabel(v) { return ({ equals: '=', not_equals: '≠', contains: 'tartalmazza', is_empty: 'üres', greater_than: '>' })[v] || '='; }

  function addNode(type) {
    const selected = getNode(primarySelected());
    pushHistory();
    const x = (viewport.clientWidth / 2 - panX) / zoom - 130;
    const y = (viewport.clientHeight / 2 - panY) / zoom - 65;
    let n = makeNode(type, Math.max(50, x), Math.max(50, y));
    if (type === 'question' && selected?.type === 'page') {
      const count = pageQuestions(selected).length;
      n.x = selected.x + 390; n.y = selected.y + 35 + count * 155;
      flow.nodes.push(n); flow.edges.push({ id: uid('edge'), source: selected.id, sourceHandle: 'questions', target: n.id });
    } else if (type === 'answer' && selected?.type === 'question') {
      if (!isChoice(selected)) selected.data.fieldType = 'radio';
      const count = questionAnswers(selected).length;
      n.x = selected.x + 390; n.y = selected.y + count * 145;
      n.data.title = `Új válasz ${count + 1}`; n.data.value = `Új válasz ${count + 1}`;
      flow.nodes.push(n); flow.edges.push({ id: uid('edge'), source: selected.id, sourceHandle: `answer:${n.id}`, target: n.id });
    } else {
      flow.nodes.push(n);
      if (type === 'customer' && !n.data.fields) n.data.fields = defaultCustomerFields();
    }
    selectedIds = new Set([n.id]); selectedEdge = null; changed(); renderAll(); toast(`${TYPE[type]} blokk hozzáadva.`);
    if (type === 'question' || type === 'customer' || type === 'page') openNodeModal(n.id);
  }
  function addAnswerToQuestion(question, config = {}) {
    const n = makeNode('answer', question.x + 410, question.y + questionAnswers(question).length * 145, {
      title: config.value || 'Új válasz', value: config.value || 'Új válasz', ...config
    });
    flow.nodes.push(n);
    flow.edges.push({ id: uid('edge'), source: question.id, sourceHandle: `answer:${n.id}`, target: n.id });
    return n;
  }

  function changeNodeType(id, type) {
    const n = getNode(id); if (!n || !TYPE[type] || n.type === type) return;
    pushHistory(); const old = n.data; n.type = type; n.data = { ...defaults(type), title: old.title || TYPE[type] };
    if (type === 'answer') { n.data.value = old.value || old.title || 'Új válasz'; n.data.responseType = old.responseType || 'none'; }
    if (type === 'question') Object.assign(n.data, { prompt: old.prompt || old.title || 'Új kérdés', fieldType: old.fieldType || 'select', required: !!old.required });
    if (type === 'customer') n.data.fields = old.fields || defaultCustomerFields();
    if (type === 'page') n.data.description = old.description || '';
    flow.edges = flow.edges.filter(e => e.source !== id && e.target !== id);
    changed(); renderAll(); toast(`Blokk típusa: ${TYPE[type]}`);
  }
  function deleteNode(id, confirmDelete = true) {
    const n = getNode(id); if (!n) return;
    if (confirmDelete && !window.confirm(`Biztosan törlöd ezt a blokkot: „${n.data.title || TYPE[n.type]}”?`)) return;
    pushHistory(); flow.nodes = flow.nodes.filter(x => x.id !== id); flow.edges = flow.edges.filter(e => e.source !== id && e.target !== id);
    selectedIds.delete(id); if (selectedEdge && !flow.edges.some(e => e.id === selectedEdge)) selectedEdge = null;
    closeContext(); changed(); renderAll(); toast('Blokk törölve.');
  }
  function deleteSelected() {
    const ids = [...selectedIds]; if (!ids.length) return;
    if (!window.confirm(`${ids.length} kijelölt blokk törlése?`)) return;
    pushHistory(); flow.nodes = flow.nodes.filter(n => !selectedIds.has(n.id)); flow.edges = flow.edges.filter(e => !selectedIds.has(e.source) && !selectedIds.has(e.target));
    selectedIds.clear(); selectedEdge = null; changed(); renderAll(); toast('Kijelölt blokkok törölve.');
  }
  function startConnect(id, handle, button) {
    if (connecting) { connecting = null; renderAll(); return; }
    connecting = { source: id, handle }; button.classList.add('connecting'); $('#connectToast').classList.add('show'); toast('Most kattints a célblokk bal oldali bemenetére.');
  }
  function finishConnect(targetId) {
    if (!connecting) return;
    const source = getNode(connecting.source), target = getNode(targetId), handle = connecting.handle;
    if (!source || !target || source.id === target.id) { toast('Ehhez a blokkhoz nem hozható létre kapcsolat.'); connecting = null; renderAll(); return; }
    let finalHandle = handle;
    if (source.type === 'page' && handle === 'questions') {
      if (target.type !== 'question') { toast('Az Oldal „Kérdések” kimenetére csak Kérdésblokk köthető.'); return; }
    } else if (source.type === 'question' && (handle === 'addOption' || handle.startsWith('answer:'))) {
      if (target.type !== 'answer') { toast('A kérdés válaszkimenetére Válaszblokkot köss.'); return; }
      finalHandle = `answer:${target.id}`;
    } else if (source.type === 'customer' && target.type === 'customer') {
      toast('Ügyféladatok blokk után más típusú blokk következzen.'); return;
    }
    pushHistory();
    if (handle !== 'questions' && !(source.type === 'question' && handle === 'addOption')) flow.edges = flow.edges.filter(e => !(e.source === source.id && e.sourceHandle === finalHandle));
    flow.edges = flow.edges.filter(e => !(e.source === source.id && e.sourceHandle === finalHandle && e.target === target.id));
    flow.edges.push({ id: uid('edge'), source: source.id, sourceHandle: finalHandle, target: target.id });
    connecting = null; changed(); renderAll(); toast('Kapcsolat létrehozva.');
  }

  function dragNodes(event, grabbedId) {
    if (event.button !== 0) return;
    event.preventDefault();
    if (!selectedIds.has(grabbedId)) selectNode(grabbedId, false);
    const ids = [...selectedIds]; const starts = new Map(ids.map(id => { const n = getNode(id); return [id, { x: n.x, y: n.y }]; }));
    const startX = event.clientX, startY = event.clientY; let moved = false, historySaved = false;
    function move(ev) {
      const dx = (ev.clientX - startX) / zoom, dy = (ev.clientY - startY) / zoom;
      if (!moved && Math.abs(dx) + Math.abs(dy) > 1.5) { moved = true; if (!historySaved) { pushHistory(); historySaved = true; } }
      if (!moved) return;
      ids.forEach(id => { const n = getNode(id), start = starts.get(id); if (!n) return; n.x = Math.max(0, start.x + dx); n.y = Math.max(0, start.y + dy); const el = nodesLayer.querySelector(`[data-id="${CSS.escape(id)}"]`); if (el) { el.style.left = `${n.x}px`; el.style.top = `${n.y}px`; } });
      renderEdges();
    }
    function up() { document.removeEventListener('pointermove', move); if (moved) changed(); }
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', up, { once: true });
  }

  function applyTransform() { world.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`; $('#zoomLabel').textContent = `${Math.round(zoom * 100)}%`; renderEdges(); }
  function zoomAt(clientX, clientY, factor) {
    const rect = viewport.getBoundingClientRect(); const px = clientX - rect.left, py = clientY - rect.top;
    const worldX = (px - panX) / zoom, worldY = (py - panY) / zoom;
    const next = Math.max(.3, Math.min(2.2, zoom * factor));
    panX = px - worldX * next; panY = py - worldY * next; zoom = next; applyTransform();
  }
  function zoomBy(factor) { const r = viewport.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, factor); }
  function fitCanvas() {
    if (!flow.nodes.length) return;
    const minX = Math.min(...flow.nodes.map(n => n.x)), minY = Math.min(...flow.nodes.map(n => n.y));
    const maxX = Math.max(...flow.nodes.map(n => n.x + 290)), maxY = Math.max(...flow.nodes.map(n => n.y + 170));
    const pad = 70; zoom = Math.max(.3, Math.min(1.25, Math.min((viewport.clientWidth - pad * 2) / (maxX - minX), (viewport.clientHeight - pad * 2) / (maxY - minY))));
    panX = (viewport.clientWidth - (maxX - minX) * zoom) / 2 - minX * zoom;
    panY = (viewport.clientHeight - (maxY - minY) * zoom) / 2 - minY * zoom; applyTransform();
  }
  function undo() { if (!history.length) return; future.push(snapshot()); flow = JSON.parse(history.pop()); selectedIds.clear(); selectedEdge = null; changed(); renderAll(); }
  function redo() { if (!future.length) return; history.push(snapshot()); flow = JSON.parse(future.pop()); selectedIds.clear(); selectedEdge = null; changed(); renderAll(); }

  function renderAll() {
    $('#flowName').value = flow.name || 'Új kérdőív'; renderNodes(); renderEdges(); renderInspector(); updateStatus(); applyTransform();
    $('#connectToast').classList.toggle('show', !!connecting);
  }
  function updateStatus() {
    $('#nodeCount').textContent = `${flow.nodes.length} blokk`;
    $('#edgeCount').textContent = `${flow.edges.length} kapcsolat`;
    const p = getNode(primarySelected());
    $('#pageQuestionCount').textContent = p?.type === 'page' ? `${pageQuestions(p).length} kérdés ezen az oldalon` : `${flow.nodes.filter(n => n.type === 'page').length} oldal`;
  }

  function openContext(id, x, y) {
    contextNodeId = id; const n = getNode(id); $('#contextType').value = n.type;
    const menu = $('#contextMenu'); menu.classList.add('open');
    const w = 250, h = 235; menu.style.left = `${Math.max(8, Math.min(x, window.innerWidth - w - 8))}px`; menu.style.top = `${Math.max(8, Math.min(y, window.innerHeight - h - 8))}px`;
  }
  function closeContext() { contextNodeId = null; $('#contextMenu').classList.remove('open'); }

  function customerFieldRow(f = {}) {
    const types = { text: 'Szöveg', email: 'E-mail', tel: 'Telefonszám', number: 'Szám', textarea: 'Hosszú szöveg', date: 'Dátum' };
    return `<div class="customer-field-row" data-id="${esc(f.id || '')}"><div class="field-grid"><div class="field"><label>Mező felirata</label><input data-prop="label" value="${esc(f.label || '')}" placeholder="Például: Kapcsolattartó"></div><div class="field"><label>Azonosító (belső)</label><input data-prop="key" value="${esc(f.key || '')}" placeholder="kapcsolattarto"></div><div class="field"><label>Mező típusa</label><select data-prop="fieldType">${Object.entries(types).map(([v, l]) => `<option value="${v}" ${f.fieldType === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div><div class="field"><label>Helykitöltő szöveg</label><input data-prop="placeholder" value="${esc(f.placeholder || '')}" placeholder="Segítő szöveg"></div></div><label class="checkbox-row"><input data-prop="required" type="checkbox" ${f.required ? 'checked' : ''}> Kötelező mező <span class="required-star">★</span></label><button type="button" class="btn danger small remove-row">Mező törlése</button></div>`;
  }
  function answerConfigRow(a = {}) {
    return `<div class="answer-config-row" data-id="${esc(a.id || '')}"><div class="field-grid answer-grid"><div class="field"><label>Válasz szövege</label><input data-prop="value" value="${esc(a.data?.value || a.value || '')}" placeholder="Igen"></div><div class="field"><label>Választás utáni kiegészítő mező</label><select data-prop="responseType">${Object.entries(RESPONSE_FIELD).map(([v, l]) => `<option value="${v}" ${(a.data?.responseType || a.responseType || 'none') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div><div class="field"><label>Kiegészítő mező felirata</label><input data-prop="responseLabel" value="${esc(a.data?.responseLabel || a.responseLabel || 'Kiegészítő adat')}" placeholder="Milyen színt szeretne?"></div><div class="field"><label>Helykitöltő szöveg</label><input data-prop="responsePlaceholder" value="${esc(a.data?.responsePlaceholder || a.responsePlaceholder || 'Írja ide a választ…')}" placeholder="Írja ide a választ…"></div></div><label class="checkbox-row"><input data-prop="responseRequired" type="checkbox" ${(a.data?.responseRequired || a.responseRequired) ? 'checked' : ''}> A kiegészítő mező is kötelező legyen</label><button type="button" class="btn danger small remove-row">Válasz törlése</button></div>`;
  }

  function openNodeModal(id) {
    const n = getNode(id); if (!n) return; editingNodeId = id;
    $('#nodeModalTitle').textContent = `${TYPE[n.type]} – ${n.data.title || 'Új blokk'}`;
    const d = n.data; let html = `<div class="node-definition"><b>Mit csinál ez a blokk?</b><p>${esc(definitionFor(n.type))}</p><small>Blokkazonosító: ${esc(n.id)}</small></div>`;
    if (n.type === 'question') {
      const opts = questionAnswers(n);
      html += `<div class="field"><label>Blokk megnevezése</label><input id="mTitle" value="${esc(d.title || '')}"></div><div class="field"><label>A vevőnek megjelenő kérdés</label><textarea id="mPrompt" rows="3">${esc(d.prompt || '')}</textarea></div><div class="field"><label>Kiegészítő magyarázat</label><textarea id="mHelp" rows="2">${esc(d.help || '')}</textarea></div><div class="field"><label>Beviteli mező típusa</label><select id="mFieldType">${Object.entries(FIELD).map(([v, l]) => `<option value="${v}" ${d.fieldType === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div><label class="required-setting"><input id="mRequired" type="checkbox" ${d.required ? 'checked' : ''}><span><b>★ Kötelező kérdés</b><small>Bekapcsolva a vevő nem léphet tovább üres válasszal. Kikapcsolva kihagyható.</small></span></label>`;
      html += `<div class="inspector-section-title">Válaszlehetőségek / kimenetek</div><p class="modal-help">Minden válasz egy külön Válaszblokk a vásznon. A „Egyéb” válaszhoz például adhatsz kiegészítő szövegmezőt. A blokkok a kérdés jobb oldalán külön kimenetként jelennek meg.</p><div id="modalAnswerRows">${opts.map(a => answerConfigRow(a)).join('')}</div><button type="button" class="btn soft" id="modalAddAnswer">＋ Válaszlehetőség hozzáadása</button>`;
      html += `<div class="notice">Oldalankénti megjelenítés: kösd ezt a kérdést egy Oldal blokk „Kérdések” kimenetére. Az ugyanahhoz az oldalhoz kapcsolt valamennyi kérdés egy képernyőn lesz.</div>`;
    } else if (n.type === 'answer') {
      html += `<div class="field"><label>Blokk megnevezése</label><input id="mTitle" value="${esc(d.title || '')}"></div><div class="field"><label>Válasz szövege</label><input id="mValue" value="${esc(d.value || '')}"></div><div class="field"><label>Választás után megjelenő mező</label><select id="mResponseType">${Object.entries(RESPONSE_FIELD).map(([v, l]) => `<option value="${v}" ${(d.responseType || 'none') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div><div class="field"><label>Kiegészítő mező felirata</label><input id="mResponseLabel" value="${esc(d.responseLabel || '')}"></div><div class="field"><label>Helykitöltő szöveg</label><input id="mResponsePlaceholder" value="${esc(d.responsePlaceholder || '')}"></div><label class="checkbox-row"><input id="mResponseRequired" type="checkbox" ${d.responseRequired ? 'checked' : ''}> A kiegészítő mező kitöltése kötelező legyen</label><div class="notice">Ez a Válaszblokk a hozzá kapcsolt Kérdésblokk egyik válaszlehetősége. A blokk saját kimenetével külön folytatási ágat is építhetsz.</div>`;
    } else if (n.type === 'customer') {
      html += `<div class="field"><label>Blokk megnevezése</label><input id="mTitle" value="${esc(d.title || '')}"></div><div class="field"><label>Bevezető szöveg</label><textarea id="mDescription" rows="2">${esc(d.description || '')}</textarea></div><div class="inspector-section-title">Ügyféladat-mezők</div><p class="modal-help">Ezek a mezők jelennek meg a vevőnél. Bármelyiket átnevezheted, törölheted vagy új mezőt adhatsz hozzá.</p><div id="modalCustomerFields">${(d.fields || []).map(customerFieldRow).join('')}</div><button type="button" class="btn soft" id="modalAddCustomerField">＋ Új ügyféladat-mező</button>`;
    } else if (n.type === 'page') {
      const qs = pageQuestions(n);
      html += `<div class="field"><label>Oldal megnevezése</label><input id="mTitle" value="${esc(d.title || '')}"></div><div class="field"><label>Bevezető szöveg</label><textarea id="mDescription" rows="2">${esc(d.description || '')}</textarea></div><div class="page-question-list"><b>Az oldal kérdései (${qs.length})</b>${qs.map(q => `<div>• ${esc(q.data.prompt || q.data.title)}</div>`).join('') || '<span class="muted">Még nincs kérdés ehhez az oldalhoz.</span>'}</div><div class="notice">Az Oldal blokk „Kérdések” kimenetére tetszőleges számú Kérdésblokk köthető. A vevő mindegyiket ezen az oldalon látja, és csak az oldal alján lévő Tovább gombbal lép a következő oldalra.</div>`;
    } else if (n.type === 'condition') {
      html += `<div class="field"><label>Blokk megnevezése</label><input id="mTitle" value="${esc(d.title || '')}"></div><div class="field"><label>Melyik kérdés válaszát vizsgálja?</label><select id="mConditionQuestion"><option value="">Válassz kérdést…</option>${flow.nodes.filter(x => x.type === 'question').map(q => `<option value="${q.id}" ${d.questionId === q.id ? 'selected' : ''}>${esc(q.data.title || q.data.prompt)}</option>`).join('')}</select></div><div class="field"><label>Feltétel</label><select id="mOperator">${[['equals','Egyenlő'],['not_equals','Nem egyenlő'],['contains','Tartalmazza'],['is_empty','Üres'],['greater_than','Nagyobb mint']].map(([v,l]) => `<option value="${v}" ${d.operator === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div><div class="field"><label>Összehasonlítandó érték</label><input id="mConditionValue" value="${esc(d.value || '')}"></div><div class="notice">A blokk IGAZ és HAMIS kimenetére külön folyamatágakat köthetsz.</div>`;
    } else if (n.type === 'action') {
      html += `<div class="field"><label>Blokk megnevezése</label><input id="mTitle" value="${esc(d.title || '')}"></div><div class="field"><label>Művelet típusa</label><select id="mActionType"><option value="set_category" ${d.actionType === 'set_category' ? 'selected' : ''}>Kategória / címke beállítása</option><option value="add_note" ${d.actionType === 'add_note' ? 'selected' : ''}>Belső megjegyzés hozzáadása</option></select></div><div class="field"><label>Kategória vagy megjegyzés</label><input id="mActionValue" value="${esc(d.categoryName || '')}"></div>`;
    } else if (n.type === 'review') {
      html += `<div class="field"><label>Blokk megnevezése</label><input id="mTitle" value="${esc(d.title || '')}"></div><div class="field"><label>Felülvizsgálati üzenet</label><textarea id="mMessage" rows="3">${esc(d.message || '')}</textarea></div>`;
    } else if (n.type === 'end') {
      html += `<div class="field"><label>Blokk megnevezése</label><input id="mTitle" value="${esc(d.title || '')}"></div><div class="field"><label>Befejező üzenet</label><textarea id="mMessage" rows="3">${esc(d.message || '')}</textarea></div>`;
    } else {
      html += `<div class="field"><label>Blokk megnevezése</label><input id="mTitle" value="${esc(d.title || '')}"></div><div class="notice">A folyamat belépési pontja. A következő blokk a „Tovább” kimenetre köthető.</div>`;
    }
    $('#nodeModalBody').innerHTML = html;
    $('#nodeModal').classList.add('open');
    $('#nodeModalDelete').style.display = n.type === 'start' ? 'none' : 'inline-flex';
    if (n.type === 'question') {
      $('#modalAddAnswer').addEventListener('click', () => { $('#modalAnswerRows').insertAdjacentHTML('beforeend', answerConfigRow({ value: `Új válasz ${$('#modalAnswerRows').children.length + 1}`, responseType: 'none' })); bindRemoveRows(); });
      bindRemoveRows();
    }
    if (n.type === 'customer') {
      $('#modalAddCustomerField').addEventListener('click', () => { const idx = $('#modalCustomerFields').children.length + 1; $('#modalCustomerFields').insertAdjacentHTML('beforeend', customerFieldRow({ id: '', key: `field_${idx}`, label: `Új mező ${idx}`, fieldType: 'text', required: false, placeholder: '' })); bindRemoveRows(); });
      bindRemoveRows();
    }
  }
  function bindRemoveRows() { $$('.remove-row').forEach(btn => { if (btn.dataset.bound) return; btn.dataset.bound = '1'; btn.addEventListener('click', () => btn.closest('.customer-field-row,.answer-config-row').remove()); }); }
  function definitionFor(type) {
    return ({
      start: 'A kérdőív belépési pontja. Innen indul a vevői folyamat.',
      customer: 'Szerkeszthető ügyféladatlap. A mezőket te hozhatod létre, nevezheted át, törölheted, és megadhatod, melyek kötelezőek.',
      page: 'Egy vevői oldal / kérdéscsoport. A „Kérdések” kimenetre kötött összes Kérdésblokk egyszerre jelenik meg, majd a Tovább gombbal lép a következő oldalra.',
      question: 'Egy vevőnek feltett kérdés. Beállíthatod a kérdés szövegét, mezőtípusát és kötelezőségét. A válaszlehetőségek külön Válaszblokkokként jelennek meg kimenetként.',
      answer: 'Egy válaszlehetőség. A kiválasztása után opcionálisan további beviteli mezőt jeleníthet meg, például az „Egyéb” választásnál.',
      condition: 'Megvizsgál egy korábbi kérdésre adott választ, majd IGAZ vagy HAMIS kimeneten folytatja a folyamatot.',
      action: 'Belső műveletet rögzít, például kategóriacímkét vagy értékesítési megjegyzést.',
      review: 'Jelzi, hogy a válaszok emberi vagy műszaki felülvizsgálatot igényelnek.',
      end: 'Lezárja a vevői folyamatot, és megjeleníti a befejező üzenetet.'
    })[type] || 'Folyamatelem.';
  }
  function saveNodeModal() {
    const n = getNode(editingNodeId); if (!n) return; const d = n.data;
    pushHistory();
    const val = id => $(id)?.value ?? '';
    if ($('#mTitle')) d.title = val('#mTitle').trim() || TYPE[n.type];
    if (n.type === 'question') {
      d.prompt = val('#mPrompt').trim(); d.help = val('#mHelp').trim(); d.fieldType = val('#mFieldType'); d.required = $('#mRequired').checked;
      const rows = $$('.answer-config-row'); const kept = [];
      rows.forEach((row, i) => {
        const id = row.dataset.id; const data = {
          value: row.querySelector('[data-prop="value"]').value.trim() || `Válasz ${i + 1}`,
          responseType: row.querySelector('[data-prop="responseType"]').value,
          responseLabel: row.querySelector('[data-prop="responseLabel"]').value.trim() || 'Kiegészítő adat',
          responsePlaceholder: row.querySelector('[data-prop="responsePlaceholder"]').value.trim() || 'Írja ide a választ…',
          responseRequired: row.querySelector('[data-prop="responseRequired"]').checked
        };
        let answer = id ? getNode(id) : null;
        if (!answer) answer = addAnswerToQuestion(n, data); else Object.assign(answer.data, data, { title: data.value });
        if (answer) { answer.data.title = data.value; kept.push(answer.id); }
      });
      const previous = questionAnswers(n).map(a => a.id);
      const removed = previous.filter(id => !kept.includes(id));
      if (removed.length) { flow.nodes = flow.nodes.filter(x => !removed.includes(x.id)); flow.edges = flow.edges.filter(e => !removed.includes(e.source) && !removed.includes(e.target)); }
    } else if (n.type === 'answer') {
      d.value = val('#mValue').trim(); d.title = d.value || d.title; d.responseType = val('#mResponseType');
      d.responseLabel = val('#mResponseLabel').trim(); d.responsePlaceholder = val('#mResponsePlaceholder').trim(); d.responseRequired = $('#mResponseRequired').checked;
    } else if (n.type === 'customer') {
      d.description = val('#mDescription').trim(); d.fields = $$('.customer-field-row').map((row, i) => ({
        id: row.dataset.id || uid('field'), key: row.querySelector('[data-prop="key"]').value.trim() || `field_${i + 1}`,
        label: row.querySelector('[data-prop="label"]').value.trim() || `Mező ${i + 1}`,
        fieldType: row.querySelector('[data-prop="fieldType"]').value,
        placeholder: row.querySelector('[data-prop="placeholder"]').value.trim(), required: row.querySelector('[data-prop="required"]').checked
      }));
    } else if (n.type === 'page') d.description = val('#mDescription').trim();
    else if (n.type === 'condition') { d.questionId = val('#mConditionQuestion'); d.operator = val('#mOperator'); d.value = val('#mConditionValue'); }
    else if (n.type === 'action') { d.actionType = val('#mActionType'); d.categoryName = val('#mActionValue'); }
    else if (n.type === 'review' || n.type === 'end') d.message = val('#mMessage');
    changed(); closeNodeModal(); renderAll(); toast('Blokkadatok mentve.');
  }
  function closeNodeModal() { $('#nodeModal').classList.remove('open'); editingNodeId = null; }

  function validate() {
    const issues = []; const starts = flow.nodes.filter(n => n.type === 'start');
    if (starts.length !== 1) issues.push('Pontosan egy Kezdés blokk legyen.');
    flow.edges.forEach(e => { if (!getNode(e.source) || !getNode(e.target)) issues.push('Van olyan kapcsolat, amely hiányzó blokkra mutat.'); });
    flow.nodes.forEach(n => {
      if (n.type === 'start' && !edgesFrom(n.id, 'next').length) issues.push(`A „${n.data.title}” blokk nincs összekötve.`);
      if (n.type === 'customer' && !edgesFrom(n.id, 'next').length) issues.push(`Az „${n.data.title}” blokk után nincs következő lépés.`);
      if (n.type === 'page') {
        const qs = pageQuestions(n);
        if (!qs.length) issues.push(`A „${n.data.title}” oldalhoz nincs kérdés kapcsolva.`);
        const hasAnswerRoute = qs.some(q => questionAnswers(q).some(a => edgesFrom(a.id, 'next').length));
        if (!edgesFrom(n.id, 'next').length && !hasAnswerRoute) issues.push(`A „${n.data.title}” oldal után nincs következő oldal vagy befejezés.`);
      }
      if (n.type === 'question') {
        if (!n.data.prompt?.trim()) issues.push(`A „${n.data.title}” kérdés szövege hiányzik.`);
        if (!parentPage(n)) issues.push(`A „${n.data.title}” kérdés nincs Oldal blokkhoz kapcsolva.`);
        if (isChoice(n) && !questionAnswers(n).length) issues.push(`A „${n.data.title}” kérdéshez nincs válaszblokk.`);
      }
      if (n.type === 'answer' && !flow.edges.some(e => e.target === n.id && getNode(e.source)?.type === 'question')) issues.push(`A „${n.data.title}” válaszblokk nincs kérdéshez kapcsolva.`);
      if (n.type === 'condition' && (!edgesFrom(n.id, 'true').length || !edgesFrom(n.id, 'false').length)) issues.push(`A „${n.data.title}” feltétel IGAZ és HAMIS kimenetét is kösd be.`);
      if (['action', 'review'].includes(n.type) && !edgesFrom(n.id, 'next').length) issues.push(`A „${n.data.title}” blokk után nincs folytatás.`);
    });
    return [...new Set(issues)];
  }
  function showInfo(title, html) { $('#modalTitle').textContent = title; $('#modalBody').innerHTML = html; $('#infoModal').classList.add('open'); }

  function copySelection() {
    const ids = new Set(selectedIds); if (!ids.size) return;
    clipboard = { nodes: flow.nodes.filter(n => ids.has(n.id)).map(clone), edges: flow.edges.filter(e => ids.has(e.source) && ids.has(e.target)).map(clone) };
    toast(`${clipboard.nodes.length} blokk másolva.`);
  }
  function pasteSelection() {
    if (!clipboard?.nodes?.length) return;
    pushHistory(); const map = new Map();
    const copies = clipboard.nodes.map(n => { const c = clone(n), old = c.id; c.id = uid('block'); c.x += 55; c.y += 55; map.set(old, c.id); if (c.type === 'customer') c.data.fields = (c.data.fields || []).map(f => ({ ...f, id: uid('field') })); return c; });
    const newEdges = clipboard.edges.map(e => ({ ...clone(e), id: uid('edge'), source: map.get(e.source), target: map.get(e.target), sourceHandle: e.sourceHandle?.startsWith('answer:') ? `answer:${map.get(e.sourceHandle.slice(7)) || e.sourceHandle.slice(7)}` : e.sourceHandle }));
    copies.forEach(n => flow.nodes.push(n)); newEdges.forEach(e => flow.edges.push(e));
    copies.forEach(n => { if (n.type === 'condition' && map.has(n.data.questionId)) n.data.questionId = map.get(n.data.questionId); });
    selectedIds = new Set(copies.map(n => n.id)); selectedEdge = null; changed(); renderAll(); toast('Blokkok beillesztve.');
  }

  // Palette and toolbar
  $$('[data-add]').forEach(button => button.addEventListener('click', () => addNode(button.dataset.add)));
  $('#flowName').addEventListener('change', e => { pushHistory(); flow.name = e.target.value; changed(); });
  $('#draftSaveBtn').addEventListener('click', saveDraft); $('#publishBtn').addEventListener('click', publish);
  $('#previewBtn').addEventListener('click', () => { store.saveDraft(flow); window.open('customer-form.html?mode=draft', '_blank'); });
  $('#validateBtn').addEventListener('click', () => { const p = validate(); showInfo('Folyamatellenőrzés', p.length ? `<p>${p.length} ellenőrzési észrevétel:</p><ul>${p.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="success-text">✓ A folyamat alapvető szerkezete rendben van.</p>'); });
  $('#fitBtn').addEventListener('click', fitCanvas); $('#zoomIn').addEventListener('click', () => zoomBy(1.12)); $('#zoomOut').addEventListener('click', () => zoomBy(.89));
  $('#undoBtn').addEventListener('click', undo); $('#redoBtn').addEventListener('click', redo);
  $('#exportBtn').addEventListener('click', () => { const blob = new Blob([JSON.stringify(flow, null, 2)], { type: 'application/json' }), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'emika_folyamat.json'; a.click(); URL.revokeObjectURL(a.href); });
  $('#importBtn').addEventListener('click', () => $('#importFile').click());
  $('#importFile').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; try { const data = store.migrateLegacyFlow(JSON.parse(await f.text())); if (!Array.isArray(data.nodes) || !Array.isArray(data.edges)) throw new Error('Nem megfelelő folyamatfájl.'); pushHistory(); flow = data; selectedIds.clear(); changed(); renderAll(); toast('Folyamat importálva.'); } catch (err) { toast('Importálási hiba: ' + err.message); } e.target.value = ''; });

  // Right-click menu
  $('#contextOpen').addEventListener('click', () => { const id = contextNodeId; closeContext(); openNodeModal(id); });
  $('#contextType').addEventListener('change', e => { if (contextNodeId) { const id = contextNodeId; closeContext(); changeNodeType(id, e.target.value); } });
  $('#contextDelete').addEventListener('click', () => { const id = contextNodeId; closeContext(); deleteNode(id); });
  document.addEventListener('pointerdown', e => { if (!e.target.closest('#contextMenu')) closeContext(); });

  // Modal controls
  $('#nodeModalClose').addEventListener('click', closeNodeModal); $('#nodeModalCancel').addEventListener('click', closeNodeModal); $('#nodeModalSave').addEventListener('click', saveNodeModal);
  $('#nodeModalDelete').addEventListener('click', () => { const id = editingNodeId; closeNodeModal(); deleteNode(id); });
  $('#nodeModal').addEventListener('click', e => { if (e.target === $('#nodeModal')) closeNodeModal(); });
  $('#modalClose').addEventListener('click', () => $('#infoModal').classList.remove('open')); $('#modalOk').addEventListener('click', () => $('#infoModal').classList.remove('open'));

  // Inspector collapse button and the panel edge toggle.
  const toggleInspector = () => { const collapsed = builderLayout.classList.toggle('inspector-collapsed'); $('#inspectorToggle').textContent = collapsed ? '‹' : '›'; $('#inspectorCollapse').textContent = collapsed ? '‹' : '›'; };
  $('#inspectorToggle').addEventListener('click', toggleInspector); $('#inspectorCollapse').addEventListener('click', toggleInspector);

  // Canvas panning: drag empty background. Wheel zoom is anchored under the pointer.
  viewport.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('.flow-node') || e.target.closest('.flow-edge') || e.target.closest('button')) return;
    isPanning = true; viewport.classList.add('panning'); const sx = e.clientX, sy = e.clientY, ox = panX, oy = panY;
    function move(ev) { panX = ox + ev.clientX - sx; panY = oy + ev.clientY - sy; applyTransform(); }
    function up() { isPanning = false; viewport.classList.remove('panning'); document.removeEventListener('pointermove', move); }
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', up, { once: true });
  });
  viewport.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.1 : .9); }, { passive: false });
  document.addEventListener('click', e => {
    if (e.target === viewport || e.target === world || e.target === nodesLayer || e.target === edgesSvg) {
      if (connecting) { connecting = null; renderAll(); }
      else { selectedIds.clear(); selectedEdge = null; renderNodes(); renderEdges(); renderInspector(); updateStatus(); }
    }
  });

  // Keyboard editing shortcuts. Text inputs retain native Ctrl+A/C/V behavior.
  document.addEventListener('keydown', e => {
    const typing = e.target.matches('input, textarea, select, [contenteditable="true"]');
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); saveDraft(); return; }
    if (typing) return;
    if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undo(); return; }
    if (mod && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) { e.preventDefault(); redo(); return; }
    if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); selectedIds = new Set(flow.nodes.map(n => n.id)); selectedEdge = null; renderAll(); return; }
    if (mod && e.key.toLowerCase() === 'c') { e.preventDefault(); copySelection(); return; }
    if (mod && e.key.toLowerCase() === 'v') { e.preventDefault(); pasteSelection(); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && (selectedIds.size || selectedEdge)) {
      e.preventDefault(); if (selectedEdge) { pushHistory(); flow.edges = flow.edges.filter(x => x.id !== selectedEdge); selectedEdge = null; changed(); renderAll(); } else deleteSelected(); return;
    }
    if (e.key === 'Escape') { connecting = null; closeContext(); closeNodeModal(); renderAll(); }
  });

  window.addEventListener('resize', renderEdges);
  // Convert v0.01/v0.02 data to the editable page/customer model before rendering.
  flow = store.migrateLegacyFlow(store.getDraft());
  world.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
  renderAll();
  setTimeout(fitCanvas, 80);
})();
