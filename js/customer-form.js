(function () {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const store = window.EmikaStore;
  const params = new URLSearchParams(location.search);
  const useDraft = params.get('mode') === 'draft';
  const flow = store.migrateLegacyFlow(useDraft ? store.getDraft() : (store.getPublished() || store.getDraft()));
  let customer = {}, customerFields = [], answers = {}, notes = [], pageHistory = [], stepCount = 0, finished = false;
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const getNode = id => flow.nodes.find(n => n.id === id);
  const edgesFrom = (id, handle) => flow.edges.filter(e => e.source === id && e.sourceHandle === handle);
  const firstEdge = (id, handle) => edgesFrom(id, handle)[0] || null;
  const pageQuestions = p => edgesFrom(p.id, 'questions').map(e => getNode(e.target)).filter(n => n?.type === 'question');
  const connectedAnswers = q => flow.edges.filter(e => e.source === q.id && (e.sourceHandle === 'answers' || e.sourceHandle?.startsWith('answer:'))).map(e => getNode(e.target)).filter(n => n?.type === 'answer');
  const fieldLabel = f => f.label || f.key || 'Adat';
  function header(stepLabel, progress) {
    return `<div class="customer-card-head"><strong>${esc(flow.name || 'Porfestési ajánlatkérés')}</strong><span class="badge info">${esc(stepLabel)}</span></div><div class="progress-track"><span style="width:${Math.max(4, Math.min(100, progress))}%"></span></div>`;
  }
  function fieldControl(field, id) {
    const type = field.fieldType || 'text';
    const placeholder = esc(field.placeholder || '');
    if (type === 'textarea') return `<textarea class="customer-input" id="${id}" rows="3" placeholder="${placeholder}"></textarea>`;
    if (type === 'file') return `<input class="customer-input" id="${id}" type="file">`;
    return `<input class="customer-input" id="${id}" type="${['email','tel','number','date'].includes(type) ? type : 'text'}" placeholder="${placeholder}">`;
  }
  function showCustomerBlock(node) {
    const d = node.data, fields = d.fields || [];
    customerFields = fields;
    const controls = fields.map((f, i) => `<div class="field ${fields.length === 1 ? 'full' : ''}"><label class="label" for="customer_${esc(f.id)}">${esc(fieldLabel(f))}${f.required ? '<span class="required-star">*</span>' : ''}</label>${fieldControl(f, `customer_${f.id}`)}</div>`).join('');
    $('#customerStep').innerHTML = header('Ügyféladatok', 10) + `<div class="customer-content"><div class="customer-question-label">Kapcsolattartási adatok</div><h2 class="customer-question">${esc(d.title || 'Ügyféladatok')}</h2>${d.description ? `<p class="customer-help">${esc(d.description)}</p>` : ''}<div class="customer-fields">${controls || '<p class="customer-help">Ehhez a blokkhoz nincs ügyféladat-mező rendelve.</p>'}</div><div id="customerDataError"></div></div><div class="customer-actions"><span class="muted" style="font-size:10px">A csillaggal jelölt mezők kötelezőek.</span><button class="btn primary" id="customerContinue">Tovább →</button></div>`;
    $('#customerContinue').onclick = () => {
      const values = {}, errors = [];
      fields.forEach(f => {
        const el = $(`#customer_${CSS.escape(f.id)}`);
        let value = f.fieldType === 'file' ? (el?.files?.[0]?.name || '') : (el?.value?.trim() || '');
        if (f.required && !value) errors.push(`A(z) „${fieldLabel(f)}” mező kitöltése kötelező.`);
        if (f.fieldType === 'email' && value && !/^\S+@\S+\.\S+$/.test(value)) errors.push('Kérjük, érvényes e-mail-címet adjon meg.');
        values[f.key || f.id] = value;
      });
      if (errors.length) { $('#customerDataError').innerHTML = `<div class="form-error">${errors.map(esc).join('<br>')}</div>`; return; }
      customer = values;
      const next = firstEdge(node.id, 'next');
      if (!next) { showError('Az Ügyféladatok blokk után nincs következő lépés.'); return; }
      runNode(next.target);
    };
  }
  function responseExtra(answer, qid) {
    const type = answer.data.responseType || 'none';
    if (type === 'none') return '';
    const id = `extra_${qid}_${answer.id}`;
    let input = '';
    if (type === 'textarea') input = `<textarea class="customer-input" rows="2" id="${id}" placeholder="${esc(answer.data.responsePlaceholder || '')}"></textarea>`;
    else if (type === 'file') input = `<input class="customer-input" id="${id}" type="file">`;
    else input = `<input class="customer-input" id="${id}" type="${['number','date'].includes(type) ? type : 'text'}" placeholder="${esc(answer.data.responsePlaceholder || '')}">`;
    return `<div class="option-extra" id="wrap_${id}" style="display:none"><label class="label">${esc(answer.data.responseLabel || 'Kiegészítő adat')}${answer.data.responseRequired ? '<span class="required-star">*</span>' : ''}</label>${input}</div>`;
  }
  function questionMarkup(q) {
    const d = q.data, options = connectedAnswers(q);
    let input = '';
    if (['select','radio','multi'].includes(d.fieldType)) {
      if (d.fieldType === 'select') {
        input = `<select class="customer-input question-select" id="q_${q.id}"><option value="">Válasszon…</option>${options.map(a => `<option value="${a.id}">${esc(a.data.value || a.data.title)}</option>`).join('')}</select>`;
        input += options.map(a => responseExtra(a, q.id)).join('');
      } else {
        input = options.map(a => `<div class="answer-choice-wrap"><label class="customer-choice"><input type="${d.fieldType === 'multi' ? 'checkbox' : 'radio'}" name="q_${q.id}" value="${a.id}"><span>${esc(a.data.value || a.data.title)}</span></label>${responseExtra(a, q.id)}</div>`).join('');
      }
      if (!options.length) input = '<div class="form-error">Ehhez a választós kérdéshez még nincs válaszblokk rendelve.</div>';
    } else {
      input = fieldControl({ fieldType: d.fieldType, placeholder: d.placeholder || 'Válasz megadása…' }, `q_${q.id}`);
    }
    return `<section class="question-card" data-question="${q.id}"><div class="customer-question-label">${esc(d.title || 'Kérdés')}</div><h2 class="customer-question">${esc(d.prompt || d.title)}${d.required ? '<span class="required-star">*</span>' : ''}</h2>${d.help ? `<p class="customer-help">${esc(d.help)}</p>` : ''}<div class="question-answer-area">${input}</div><div class="question-inline-error" id="err_${q.id}"></div></section>`;
  }
  function attachOptionEvents(questions) {
    questions.forEach(q => {
      const d = q.data;
      const select = $(`#q_${CSS.escape(q.id)}`);
      if (select && d.fieldType === 'select') {
        select.addEventListener('change', () => {
          connectedAnswers(q).forEach(a => { const wrap = $(`#wrap_extra_${q.id}_${a.id}`); if (wrap) wrap.style.display = select.value === a.id ? 'block' : 'none'; });
        });
      }
      if (['radio','multi'].includes(d.fieldType)) {
        $$(`input[name="q_${CSS.escape(q.id)}"]`).forEach(input => input.addEventListener('change', () => {
          connectedAnswers(q).forEach(answer => {
            const option = $$(`input[name="q_${CSS.escape(q.id)}"]`).find(x => x.value === answer.id);
            const wrap = $(`#wrap_extra_${q.id}_${answer.id}`);
            if (wrap) wrap.style.display = option?.checked ? 'block' : 'none';
          });
        }));
      }
    });
  }
  function selectedOptionIds(q) {
    if (q.data.fieldType === 'select') { const value = $(`#q_${CSS.escape(q.id)}`)?.value; return value ? [value] : []; }
    if (['radio','multi'].includes(q.data.fieldType)) return $$(`input[name="q_${CSS.escape(q.id)}"]:checked`).map(x => x.value);
    return [];
  }
  function getExtraValue(q, answer) {
    const type = answer.data.responseType || 'none'; if (type === 'none') return '';
    const el = $(`#extra_${CSS.escape(q.id)}_${CSS.escape(answer.id)}`);
    return type === 'file' ? (el?.files?.[0]?.name || '') : (el?.value?.trim() || '');
  }
  function questionValue(q, selected) {
    const d = q.data;
    if (['select','radio','multi'].includes(d.fieldType)) {
      return selected.map(id => {
        const a = getNode(id); if (!a) return '';
        const extra = getExtraValue(q, a);
        return extra ? `${a.data.value || a.data.title} – ${a.data.responseLabel || 'Kiegészítő adat'}: ${extra}` : (a.data.value || a.data.title);
      }).filter(Boolean).join(', ');
    }
    const el = $(`#q_${CSS.escape(q.id)}`);
    if (d.fieldType === 'file') return el?.files?.[0]?.name || '';
    return el?.value?.trim() || '';
  }
  function showPage(page) {
    if (finished) return;
    const qs = pageQuestions(page);
    if (!qs.length) { showError(`A(z) „${page.data.title}” oldalhoz nincs kérdés kapcsolva.`); return; }
    stepCount++;
    const pageNodes = flow.nodes.filter(n => n.type === 'page');
    const progress = Math.min(96, 15 + Math.round((stepCount / Math.max(1, pageNodes.length)) * 78));
    const questionCards = qs.map(questionMarkup).join('');
    $('#customerStep').innerHTML = header(page.data.title || `Kérdések – ${stepCount}. oldal`, progress) + `<div class="customer-content"><div class="page-intro"><div class="customer-question-label">${esc(page.data.title || 'Vevői igényfelmérés')}</div>${page.data.description ? `<p class="customer-help">${esc(page.data.description)}</p>` : ''}<span class="page-count">${qs.length} kérdés ezen az oldalon</span></div><div class="page-question-stack">${questionCards}</div><div id="pageError"></div></div><div class="customer-actions"><button class="btn" id="pageBack" ${pageHistory.length ? '' : 'disabled'}>← Előző oldal</button><div class="customer-action-right"><span class="muted" style="font-size:10px">A <b class="required-star">*</b> jelölt kérdések kötelezőek.</span><button class="btn primary" id="pageContinue">Tovább →</button></div></div>`;
    attachOptionEvents(qs);
    $('#pageBack').onclick = () => { const prev = pageHistory.pop(); if (prev) { stepCount = Math.max(1, stepCount - 1); showPage(prev); } };
    $('#pageContinue').onclick = () => {
      const selectedForPage = [];
      const errors = [];
      qs.forEach(q => {
        const d = q.data; const selected = selectedOptionIds(q); const value = questionValue(q, selected);
        if (d.required && !value) errors.push(`„${d.prompt || d.title}” – kötelező választ adni.`);
        selected.forEach(id => {
          const a = getNode(id); if (a?.data.responseRequired && !getExtraValue(q, a)) errors.push(`„${a.data.value || a.data.title}” – a kiegészítő mező kitöltése kötelező.`);
          if (a) selectedForPage.push(a.id);
        });
        answers[q.id] = { question: d.prompt || d.title, value, selectedAnswerIds: selected, page: page.data.title || '' };
      });
      if (errors.length) { $('#pageError').innerHTML = `<div class="form-error">${errors.map(esc).join('<br>')}</div>`; return; }
      const targetIds = [...new Set(selectedForPage.map(id => firstEdge(id, 'next')?.target).filter(Boolean))];
      let target = null;
      if (targetIds.length === 1) target = targetIds[0];
      else if (targetIds.length > 1) { $('#pageError').innerHTML = '<div class="form-error">A kiválasztott válaszok különböző útvonalakra vezetnek. Kösd össze ezeket egy közös következő blokkal, vagy használd az oldal Tovább kimenetét.</div>'; return; }
      if (!target) target = firstEdge(page.id, 'next')?.target;
      if (!target) { showError(`A(z) „${page.data.title}” oldal után nincs következő lépés. Kösd be az oldal Tovább kimenetét.`); return; }
      pageHistory.push(page.id); runNode(target);
    };
  }
  function showLegacyQuestion(q) {
    const shimPage = { id: `legacy_${q.id}`, type: 'page', data: { title: q.data.title || 'Kérdés', description: q.data.help || '' } };
    const old = flow.edges.filter(e => e.source === shimPage.id);
    flow.edges.push(...[]); // Legacy single-question pages are rendered directly below.
    const opts = connectedAnswers(q); const markup = questionMarkup(q);
    $('#customerStep').innerHTML = header(q.data.title || 'Kérdés', 70) + `<div class="customer-content"><div class="page-question-stack">${markup}</div><div id="legacyError"></div></div><div class="customer-actions"><span></span><button class="btn primary" id="legacyContinue">Tovább →</button></div>`;
    attachOptionEvents([q]);
    $('#legacyContinue').onclick = () => {
      const selected = selectedOptionIds(q), value = questionValue(q, selected);
      if (q.data.required && !value) { $('#legacyError').innerHTML = '<div class="form-error">Kérjük, adjon választ a kötelező kérdésre.</div>'; return; }
      answers[q.id] = { question: q.data.prompt || q.data.title, value, selectedAnswerIds: selected };
      const targetIds = [...new Set(selected.map(id => firstEdge(id, 'next')?.target).filter(Boolean))];
      const target = targetIds.length === 1 ? targetIds[0] : (!targetIds.length ? firstEdge(q.id, 'next')?.target : null);
      if (!target) { showError('A kérdésből nincs egyértelmű következő lépés.'); return; }
      runNode(target);
    };
  }
  function runNode(id) {
    if (finished) return;
    if (++stepCount > 150) { showError('A folyamat túl sok lépést tartalmaz. Ellenőrizd a nyilak irányát és a hurkokat.'); return; }
    const n = getNode(id); if (!n) { showError('A folyamat hiányzó blokkhoz vezet.'); return; }
    if (n.type === 'customer') { showCustomerBlock(n); return; }
    if (n.type === 'page') { showPage(n); return; }
    if (n.type === 'question') { showLegacyQuestion(n); return; }
    if (n.type === 'answer') { const e = firstEdge(n.id, 'next'); if (!e) { showError(`A(z) „${n.data.title}” válaszblokk után nincs folytatás.`); return; } runNode(e.target); return; }
    if (n.type === 'condition') {
      const actual = String(answers[n.data.questionId]?.value ?? ''), expected = String(n.data.value ?? ''); let ok = false;
      switch (n.data.operator) { case 'equals': ok = actual.toLowerCase() === expected.toLowerCase(); break; case 'not_equals': ok = actual.toLowerCase() !== expected.toLowerCase(); break; case 'contains': ok = actual.toLowerCase().includes(expected.toLowerCase()); break; case 'is_empty': ok = actual.trim() === ''; break; case 'greater_than': ok = Number(actual) > Number(expected); break; }
      const e = firstEdge(n.id, ok ? 'true' : 'false'); if (!e) { showError(`A(z) „${n.data.title}” feltétel ${ok ? 'IGAZ' : 'HAMIS'} ága nincs bekötve.`); return; } runNode(e.target); return;
    }
    if (n.type === 'action') { notes.push(n.data.actionType === 'set_category' ? `Kategória: ${n.data.categoryName || ''}` : (n.data.categoryName || '')); const e = firstEdge(n.id, 'next'); if (!e) { showError(`A(z) „${n.data.title}” művelet után nincs folytatás.`); return; } runNode(e.target); return; }
    if (n.type === 'review') { notes.push(`Műszaki felülvizsgálat: ${n.data.message || ''}`); const e = firstEdge(n.id, 'next'); if (!e) { showError('A felülvizsgálati blokk után nincs folytatás.'); return; } runNode(e.target); return; }
    if (n.type === 'end') { complete(n); return; }
    if (n.type === 'start') { const e = firstEdge(n.id, 'next'); if (!e) { showError('A kezdőblokk után nincs folytatás.'); return; } runNode(e.target); }
  }
  function complete(n) {
    finished = true;
    const answerRows = Object.values(answers).map(a => ({ question: a.question, value: a.value }));
    const customerName = customer.company || customer.name || customer.cegnev || Object.values(customer).find(v => String(v || '').trim()) || 'Nincs megadva';
    const item = store.addSubmission({
      customer: customerName, contact: customer.contact || '', email: customer.email || '', phone: customer.phone || '',
      subject: customer.subject || 'Porfestési ajánlatkérés', customerFields: customerFields.map(f => ({ key: f.key || f.id, label: f.label || f.key || 'Adat', value: customer[f.key || f.id] || '' })), answers: answerRows,
      notes: notes.join('\n'), flowName: flow.name, flowVersion: flow.version || 1, demo: false
    });
    $('#customerStep').innerHTML = `<div class="success-view"><div class="success-icon">✓</div><h2>${esc(n.data.title || 'Köszönjük!')}</h2><p>${esc(n.data.message || 'Az igényfelmérés sikeresen beérkezett. Az Emika munkatársai áttekintik a megadott adatokat, és felveszik Önnel a kapcsolatot.')}</p><div class="form-summary"><b>Beküldési azonosító:</b> ${esc(item.id)}<br><b>Cég / név:</b> ${esc(customerName)}<br><b>Válaszok száma:</b> ${answerRows.length}</div><div style="margin-top:18px"><a class="btn primary" href="index.html">Vissza a belső főmenübe</a></div></div>`;
  }
  function showError(message) {
    $('#customerStep').innerHTML = header('Folyamatüzenet', 15) + `<div class="customer-content"><div class="form-error">${esc(message)}</div><p style="font-size:12px;color:#71808d">A kérdőív szerkesztésénél ellenőrizd a blokkok közötti kapcsolatokat, majd próbáld újra.</p><a class="btn" href="index.html">Vissza a főmenübe</a></div>`;
  }

  function startFlow() {
    const start = flow.nodes.find(n => n.type === 'start');
    if (!start) { showError('A kérdőívben nincs kezdőblokk.'); return; }
    const edge = firstEdge(start.id, 'next'); if (!edge) { showError('A kezdőblokk nincs összekötve.'); return; }
    runNode(edge.target);
  }
  startFlow();
})();
