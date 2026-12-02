(function () {
  const KEYS = {
    draft: 'emika_flow_v003_draft',
    published: 'emika_flow_v003_published',
    submissions: 'emika_submissions_v002',
    profiles: 'emika_admin_profiles_v002'
  };
  const OLD_KEYS = { draft: 'emika_flow_v002_draft', published: 'emika_flow_v002_published' };
  const uid = (prefix = 'n') => `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
  const clone = value => JSON.parse(JSON.stringify(value));

  function createStarterFlow() {
    const start = { id: uid('block'), type: 'start', x: 70, y: 290, data: { title: 'Kezdés' } };
    const customer = { id: uid('block'), type: 'customer', x: 360, y: 270, data: {
      title: 'Ügyféladatok', description: 'Kérjük, adja meg az elérhetőségeit.', fields: [
        { id: uid('field'), key: 'company', label: 'Cégnév / Név', fieldType: 'text', required: true, placeholder: 'Vállalkozás vagy magánszemély neve' },
        { id: uid('field'), key: 'contact', label: 'Kapcsolattartó', fieldType: 'text', required: true, placeholder: 'Kapcsolattartó neve' },
        { id: uid('field'), key: 'email', label: 'E-mail-cím', fieldType: 'email', required: true, placeholder: 'nev@ceg.hu' },
        { id: uid('field'), key: 'phone', label: 'Telefonszám', fieldType: 'tel', required: false, placeholder: '+36 …' },
        { id: uid('field'), key: 'subject', label: 'Ajánlatkérés tárgya', fieldType: 'text', required: false, placeholder: 'Pl. acél alkatrészek porfestése' }
      ]
    }};
    const page = { id: uid('block'), type: 'page', x: 730, y: 270, data: { title: '1. oldal – Alapvető igények', description: 'Kérjük, válaszoljon az alábbi kérdésekre.' } };
    const question = { id: uid('block'), type: 'question', x: 1110, y: 230, data: {
      title: 'Szín kiválasztása', prompt: 'Milyen színűre szeretné festetni a terméket?', help: 'Válasszon egy színt, vagy jelezze, ha még nem tudja.',
      fieldType: 'radio', required: false
    }};
    const answers = [
      { id: uid('block'), type: 'answer', x: 1510, y: 85, data: { title: 'Piros', value: 'Piros', responseType: 'none', responseRequired: false } },
      { id: uid('block'), type: 'answer', x: 1510, y: 235, data: { title: 'Fekete', value: 'Fekete', responseType: 'none', responseRequired: false } },
      { id: uid('block'), type: 'answer', x: 1510, y: 385, data: { title: 'Egyéb', value: 'Egyéb', responseType: 'text', responseLabel: 'Milyen színt szeretne?', responsePlaceholder: 'Írja le a kívánt színt', responseRequired: false } }
    ];
    const end = { id: uid('block'), type: 'end', x: 1930, y: 270, data: { title: 'Köszönjük!', message: 'A bemutató kérdőív kitöltése befejeződött.' } };
    const nodes = [start, customer, page, question, ...answers, end];
    const edges = [
      { id: uid('edge'), source: start.id, sourceHandle: 'next', target: customer.id },
      { id: uid('edge'), source: customer.id, sourceHandle: 'next', target: page.id },
      { id: uid('edge'), source: page.id, sourceHandle: 'questions', target: question.id },
      { id: uid('edge'), source: page.id, sourceHandle: 'next', target: end.id },
      ...answers.map(a => ({ id: uid('edge'), source: question.id, sourceHandle: `answer:${a.id}`, target: a.id }))
    ];
    return { id: uid('flow'), name: 'Porfestési igényfelmérés', version: 1, nodes, edges, updatedAt: new Date().toISOString() };
  }

  function migrateLegacyFlow(oldFlow) {
    const flow = clone(oldFlow);
    flow.nodes = Array.isArray(flow.nodes) ? flow.nodes : [];
    flow.edges = Array.isArray(flow.edges) ? flow.edges : [];
    if (flow.nodes.some(n => n.type === 'page') && flow.nodes.some(n => n.type === 'customer')) return flow;

    const start = flow.nodes.find(n => n.type === 'start');
    const oldStartEdges = start ? flow.edges.filter(e => e.source === start.id && e.sourceHandle === 'next') : [];
    const rootQuestions = oldStartEdges.map(e => flow.nodes.find(n => n.id === e.target)).filter(n => n && n.type === 'question');
    const customer = { id: uid('block'), type: 'customer', x: 350, y: 260, data: {
      title: 'Ügyféladatok', description: 'Kérjük, adja meg az elérhetőségeit.', fields: [
        { id: uid('field'), key: 'company', label: 'Cégnév / Név', fieldType: 'text', required: true, placeholder: 'Vállalkozás vagy magánszemély neve' },
        { id: uid('field'), key: 'contact', label: 'Kapcsolattartó', fieldType: 'text', required: true, placeholder: 'Kapcsolattartó neve' },
        { id: uid('field'), key: 'email', label: 'E-mail-cím', fieldType: 'email', required: true, placeholder: 'nev@ceg.hu' },
        { id: uid('field'), key: 'phone', label: 'Telefonszám', fieldType: 'tel', required: false, placeholder: '+36 …' },
        { id: uid('field'), key: 'subject', label: 'Ajánlatkérés tárgya', fieldType: 'text', required: false, placeholder: 'Az ajánlatkérés tárgya' }
      ]
    }};
    const page = { id: uid('block'), type: 'page', x: 700, y: 260, data: { title: '1. oldal – Kérdések', description: 'Kérjük, válaszoljon az alábbi kérdésekre.' } };
    flow.nodes.push(customer, page);
    if (start) {
      flow.edges = flow.edges.filter(e => !(e.source === start.id && e.sourceHandle === 'next'));
      flow.edges.push({ id: uid('edge'), source: start.id, sourceHandle: 'next', target: customer.id });
    }
    flow.edges.push({ id: uid('edge'), source: customer.id, sourceHandle: 'next', target: page.id });
    rootQuestions.forEach((q, index) => {
      q.x = Math.max(q.x || 1050, 1050);
      q.y = 150 + index * 190;
      flow.edges.push({ id: uid('edge'), source: page.id, sourceHandle: 'questions', target: q.id });
    });
    flow.edges = flow.edges.map(e => {
      const target = flow.nodes.find(n => n.id === e.target);
      if (e.sourceHandle === 'answers' && target?.type === 'answer') return { ...e, sourceHandle: `answer:${target.id}` };
      return e;
    });
    flow.updatedAt = new Date().toISOString();
    return flow;
  }

  function getDraft() {
    try {
      const raw = localStorage.getItem(KEYS.draft);
      if (raw) return migrateLegacyFlow(JSON.parse(raw));
      const oldRaw = localStorage.getItem(OLD_KEYS.draft);
      if (oldRaw) {
        const migrated = migrateLegacyFlow(JSON.parse(oldRaw));
        saveDraft(migrated);
        return migrated;
      }
    } catch (error) { console.warn('A piszkozat nem olvasható:', error); }
    const starter = createStarterFlow();
    saveDraft(starter);
    if (!localStorage.getItem(KEYS.published)) publishFlow(starter);
    return starter;
  }
  function saveDraft(flow) {
    flow.updatedAt = new Date().toISOString();
    localStorage.setItem(KEYS.draft, JSON.stringify(flow));
    return flow;
  }
  function getPublished() {
    try {
      const current = localStorage.getItem(KEYS.published);
      if (current) return migrateLegacyFlow(JSON.parse(current));
      const old = localStorage.getItem(OLD_KEYS.published);
      return old ? migrateLegacyFlow(JSON.parse(old)) : null;
    } catch { return null; }
  }
  function publishFlow(flow) {
    const published = clone(flow);
    published.version = (Number(published.version) || 0) + 1;
    published.publishedAt = new Date().toISOString();
    localStorage.setItem(KEYS.published, JSON.stringify(published));
    return published;
  }

  function demoSubmissions() {
    const now = Date.now();
    return [
      { id: 'EM-DEMO-001', customer: 'Minta Kft.', contact: 'Kiss Péter', email: 'peter@example.invalid', subject: 'Acél konzolok porfestése', receivedAt: new Date(now - 1000 * 60 * 34).toISOString(), status: 'Új', unread: true, demo: true, answers: [{ question: 'Milyen színűre szeretné festetni a terméket?', value: 'Fekete' }, { question: 'Felhasználási környezet', value: 'Kültéri' }, { question: 'Darabszám', value: '120 db' }], notes: 'Bemutató adat – nem valódi ügyfélmegkeresés.' },
      { id: 'EM-DEMO-002', customer: 'Ipari Partner Zrt.', contact: 'Nagy Anna', email: 'anna@example.invalid', subject: 'Gépburkolatok festése', receivedAt: new Date(now - 1000 * 60 * 60 * 5).toISOString(), status: 'Feldolgozás alatt', unread: false, demo: true, answers: [{ question: 'Milyen színűre szeretné festetni a terméket?', value: 'Egyéb / nem tudom' }, { question: 'Felhasználási környezet', value: 'Beltéri' }], notes: 'Bemutató adat – nem valódi ügyfélmegkeresés.' },
      { id: 'EM-DEMO-003', customer: 'Kovács Gépészet', contact: 'Kovács Márton', email: 'marton@example.invalid', subject: 'Egyedi alkatrészek – árajánlat', receivedAt: new Date(now - 1000 * 60 * 60 * 28).toISOString(), status: 'Műszaki ellenőrzés', unread: false, demo: true, answers: [{ question: 'Milyen színűre szeretné festetni a terméket?', value: 'Piros' }, { question: 'Anyag', value: 'Acél' }], notes: 'Bemutató adat – nem valódi ügyfélmegkeresés.' }
    ];
  }
  function getSubmissions() {
    try { const raw = localStorage.getItem(KEYS.submissions); if (raw) return JSON.parse(raw); }
    catch (error) { console.warn('A beérkezett ajánlatkérések nem olvashatók:', error); }
    const initial = demoSubmissions(); localStorage.setItem(KEYS.submissions, JSON.stringify(initial)); return initial;
  }
  function saveSubmissions(items) { localStorage.setItem(KEYS.submissions, JSON.stringify(items)); }
  function addSubmission(item) { const items = getSubmissions(); items.unshift({ id: uid('EM'), receivedAt: new Date().toISOString(), status: 'Új', unread: true, ...item }); saveSubmissions(items); return items[0]; }
  function getProfiles() {
    try { const raw = localStorage.getItem(KEYS.profiles); if (raw) return JSON.parse(raw); }
    catch { /* start with demo profile */ }
    const profiles = [{ id: 'admin-demo', username: 'admin', displayName: 'Főadminisztrátor', role: 'Főadminisztrátor', active: true }];
    localStorage.setItem(KEYS.profiles, JSON.stringify(profiles)); return profiles;
  }
  function saveProfiles(profiles) { localStorage.setItem(KEYS.profiles, JSON.stringify(profiles)); }

  window.EmikaStore = { KEYS, uid, clone, createStarterFlow, migrateLegacyFlow, getDraft, saveDraft, getPublished, publishFlow, getSubmissions, saveSubmissions, addSubmission, getProfiles, saveProfiles };
})();
