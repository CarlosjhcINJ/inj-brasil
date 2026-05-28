// =====================================================================
// Sistema INJ Brasil — app.js  (Supabase)
// =====================================================================

// ===== ESTADO GLOBAL =====
let currentUser = null;    // { uid, name, email, role, districtId, churchId }
let allPastores    = [];
let allIgrejas     = [];
let allMembros     = [];
let allDistritos   = [];
let allPropriedades = [];
let unsubscribers  = [];   // Canais Realtime para cancelar ao sair
let charts         = {};   // Instâncias Chart.js
let licencasFilter = 'pendente';
let transFilter    = 'pendente';
let casosFilter    = 'aberto';
let atasFilter     = '';
let _adminCreatingUser = false; // Flag: bloquear auth events durante criação de usuário pelo admin

// ===== MESES =====
const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho',
                'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];

// ===== ROLES =====
const ROLE_LABELS = {
  supervisor: 'Supervisor Geral',
  nacional:   'Secretário Nacional',
  auxiliar:   'Auxiliar',
  distrital:  'Secretário Distrital',
  local:      'Secretário Local',
};
const ROLE_BADGE = {
  supervisor: 'role-supervisor',
  nacional:   'role-nacional',
  auxiliar:   'role-auxiliar',
  distrital:  'role-distrital',
  local:      'role-local',
};

// =====================================================================
// AUTH
// =====================================================================

supabase.auth.onAuthStateChange(async (event, session) => {
  if (_adminCreatingUser) return; // Ignorar eventos durante criação de usuário pelo admin

  if (session?.user) {
    try {
      // Lê perfil do metadata do auth (não depende de RLS nem de chave JWT anon)
      const meta = session.user.user_metadata || {};
      currentUser = {
        uid:        session.user.id,
        email:      session.user.email,
        name:       meta.name       || session.user.email,
        role:       meta.role       || 'pendente',
        districtId: meta.districtId || '',
        churchId:   meta.churchId   || '',
      };

      if (currentUser.role === 'pendente') {
        showPendente();
      } else {
        renderApp();
      }
    } catch(e) {
      console.error('Erro ao carregar perfil:', e.message);
      showLogin();
      showToast('Erro ao entrar: ' + e.message, 'error');
    }
  } else {
    currentUser = null;
    showLogin();
  }
});

async function doLogin() {
  const email = val('login-email');
  const pass  = val('login-password');
  if (!email || !pass) return showToast('Preencha e-mail e senha.','error');
  const btn = id('login-btn');
  btn.innerHTML = '<div class="spinner mx-auto"></div>';
  btn.disabled = true;
  id('login-error').classList.add('hidden');

  try {
    // Timeout de 12 segundos para não travar o spinner para sempre
    const timeout = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Servidor não respondeu. Verifique sua internet.')), 12000)
    );

    const { data: authData, error } = await Promise.race([
      supabase.auth.signInWithPassword({ email, password: pass }),
      timeout
    ]);

    if (error) {
      const msgs = {
        'Invalid login credentials': 'E-mail ou senha incorretos.',
        'Email not confirmed':        'E-mail não confirmado. Desative a confirmação no Supabase Auth.',
        'Too many requests':          'Muitas tentativas. Aguarde alguns minutos.',
      };
      const msg = msgs[error.message] || ('Erro de autenticação: ' + error.message);
      id('login-error').textContent = msg;
      id('login-error').classList.remove('hidden');
      btn.innerHTML = 'Entrar no sistema';
      btn.disabled = false;
      return;
    }

    // Login OK — ler perfil do metadata do auth (sem depender do banco de dados)
    const userId = authData?.user?.id;
    if (!userId) throw new Error('Sessão inválida após login.');

    const meta = authData.user.user_metadata || {};
    const name = meta.name || authData.user.email;
    const role = meta.role || 'pendente';

    currentUser = {
      uid:        userId,
      email:      authData.user.email,
      name:       name,
      role:       role,
      districtId: meta.districtId || '',
      churchId:   meta.churchId   || '',
    };

    if (currentUser.role === 'pendente') {
      showPendente();
    } else {
      renderApp();
    }

  } catch(e) {
    id('login-error').textContent = 'Erro: ' + e.message;
    id('login-error').classList.remove('hidden');
    btn.innerHTML = 'Entrar no sistema';
    btn.disabled = false;
  }
}

async function doLogout() {
  unsubscribers.forEach(u => u());
  unsubscribers = [];
  Object.values(charts).forEach(c => c.destroy());
  charts = {};
  await supabase.auth.signOut();
}

function showResetPassword() {
  openModal('Recuperar Senha',
    `<div class="form-group">
      <label class="form-label">E-mail cadastrado</label>
      <input type="email" id="reset-email" class="form-input" placeholder="seu@email.com">
    </div>`,
    `<button class="btn btn-outline btn-sm" onclick="closeModal()">Cancelar</button>
     <button class="btn btn-primary btn-sm" onclick="sendReset()">Enviar link</button>`
  );
}

async function sendReset() {
  const email = val('reset-email');
  if (!email) return showToast('Informe o e-mail.','error');
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin,
  });
  if (error) return showToast(error.message,'error');
  showToast('Link de recuperação enviado para ' + email,'success');
  closeModal();
}

// =====================================================================
// RENDER / NAVIGATION
// =====================================================================

function showLogin() {
  id('login-screen').style.display    = 'flex';
  id('app-screen').style.display      = 'none';
  id('app-screen').classList.add('hidden');
  id('pendente-screen').style.display = 'none';
  const btn = id('login-btn');
  if (btn) { btn.innerHTML = 'Entrar no sistema'; btn.disabled = false; }
}

function showPendente() {
  id('login-screen').style.display    = 'none';
  id('app-screen').style.display      = 'none';
  id('app-screen').classList.add('hidden');
  id('pendente-screen').style.display = 'flex';
}

function switchTab(tab) {
  ['login','registrar','setup'].forEach(t => {
    const btn  = id('tab-' + t);
    const form = id('form-' + t);
    if (!btn) return;
    const active = t === tab;
    btn.className = active
      ? 'flex-1 pb-2 text-sm font-semibold text-blue-600 border-b-2 border-blue-600'
      : 'flex-1 pb-2 text-sm font-semibold text-slate-400 border-b-2 border-transparent';
    if (form) form.classList.toggle('hidden', !active);
  });
}

function showReset() { showResetPassword(); }

async function doRegister() {
  const name  = val('reg-name');
  const email = val('reg-email');
  const pass  = val('reg-password');
  const errEl = id('reg-error');
  errEl.classList.add('hidden');
  if (!name || !email || !pass) {
    errEl.textContent = 'Preencha todos os campos.';
    errEl.classList.remove('hidden'); return;
  }
  if (pass.length < 6) {
    errEl.textContent = 'Senha deve ter pelo menos 6 caracteres.';
    errEl.classList.remove('hidden'); return;
  }
  const btn = id('reg-btn');
  btn.innerHTML = '<div class="spinner mx-auto"></div>';
  btn.disabled = true;

  const { data, error } = await supabase.auth.signUp({ email, password: pass });
  if (error) {
    errEl.textContent = error.message === 'User already registered'
      ? 'Este e-mail já está cadastrado.' : error.message;
    errEl.classList.remove('hidden');
    btn.innerHTML = 'Criar conta';
    btn.disabled = false;
    return;
  }

  const { error: insErr } = await supabase.from('usuarios').insert({
    id: data.user.id,
    name, email, role: 'pendente',
    districtId: '', churchId: '',
    createdAt: new Date().toISOString(),
  });
  if (insErr) {
    errEl.textContent = insErr.message;
    errEl.classList.remove('hidden');
    btn.innerHTML = 'Criar conta';
    btn.disabled = false;
    return;
  }

  currentUser = { uid: data.user.id, email, name, role: 'pendente', districtId: '', churchId: '' };
  showToast('Conta criada! Aguarde a ativação pelo Secretário Nacional.','success');
  showPendente();
}

async function doSetupAdmin() {
  const name  = val('setup-name');
  const email = val('setup-email');
  const pass  = val('setup-password');
  const errEl = id('setup-error');
  errEl.classList.add('hidden');
  if (!name || !email || !pass) {
    errEl.textContent = 'Preencha todos os campos.'; errEl.classList.remove('hidden'); return;
  }
  if (pass.length < 6) {
    errEl.textContent = 'Senha deve ter pelo menos 6 caracteres.'; errEl.classList.remove('hidden'); return;
  }
  const btn = id('setup-btn');
  btn.innerHTML = '<div class="spinner mx-auto"></div>';
  btn.disabled = true;

  try {
    // Verificar se já existe supervisor ou nacional via função SQL pública
    const { data: isSetup } = await supabase.rpc('is_system_setup');
    if (isSetup) {
      errEl.textContent = 'Sistema já configurado. Use a aba Entrar.';
      errEl.classList.remove('hidden');
      btn.innerHTML = 'Criar conta de administrador';
      btn.disabled = false;
      return;
    }

    const { data, error } = await supabase.auth.signUp({ email, password: pass });
    if (error) throw error;

    const { error: insErr } = await supabase.from('usuarios').insert({
      id: data.user.id,
      name, email, role: 'supervisor',
      districtId: '', churchId: '',
      createdAt: new Date().toISOString(),
    });
    if (insErr) throw insErr;

    currentUser = { uid: data.user.id, email, name, role: 'supervisor', districtId: '', churchId: '' };
    showToast('Supervisor Geral criado! Entrando...','success');
    renderApp();
  } catch(e) {
    errEl.textContent = e.message === 'User already registered'
      ? 'Este e-mail já está cadastrado.' : e.message;
    errEl.classList.remove('hidden');
    btn.innerHTML = 'Criar conta de administrador';
    btn.disabled = false;
  }
}

function renderApp() {
  id('login-screen').style.display    = 'none';
  id('pendente-screen').style.display = 'none';
  id('app-screen').classList.remove('hidden');
  id('app-screen').style.display      = 'flex';

  const name  = currentUser.name || currentUser.email;
  const role  = currentUser.role || 'local';
  const label = ROLE_LABELS[role] || role;
  const badge = ROLE_BADGE[role]  || '';

  id('sidebar-user-name').textContent = name;
  id('sidebar-user-role').innerHTML   = `<span class="badge ${badge} text-xs">${label}</span>`;
  id('header-avatar').textContent     = name.charAt(0).toUpperCase();
  id('header-role-badge').className   = `badge ${badge} text-xs`;
  id('header-role-badge').textContent = label;

  const usuariosItem = document.querySelector('[data-section="usuarios"]');
  if (!['supervisor','nacional'].includes(role)) usuariosItem.style.display = 'none';

  populateMonthFilter();

  // Sincronização em tempo real — requer Realtime habilitado no Supabase Dashboard
  try {
    supabase.removeAllChannels();
    const channel = supabase.channel('stats-sync-' + Date.now())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'estatisticas' }, () => {
        const active = document.querySelector('.section.active');
        if (!active) return;
        const sec = active.id.replace('section-','');
        if (sec === 'dashboard' || sec === 'estatisticas') loadSection(sec);
      })
      .subscribe();
    unsubscribers.push(() => supabase.removeChannel(channel));
  } catch(e) {
    console.warn('Realtime não disponível:', e.message);
  }

  navigate('dashboard');
}

function navigate(section) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  id('section-' + section).classList.add('active');

  document.querySelectorAll('.nav-item[data-section]').forEach(el => {
    el.classList.toggle('active', el.dataset.section === section);
  });

  const labels = {
    dashboard:'Dashboard', distritos:'Distritos', pastores:'Pastores', igrejas:'Igrejas',
    membros:'Membros', licencas:'Licenças Ministeriais', transferencias:'Transferências',
    estatisticas:'Estatísticas', atas:'Atas e Assembleias', propriedades:'Propriedades',
    casos:'Casos Especiais', usuarios:'Usuários'
  };
  id('page-breadcrumb').textContent = labels[section] || section;

  id('sidebar').classList.remove('mobile-open');
  id('overlay').classList.remove('show');

  loadSection(section);
}

function loadSection(section) {
  switch(section) {
    case 'dashboard':       loadDashboard();       break;
    case 'distritos':       loadDistritos();       break;
    case 'pastores':        loadPastores();        break;
    case 'igrejas':         loadIgrejas();         break;
    case 'membros':         loadMembros();         break;
    case 'licencas':        loadLicencas();        break;
    case 'transferencias':  loadTransferencias();  break;
    case 'estatisticas':    loadEstatisticas();    break;
    case 'atas':            loadAtas();            break;
    case 'propriedades':    loadPropriedades();    break;
    case 'casos':           loadCasos();           break;
    case 'usuarios':        loadUsuarios();        break;
  }
}

function toggleSidebar() {
  const sidebar = id('sidebar');
  const overlay = id('overlay');
  const isMobile = window.innerWidth < 768;
  if (isMobile) {
    sidebar.classList.toggle('mobile-open');
    overlay.classList.toggle('show');
  } else {
    sidebar.classList.toggle('collapsed');
    id('main-content').style.marginLeft = sidebar.classList.contains('collapsed') ? '64px' : '260px';
  }
}

// =====================================================================
// HELPERS DE QUERY POR ROLE
// =====================================================================

function scopedQuery(tableName) {
  let q = supabase.from(tableName).select('*');
  if (currentUser.role === 'distrital') q = q.eq('districtId', currentUser.districtId);
  if (currentUser.role === 'local')     q = q.eq('churchId',   currentUser.churchId);
  return q;
}

function isTopLevel() {
  return ['supervisor','nacional','auxiliar'].includes(currentUser.role);
}

function canEdit(docData) {
  if (isTopLevel()) return true;
  if (currentUser.role === 'distrital') return docData.districtId === currentUser.districtId;
  return docData.churchId === currentUser.churchId;
}

function canDelete(docData) {
  if (['supervisor','nacional'].includes(currentUser.role)) return true;
  if (currentUser.role === 'distrital') return docData.districtId === currentUser.districtId;
  return false;
}

// =====================================================================
// DASHBOARD
// =====================================================================

async function loadDashboard() {
  try {
    const { data: dData } = await supabase.from('distritos').select('*');
    allDistritos = dData || [];

    const { data: pData } = await scopedQuery('pastores');
    allPastores = pData || [];

    const { data: iData } = await scopedQuery('igrejas');
    allIgrejas = iData || [];

    const { data: mData } = await scopedQuery('membros');
    allMembros = mData || [];

    id('stat-pastores').textContent  = allPastores.length;
    id('stat-igrejas').textContent   = allIgrejas.length;
    id('stat-membros').textContent   = allMembros.length;
    id('stat-distritos').textContent = allDistritos.length;

    const { data: lPend } = await scopedQuery('licencas').eq('status','pendente');
    const { data: tPend } = await supabase.from('transferencias').select('id').eq('status','pendente');
    const { data: cPend } = await scopedQuery('casos').eq('status','aberto');
    id('pend-licencas').textContent       = `${(lPend||[]).length} aguardando aprovação`;
    id('pend-transferencias').textContent = `${(tPend||[]).length} aguardando aprovação`;
    id('pend-casos').textContent          = `${(cPend||[]).length} em aberto`;

    const distCard = id('dash-distritos-card');
    if (!['supervisor','nacional'].includes(currentUser.role)) {
      distCard.style.display = 'none';
    } else {
      distCard.style.display = 'block';
      renderDistritosTable();
    }

    await renderGrowthChart();
    populateDistritoSelects();
    populateIgrejaSelect();

  } catch(e) {
    showToast('Erro ao carregar dashboard: ' + e.message, 'error');
  }
}

function renderDistritosTable() {
  const tbody = id('dash-distritos-body');
  if (!allDistritos.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="text-center text-slate-400 py-8">Nenhum distrito cadastrado</td></tr>';
    return;
  }
  tbody.innerHTML = allDistritos.map(d => {
    const igrejas  = allIgrejas.filter(i => i.districtId === d.id).length;
    const pastores = allPastores.filter(p => p.districtId === d.id).length;
    const membros  = allMembros.filter(m => m.districtId === d.id).length;
    return `<tr>
      <td class="font-semibold">${esc(d.nome)}</td>
      <td>${esc(d.supervisor || '–')}</td>
      <td><span class="badge badge-blue">${igrejas}</span></td>
      <td><span class="badge badge-purple">${pastores}</span></td>
      <td><span class="badge badge-green">${membros}</span></td>
      <td><span class="badge badge-green">Ativo</span></td>
    </tr>`;
  }).join('');
}

async function renderGrowthChart() {
  const now = new Date();
  const labels = [];
  const dataPoints = [];

  for (let i = 5; i >= 0; i--) {
    const d   = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
    labels.push(MESES[d.getMonth()].slice(0,3));

    let q = supabase.from('estatisticas').select('membros,congregados').eq('periodo', key);
    if (currentUser.role === 'distrital') q = q.eq('districtId', currentUser.districtId);
    if (currentUser.role === 'local')     q = q.eq('churchId',   currentUser.churchId);
    const { data: snap } = await q;
    let total = 0;
    (snap || []).forEach(doc => { total += (doc.membros || 0) + (doc.congregados || 0); });
    dataPoints.push(total);
  }

  if (charts['crescimento']) charts['crescimento'].destroy();
  const ctx = id('chart-crescimento').getContext('2d');
  charts['crescimento'] = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Total de pessoas',
        data: dataPoints,
        borderColor: '#2563eb',
        backgroundColor: 'rgba(37,99,235,.08)',
        borderWidth: 2.5,
        tension: 0.4,
        fill: true,
        pointBackgroundColor: '#2563eb',
        pointRadius: 4,
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        y: { beginAtZero: true, grid: { color:'#f1f5f9' }, ticks: { color:'#94a3b8', font:{size:11} } },
        x: { grid: { display: false }, ticks: { color:'#94a3b8', font:{size:11} } }
      }
    }
  });
}

// =====================================================================
// PASTORES
// =====================================================================

async function loadPastores() {
  id('pastores-tbody').innerHTML = loadingRow(6);
  try {
    if (!allPastores.length) {
      const { data } = await scopedQuery('pastores').order('nome');
      allPastores = data || [];
    }
    if (!allDistritos.length) {
      const { data } = await supabase.from('distritos').select('*');
      allDistritos = data || [];
    }
    if (!allIgrejas.length) {
      const { data } = await scopedQuery('igrejas');
      allIgrejas = data || [];
    }
    populateDistritoSelects();
    renderPastores(allPastores);
  } catch(e) { showToast(e.message,'error'); }
}

function renderPastores(list) {
  const tbody = id('pastores-tbody');
  if (!list.length) { tbody.innerHTML = emptyRow(6,'Nenhum pastor encontrado'); return; }
  tbody.innerHTML = list.map(p => {
    const ig   = allIgrejas.find(i => i.id === p.churchId);
    const dist = allDistritos.find(d => d.id === p.districtId);
    const licBadge = {
      local:'badge-yellow', geral:'badge-blue', ordenacao:'badge-green', emerito:'badge-purple',
    }[p.licenca] || 'badge-gray';
    const licLabel = {
      local:'Lic. Local', geral:'Lic. Geral', ordenacao:'Ordenado', emerito:'Emérito',
    }[p.licenca] || p.licenca || '–';
    return `<tr>
      <td>
        <div class="font-semibold text-slate-800">${esc(p.nome)}</div>
        <div class="text-xs text-slate-400">${esc(p.cpf||'')}</div>
      </td>
      <td>${esc(ig?.nome || '–')}</td>
      <td>${esc(dist?.nome || '–')}</td>
      <td><span class="badge ${licBadge}">${licLabel}</span></td>
      <td>
        <div class="text-xs">${esc(p.telefone||'')}</div>
        <div class="text-xs text-slate-400">${esc(p.email||'')}</div>
      </td>
      <td>
        <div class="flex gap-1">
          <button class="btn btn-outline btn-sm" onclick="openPastorForm('${p.id}')">Editar</button>
          ${canDelete(p)?`<button class="btn btn-danger btn-sm" onclick="confirmDelete('pastores','${p.id}','${esc(p.nome)}')">×</button>`:''}
        </div>
      </td>
    </tr>`;
  }).join('');
}

function filterPastores() {
  const q    = val('pastor-search').toLowerCase();
  const dist = val('pastor-filter-dist');
  const lic  = val('pastor-filter-lic');
  const list = allPastores.filter(p =>
    (!q    || p.nome?.toLowerCase().includes(q)) &&
    (!dist || p.districtId === dist) &&
    (!lic  || p.licenca === lic)
  );
  renderPastores(list);
}

function openPastorForm(docId) {
  const p = docId ? allPastores.find(x => x.id === docId) : {};
  const distOptions = allDistritos.map(d =>
    `<option value="${d.id}" ${p.districtId===d.id?'selected':''}>${esc(d.nome)}</option>`).join('');
  const igOptions = allIgrejas.map(i =>
    `<option value="${i.id}" ${p.churchId===i.id?'selected':''}>${esc(i.nome)}</option>`).join('');
  const body = `
    <div class="grid grid-cols-2 gap-3">
      <div class="form-group col-span-2"><label class="form-label">Nome completo *</label>
        <input id="f-nome" class="form-input" value="${esc(p.nome||'')}"></div>
      <div class="form-group"><label class="form-label">CPF</label>
        <input id="f-cpf" class="form-input" value="${esc(p.cpf||'')}"></div>
      <div class="form-group"><label class="form-label">Data de nascimento</label>
        <input id="f-nascimento" type="date" class="form-input" value="${p.nascimento||''}"></div>
      <div class="form-group"><label class="form-label">Telefone</label>
        <input id="f-telefone" class="form-input" value="${esc(p.telefone||'')}"></div>
      <div class="form-group"><label class="form-label">E-mail</label>
        <input id="f-email" type="email" class="form-input" value="${esc(p.email||'')}"></div>
      <div class="form-group"><label class="form-label">Distrito</label>
        <select id="f-districtId" class="form-input"><option value="">Selecione</option>${distOptions}</select></div>
      <div class="form-group"><label class="form-label">Igreja</label>
        <select id="f-churchId" class="form-input"><option value="">Selecione</option>${igOptions}</select></div>
      <div class="form-group col-span-2"><label class="form-label">Tipo de Licença</label>
        <select id="f-licenca" class="form-input">
          <option value="">Selecione</option>
          <option value="local"     ${p.licenca==='local'    ?'selected':''}>Licença Local</option>
          <option value="geral"     ${p.licenca==='geral'    ?'selected':''}>Licença Geral</option>
          <option value="ordenacao" ${p.licenca==='ordenacao'?'selected':''}>Ordenado</option>
          <option value="emerito"   ${p.licenca==='emerito'  ?'selected':''}>Pastor Emérito</option>
        </select></div>
      <div class="form-group col-span-2"><label class="form-label">Observações</label>
        <textarea id="f-obs" class="form-input" rows="2">${esc(p.obs||'')}</textarea></div>
    </div>`;
  openModal((docId ? 'Editar' : 'Novo') + ' Pastor', body,
    `<button class="btn btn-outline btn-sm" onclick="closeModal()">Cancelar</button>
     <button class="btn btn-primary btn-sm" onclick="savePastor('${docId||''}')">Salvar</button>`
  );
}

async function savePastor(docId) {
  const data = {
    nome:       val('f-nome'),
    cpf:        val('f-cpf'),
    nascimento: val('f-nascimento'),
    telefone:   val('f-telefone'),
    email:      val('f-email'),
    districtId: val('f-districtId'),
    churchId:   val('f-churchId'),
    licenca:    val('f-licenca'),
    obs:        val('f-obs'),
    updatedAt:  new Date().toISOString(),
  };
  if (!data.nome) return showToast('Nome é obrigatório.','error');
  try {
    if (docId) {
      const { error } = await supabase.from('pastores').update(data).eq('id', docId);
      if (error) throw error;
    } else {
      data.createdAt = new Date().toISOString();
      const { error } = await supabase.from('pastores').insert(data);
      if (error) throw error;
    }
    showToast('Pastor salvo com sucesso!','success');
    closeModal();
    allPastores = [];
    loadPastores();
  } catch(e) { showToast(e.message,'error'); }
}

// =====================================================================
// IGREJAS
// =====================================================================

async function loadIgrejas() {
  id('igrejas-tbody').innerHTML = loadingRow(6);
  try {
    if (!allDistritos.length) {
      const { data } = await supabase.from('distritos').select('*');
      allDistritos = data || [];
    }
    const { data } = await scopedQuery('igrejas').order('nome');
    allIgrejas = data || [];
    populateDistritoSelects();
    populateIgrejaSelect();
    renderIgrejas(allIgrejas);
  } catch(e) { showToast(e.message,'error'); }
}

function renderIgrejas(list) {
  const tbody = id('igrejas-tbody');
  if (!list.length) { tbody.innerHTML = emptyRow(6,'Nenhuma igreja encontrada'); return; }
  tbody.innerHTML = list.map(i => {
    const dist    = allDistritos.find(d => d.id === i.districtId);
    const pastor  = allPastores.find(p => p.id === i.pastorId);
    const membros = allMembros.filter(m => m.churchId === i.id).length;
    return `<tr>
      <td class="font-semibold">${esc(i.nome)}</td>
      <td>${esc(i.cidade||'')}${i.estado?' / '+esc(i.estado):''}</td>
      <td>${esc(dist?.nome||'–')}</td>
      <td>${esc(pastor?.nome||'–')}</td>
      <td><span class="badge badge-green">${membros}</span></td>
      <td><div class="flex gap-1">
        <button class="btn btn-outline btn-sm" onclick="openIgrejaForm('${i.id}')">Editar</button>
        ${canDelete(i)?`<button class="btn btn-danger btn-sm" onclick="confirmDelete('igrejas','${i.id}','${esc(i.nome)}')">×</button>`:''}
      </div></td>
    </tr>`;
  }).join('');
}

function filterIgrejas() {
  const q    = val('igreja-search').toLowerCase();
  const dist = val('igreja-filter-dist');
  const list = allIgrejas.filter(i =>
    (!q    || i.nome?.toLowerCase().includes(q) || i.cidade?.toLowerCase().includes(q)) &&
    (!dist || i.districtId === dist)
  );
  renderIgrejas(list);
}

function openIgrejaForm(docId) {
  const ig = docId ? allIgrejas.find(x => x.id === docId) : {};
  const distOptions = allDistritos.map(d =>
    `<option value="${d.id}" ${ig.districtId===d.id?'selected':''}>${esc(d.nome)}</option>`).join('');
  const pastOptions = allPastores.map(p =>
    `<option value="${p.id}" ${ig.pastorId===p.id?'selected':''}>${esc(p.nome)}</option>`).join('');
  const body = `
    <div class="grid grid-cols-2 gap-3">
      <div class="form-group col-span-2"><label class="form-label">Nome da Igreja *</label>
        <input id="f-nome" class="form-input" value="${esc(ig.nome||'')}"></div>
      <div class="form-group"><label class="form-label">Cidade</label>
        <input id="f-cidade" class="form-input" value="${esc(ig.cidade||'')}"></div>
      <div class="form-group"><label class="form-label">Estado</label>
        <input id="f-estado" class="form-input" value="${esc(ig.estado||'')}" placeholder="ex: SP"></div>
      <div class="form-group col-span-2"><label class="form-label">Endereço</label>
        <input id="f-endereco" class="form-input" value="${esc(ig.endereco||'')}"></div>
      <div class="form-group"><label class="form-label">Distrito</label>
        <select id="f-districtId" class="form-input"><option value="">Selecione</option>${distOptions}</select></div>
      <div class="form-group"><label class="form-label">Pastor responsável</label>
        <select id="f-pastorId" class="form-input"><option value="">Selecione</option>${pastOptions}</select></div>
      <div class="form-group"><label class="form-label">Data de fundação</label>
        <input id="f-fundacao" type="date" class="form-input" value="${ig.fundacao||''}"></div>
      <div class="form-group"><label class="form-label">Status</label>
        <select id="f-status" class="form-input">
          <option value="ativa"   ${ig.status==='ativa'  ?'selected':''}>Ativa</option>
          <option value="filial"  ${ig.status==='filial' ?'selected':''}>Filial</option>
          <option value="inativa" ${ig.status==='inativa'?'selected':''}>Inativa</option>
        </select></div>
    </div>`;
  openModal((docId ? 'Editar' : 'Nova') + ' Igreja', body,
    `<button class="btn btn-outline btn-sm" onclick="closeModal()">Cancelar</button>
     <button class="btn btn-primary btn-sm" onclick="saveIgreja('${docId||''}')">Salvar</button>`
  );
}

async function saveIgreja(docId) {
  const data = {
    nome:       val('f-nome'),
    cidade:     val('f-cidade'),
    estado:     val('f-estado'),
    endereco:   val('f-endereco'),
    districtId: val('f-districtId'),
    pastorId:   val('f-pastorId'),
    fundacao:   val('f-fundacao'),
    status:     val('f-status'),
    updatedAt:  new Date().toISOString(),
  };
  if (!data.nome) return showToast('Nome é obrigatório.','error');
  try {
    if (docId) {
      const { error } = await supabase.from('igrejas').update(data).eq('id', docId);
      if (error) throw error;
    } else {
      data.createdAt = new Date().toISOString();
      const { error } = await supabase.from('igrejas').insert(data);
      if (error) throw error;
    }
    showToast('Igreja salva!','success');
    closeModal();
    allIgrejas = [];
    loadIgrejas();
  } catch(e) { showToast(e.message,'error'); }
}

// =====================================================================
// MEMBROS
// =====================================================================

async function loadMembros() {
  id('membros-tbody').innerHTML = loadingRow(6);
  try {
    if (!allIgrejas.length) {
      const { data } = await scopedQuery('igrejas');
      allIgrejas = data || [];
      populateIgrejaSelect();
    }
    const { data } = await scopedQuery('membros').order('nome');
    allMembros = data || [];
    renderMembros(allMembros);
  } catch(e) { showToast(e.message,'error'); }
}

function renderMembros(list) {
  const tbody = id('membros-tbody');
  if (!list.length) { tbody.innerHTML = emptyRow(6,'Nenhum membro encontrado'); return; }
  const tipoBadge = { membro:'badge-blue', congregado:'badge-yellow', visitante:'badge-gray' };
  tbody.innerHTML = list.map(m => {
    const ig = allIgrejas.find(i => i.id === m.churchId);
    return `<tr>
      <td class="font-semibold">${esc(m.nome)}</td>
      <td>${esc(ig?.nome||'–')}</td>
      <td><span class="badge ${tipoBadge[m.tipo]||'badge-gray'}">${capitalize(m.tipo||'–')}</span></td>
      <td class="text-xs">${m.batismo||'–'}</td>
      <td class="text-xs">${esc(m.telefone||'–')}</td>
      <td><div class="flex gap-1">
        <button class="btn btn-outline btn-sm" onclick="openMembroForm('${m.id}')">Editar</button>
        ${canDelete(m)?`<button class="btn btn-danger btn-sm" onclick="confirmDelete('membros','${m.id}','${esc(m.nome)}')">×</button>`:''}
      </div></td>
    </tr>`;
  }).join('');
}

function filterMembros() {
  const q  = val('membro-search').toLowerCase();
  const tp = val('membro-filter-tipo');
  const ig = val('membro-filter-ig');
  const list = allMembros.filter(m =>
    (!q  || m.nome?.toLowerCase().includes(q)) &&
    (!tp || m.tipo === tp) &&
    (!ig || m.churchId === ig)
  );
  renderMembros(list);
}

function openMembroForm(docId) {
  const m = docId ? allMembros.find(x => x.id === docId) : {};
  const igOptions = allIgrejas.map(i =>
    `<option value="${i.id}" ${m.churchId===i.id?'selected':''}>${esc(i.nome)}</option>`).join('');
  const body = `
    <div class="grid grid-cols-2 gap-3">
      <div class="form-group col-span-2"><label class="form-label">Nome completo *</label>
        <input id="f-nome" class="form-input" value="${esc(m.nome||'')}"></div>
      <div class="form-group"><label class="form-label">Igreja</label>
        <select id="f-churchId" class="form-input"><option value="">Selecione</option>${igOptions}</select></div>
      <div class="form-group"><label class="form-label">Tipo</label>
        <select id="f-tipo" class="form-input">
          <option value="membro"     ${m.tipo==='membro'    ?'selected':''}>Membro</option>
          <option value="congregado" ${m.tipo==='congregado'?'selected':''}>Congregado</option>
          <option value="visitante"  ${m.tipo==='visitante' ?'selected':''}>Visitante</option>
        </select></div>
      <div class="form-group"><label class="form-label">Data de batismo</label>
        <input id="f-batismo" type="date" class="form-input" value="${m.batismo||''}"></div>
      <div class="form-group"><label class="form-label">Telefone</label>
        <input id="f-telefone" class="form-input" value="${esc(m.telefone||'')}"></div>
      <div class="form-group"><label class="form-label">E-mail</label>
        <input id="f-email" type="email" class="form-input" value="${esc(m.email||'')}"></div>
      <div class="form-group col-span-2"><label class="form-label">Endereço</label>
        <input id="f-endereco" class="form-input" value="${esc(m.endereco||'')}"></div>
    </div>`;
  openModal((docId?'Editar':'Novo') + ' Membro', body,
    `<button class="btn btn-outline btn-sm" onclick="closeModal()">Cancelar</button>
     <button class="btn btn-primary btn-sm" onclick="saveMembro('${docId||''}')">Salvar</button>`
  );
}

async function saveMembro(docId) {
  const data = {
    nome:      val('f-nome'),
    churchId:  val('f-churchId'),
    tipo:      val('f-tipo'),
    batismo:   val('f-batismo'),
    telefone:  val('f-telefone'),
    email:     val('f-email'),
    endereco:  val('f-endereco'),
    updatedAt: new Date().toISOString(),
  };
  if (!data.churchId) {
    const ig = allIgrejas.find(i => i.id === currentUser.churchId);
    if (ig) { data.churchId = ig.id; data.districtId = ig.districtId; }
  } else {
    const ig = allIgrejas.find(i => i.id === data.churchId);
    if (ig) data.districtId = ig.districtId;
  }
  if (!data.nome) return showToast('Nome é obrigatório.','error');
  try {
    if (docId) {
      const { error } = await supabase.from('membros').update(data).eq('id', docId);
      if (error) throw error;
    } else {
      data.createdAt = new Date().toISOString();
      const { error } = await supabase.from('membros').insert(data);
      if (error) throw error;
    }
    showToast('Membro salvo!','success');
    closeModal();
    allMembros = [];
    loadMembros();
  } catch(e) { showToast(e.message,'error'); }
}

// =====================================================================
// LICENÇAS
// =====================================================================

async function loadLicencas() {
  id('licencas-tbody').innerHTML = loadingRow(6);
  try {
    if (!allPastores.length) {
      const { data } = await scopedQuery('pastores');
      allPastores = data || [];
    }
    let q = scopedQuery('licencas').order('createdAt', { ascending: false });
    if (licencasFilter) q = scopedQuery('licencas').eq('status', licencasFilter).order('createdAt', { ascending: false });
    const { data: list, error } = await q;
    if (error) throw error;
    renderLicencas(list || []);
  } catch(e) { showToast(e.message,'error'); }
}

function filterLicencas(status, btn) {
  licencasFilter = status;
  document.querySelectorAll('#section-licencas .btn').forEach(b => b.className = 'btn btn-outline btn-sm');
  if (btn) btn.className = 'btn btn-primary btn-sm';
  loadLicencas();
}

function renderLicencas(list) {
  const tbody = id('licencas-tbody');
  if (!list.length) { tbody.innerHTML = emptyRow(6,'Nenhuma licença encontrada'); return; }
  tbody.innerHTML = list.map(l => {
    const p = allPastores.find(x => x.id === l.pastorId);
    const d = allDistritos.find(x => x.id === l.districtId);
    const sBadge = { pendente:'badge-yellow', aprovado:'badge-green', rejeitado:'badge-red' };
    const licLabel = { local:'Lic. Local', geral:'Lic. Geral', ordenacao:'Ordenação' };
    const podeAprovar = currentUser.role !== 'local';
    return `<tr>
      <td class="font-semibold">${esc(p?.nome||l.pastorNome||'–')}</td>
      <td>${licLabel[l.tipoLicenca]||esc(l.tipoLicenca||'–')}</td>
      <td>${esc(d?.nome||'–')}</td>
      <td class="text-xs">${formatDate(l.createdAt)}</td>
      <td><span class="badge ${sBadge[l.status]||'badge-gray'}">${capitalize(l.status||'–')}</span></td>
      <td><div class="flex gap-1">
        ${podeAprovar && l.status==='pendente' ? `
          <button class="btn btn-success btn-sm" onclick="aprovarLicenca('${l.id}')">Aprovar</button>
          <button class="btn btn-danger btn-sm"  onclick="rejeitarLicenca('${l.id}')">Rejeitar</button>
        ` : ''}
        <button class="btn btn-outline btn-sm" onclick="viewLicenca('${l.id}')">Ver</button>
      </div></td>
    </tr>`;
  }).join('');
}

function openLicencaForm() {
  if (!allPastores.length) { showToast('Carregue os pastores primeiro.','error'); return; }
  const pastOptions = allPastores.map(p =>
    `<option value="${p.id}" data-dist="${p.districtId}">${esc(p.nome)}</option>`).join('');
  const body = `
    <div class="grid gap-3">
      <div class="form-group"><label class="form-label">Pastor *</label>
        <select id="f-pastorId" class="form-input"><option value="">Selecione</option>${pastOptions}</select></div>
      <div class="form-group"><label class="form-label">Tipo de licença solicitado *</label>
        <select id="f-tipoLicenca" class="form-input">
          <option value="">Selecione</option>
          <option value="local">Licença Local</option>
          <option value="geral">Licença Geral</option>
          <option value="ordenacao">Ordenação</option>
        </select></div>
      <div class="form-group"><label class="form-label">Justificativa</label>
        <textarea id="f-justificativa" class="form-input" rows="3" placeholder="Motivo da solicitação..."></textarea></div>
      <div class="form-group"><label class="form-label">Link de documentos (Drive)</label>
        <input id="f-driveUrl" class="form-input" placeholder="https://drive.google.com/..."></div>
    </div>`;
  openModal('Solicitar Licença Ministerial', body,
    `<button class="btn btn-outline btn-sm" onclick="closeModal()">Cancelar</button>
     <button class="btn btn-primary btn-sm" onclick="saveLicenca()">Enviar solicitação</button>`
  );
}

async function saveLicenca() {
  const pastorId = val('f-pastorId');
  const tipo     = val('f-tipoLicenca');
  if (!pastorId || !tipo) return showToast('Selecione pastor e tipo de licença.','error');
  const pastor = allPastores.find(p => p.id === pastorId);
  try {
    const { error } = await supabase.from('licencas').insert({
      pastorId, pastorNome: pastor?.nome||'',
      tipoLicenca: tipo,
      districtId:  pastor?.districtId || currentUser.districtId || '',
      churchId:    pastor?.churchId   || currentUser.churchId   || '',
      justificativa: val('f-justificativa'),
      driveUrl:    val('f-driveUrl'),
      status:      'pendente',
      solicitadoPor: currentUser.uid,
      createdAt:   new Date().toISOString(),
    });
    if (error) throw error;
    showToast('Solicitação enviada!','success');
    closeModal();
    loadLicencas();
  } catch(e) { showToast(e.message,'error'); }
}

async function aprovarLicenca(docId) {
  if (!confirm('Aprovar esta solicitação de licença?')) return;
  try {
    const { error: upErr } = await supabase.from('licencas').update({
      status: 'aprovado',
      aprovadoPor: currentUser.uid,
      aprovadoEm: new Date().toISOString(),
    }).eq('id', docId);
    if (upErr) throw upErr;

    const { data: l } = await supabase.from('licencas').select('*').eq('id', docId).single();
    if (l?.pastorId) {
      await supabase.from('pastores').update({ licenca: l.tipoLicenca }).eq('id', l.pastorId);
    }
    showToast('Licença aprovada!','success');
    loadLicencas();
  } catch(e) { showToast(e.message,'error'); }
}

async function rejeitarLicenca(docId) {
  if (!confirm('Rejeitar esta solicitação?')) return;
  try {
    const { error } = await supabase.from('licencas').update({
      status: 'rejeitado',
      rejeitadoPor: currentUser.uid,
      rejeitadoEm: new Date().toISOString(),
    }).eq('id', docId);
    if (error) throw error;
    showToast('Solicitação rejeitada.','info');
    loadLicencas();
  } catch(e) { showToast(e.message,'error'); }
}

async function viewLicenca(docId) {
  const { data: l, error } = await supabase.from('licencas').select('*').eq('id', docId).single();
  if (error) return showToast(error.message,'error');
  const licLabel = { local:'Licença Local', geral:'Licença Geral', ordenacao:'Ordenação' };
  const body = `
    <div class="space-y-2 text-sm">
      <div><span class="font-semibold text-slate-600">Pastor:</span> ${esc(l.pastorNome||'–')}</div>
      <div><span class="font-semibold text-slate-600">Tipo:</span> ${licLabel[l.tipoLicenca]||l.tipoLicenca}</div>
      <div><span class="font-semibold text-slate-600">Justificativa:</span> ${esc(l.justificativa||'–')}</div>
      ${l.driveUrl?`<div><span class="font-semibold text-slate-600">Documentos:</span> <a href="${l.driveUrl}" target="_blank" class="text-blue-600 hover:underline">Abrir no Drive</a></div>`:''}
      <div><span class="font-semibold text-slate-600">Status:</span> ${capitalize(l.status)}</div>
    </div>`;
  openModal('Detalhes da Licença', body, `<button class="btn btn-outline btn-sm" onclick="closeModal()">Fechar</button>`);
}

// =====================================================================
// TRANSFERÊNCIAS
// =====================================================================

async function loadTransferencias() {
  id('transferencias-tbody').innerHTML = loadingRow(6);
  try {
    if (!allPastores.length) {
      const { data } = await scopedQuery('pastores');
      allPastores = data || [];
    }
    if (!allIgrejas.length) {
      const { data } = await scopedQuery('igrejas');
      allIgrejas = data || [];
    }
    let q = supabase.from('transferencias').select('*').order('createdAt', { ascending: false });
    if (transFilter) q = supabase.from('transferencias').select('*').eq('status', transFilter).order('createdAt', { ascending: false });
    const { data: list, error } = await q;
    if (error) throw error;
    renderTransferencias(list || []);
  } catch(e) { showToast(e.message,'error'); }
}

function filterTransferencias(status, btn) {
  transFilter = status;
  document.querySelectorAll('#section-transferencias .btn').forEach(b => b.className = 'btn btn-outline btn-sm');
  if (btn) btn.className = 'btn btn-primary btn-sm';
  loadTransferencias();
}

function renderTransferencias(list) {
  const tbody = id('transferencias-tbody');
  if (!list.length) { tbody.innerHTML = emptyRow(6,'Nenhuma transferência encontrada'); return; }
  const sBadge = { pendente:'badge-yellow', aprovado:'badge-green', rejeitado:'badge-red' };
  tbody.innerHTML = list.map(t => {
    const pastor = allPastores.find(p => p.id === t.pastorId);
    const igOri  = allIgrejas.find(i => i.id === t.igrejaOrigemId);
    const igDest = allIgrejas.find(i => i.id === t.igrejaDestinoId);
    const podeAprovar = ['supervisor','nacional'].includes(currentUser.role);
    return `<tr>
      <td class="font-semibold">${esc(pastor?.nome||t.pastorNome||'–')}</td>
      <td>${esc(igOri?.nome||'–')}</td>
      <td>${esc(igDest?.nome||'–')}</td>
      <td class="text-xs">${formatDate(t.createdAt)}</td>
      <td><span class="badge ${sBadge[t.status]||'badge-gray'}">${capitalize(t.status||'–')}</span></td>
      <td><div class="flex gap-1">
        ${podeAprovar && t.status==='pendente' ? `
          <button class="btn btn-success btn-sm" onclick="aprovarTransferencia('${t.id}')">Aprovar</button>
          <button class="btn btn-danger btn-sm"  onclick="rejeitarTransferencia('${t.id}')">Rejeitar</button>
        ` : ''}
      </div></td>
    </tr>`;
  }).join('');
}

function openTransferenciaForm() {
  if (!allPastores.length || !allIgrejas.length) {
    showToast('Carregue pastores e igrejas primeiro.','error'); return;
  }
  const pastOptions = allPastores.map(p =>
    `<option value="${p.id}">${esc(p.nome)}</option>`).join('');
  const igOptions = allIgrejas.map(i =>
    `<option value="${i.id}">${esc(i.nome)}</option>`).join('');
  const body = `
    <div class="grid gap-3">
      <div class="form-group"><label class="form-label">Pastor *</label>
        <select id="f-pastorId" class="form-input"><option value="">Selecione</option>${pastOptions}</select></div>
      <div class="form-group"><label class="form-label">Igreja de Origem *</label>
        <select id="f-igrejaOrigemId" class="form-input"><option value="">Selecione</option>${igOptions}</select></div>
      <div class="form-group"><label class="form-label">Igreja de Destino *</label>
        <select id="f-igrejaDestinoId" class="form-input"><option value="">Selecione</option>${igOptions}</select></div>
      <div class="form-group"><label class="form-label">Motivo</label>
        <textarea id="f-motivo" class="form-input" rows="3"></textarea></div>
    </div>`;
  openModal('Solicitar Transferência', body,
    `<button class="btn btn-outline btn-sm" onclick="closeModal()">Cancelar</button>
     <button class="btn btn-primary btn-sm" onclick="saveTransferencia()">Enviar</button>`
  );
}

async function saveTransferencia() {
  const pastorId        = val('f-pastorId');
  const igrejaOrigemId  = val('f-igrejaOrigemId');
  const igrejaDestinoId = val('f-igrejaDestinoId');
  if (!pastorId || !igrejaOrigemId || !igrejaDestinoId)
    return showToast('Preencha todos os campos obrigatórios.','error');
  const pastor = allPastores.find(p => p.id === pastorId);
  try {
    const { error } = await supabase.from('transferencias').insert({
      pastorId, pastorNome: pastor?.nome||'',
      igrejaOrigemId, igrejaDestinoId,
      motivo: val('f-motivo'),
      status: 'pendente',
      solicitadoPor: currentUser.uid,
      createdAt: new Date().toISOString(),
    });
    if (error) throw error;
    showToast('Transferência solicitada!','success');
    closeModal();
    loadTransferencias();
  } catch(e) { showToast(e.message,'error'); }
}

async function aprovarTransferencia(docId) {
  if (!confirm('Aprovar esta transferência?')) return;
  try {
    const { data: t } = await supabase.from('transferencias').select('*').eq('id', docId).single();
    const { error: upErr } = await supabase.from('transferencias').update({
      status: 'aprovado',
      aprovadoPor: currentUser.uid,
      aprovadoEm: new Date().toISOString(),
    }).eq('id', docId);
    if (upErr) throw upErr;

    if (t?.pastorId && t?.igrejaDestinoId) {
      const igDest = allIgrejas.find(i => i.id === t.igrejaDestinoId);
      await supabase.from('pastores').update({
        churchId:   t.igrejaDestinoId,
        districtId: igDest?.districtId || '',
      }).eq('id', t.pastorId);
    }
    showToast('Transferência aprovada!','success');
    allPastores = [];
    loadTransferencias();
  } catch(e) { showToast(e.message,'error'); }
}

async function rejeitarTransferencia(docId) {
  if (!confirm('Rejeitar esta transferência?')) return;
  try {
    const { error } = await supabase.from('transferencias').update({
      status: 'rejeitado',
      rejeitadoPor: currentUser.uid,
      rejeitadoEm: new Date().toISOString(),
    }).eq('id', docId);
    if (error) throw error;
    showToast('Transferência rejeitada.','info');
    loadTransferencias();
  } catch(e) { showToast(e.message,'error'); }
}

// =====================================================================
// ESTATÍSTICAS — Sync em tempo real
// =====================================================================

function populateMonthFilter() {
  const sel = id('est-filter-month');
  if (!sel) return;
  sel.innerHTML = '';
  const now = new Date();
  for (let i = 0; i < 12; i++) {
    const d   = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
    const label = `${MESES[d.getMonth()]} ${d.getFullYear()}`;
    sel.innerHTML += `<option value="${key}" ${i===0?'selected':''}>${label}</option>`;
  }
}

async function loadEstatisticas() {
  id('estatisticas-tbody').innerHTML = loadingRow(8);
  try {
    if (!allIgrejas.length) {
      const { data } = await scopedQuery('igrejas');
      allIgrejas = data || [];
    }
    if (!allDistritos.length) {
      const { data } = await supabase.from('distritos').select('*');
      allDistritos = data || [];
    }
    const periodo = val('est-filter-month');
    const distFil = val('est-dist');

    let q = supabase.from('estatisticas').select('*').eq('periodo', periodo);
    if (currentUser.role === 'distrital') q = q.eq('districtId', currentUser.districtId);
    if (currentUser.role === 'local')     q = q.eq('churchId',   currentUser.churchId);
    if (distFil) q = q.eq('districtId', distFil);

    const { data: list, error } = await q;
    if (error) throw error;

    let totMembros=0, totBatismos=0, totRecon=0, totPresenca=0, n=0;
    (list||[]).forEach(e => {
      totMembros  += e.membros||0;
      totBatismos += e.batismos||0;
      totRecon    += e.reconciliacoes||0;
      totPresenca += e.presencaMedia||0;
      n++;
    });
    id('est-total-membros').textContent        = totMembros;
    id('est-total-batismos').textContent       = totBatismos;
    id('est-total-reconciliacoes').textContent = totRecon;
    id('est-media-presenca').textContent       = n ? Math.round(totPresenca/n) : 0;

    const tbody = id('estatisticas-tbody');
    if (!list || !list.length) {
      tbody.innerHTML = emptyRow(8,'Nenhum relatório para este período');
    } else {
      tbody.innerHTML = list.map(e => {
        const ig   = allIgrejas.find(i => i.id === e.churchId);
        const dist = allDistritos.find(d => d.id === e.districtId);
        return `<tr>
          <td class="font-semibold">${esc(ig?.nome||e.churchId||'–')}</td>
          <td>${esc(dist?.nome||'–')}</td>
          <td>${e.membros||0}</td>
          <td>${e.congregados||0}</td>
          <td><span class="badge badge-green">${e.batismos||0}</span></td>
          <td>${e.reconciliacoes||0}</td>
          <td>${e.presencaMedia||0}</td>
          <td class="text-xs">${formatDate(e.createdAt)}</td>
        </tr>`;
      }).join('');
    }

    await renderEstatisticasCharts();
    populateDistritoSelects();
  } catch(e) { showToast(e.message,'error'); }
}

async function renderEstatisticasCharts() {
  const now = new Date();
  const labels = [];
  const batData = [], memData = [];
  for (let i = 5; i >= 0; i--) {
    const d   = new Date(now.getFullYear(), now.getMonth()-i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
    labels.push(MESES[d.getMonth()].slice(0,3));
    let q = supabase.from('estatisticas').select('batismos,membros').eq('periodo', key);
    if (currentUser.role === 'distrital') q = q.eq('districtId', currentUser.districtId);
    if (currentUser.role === 'local')     q = q.eq('churchId',   currentUser.churchId);
    const { data: snap } = await q;
    let b=0, m=0;
    (snap||[]).forEach(doc => { b += doc.batismos||0; m += doc.membros||0; });
    batData.push(b); memData.push(m);
  }

  if (charts['batismos'])     charts['batismos'].destroy();
  if (charts['membros-stat']) charts['membros-stat'].destroy();

  const batCtx = id('chart-batismos').getContext('2d');
  charts['batismos'] = new Chart(batCtx, {
    type: 'bar',
    data: { labels, datasets: [{ label:'Batismos', data:batData, backgroundColor:'#16a34a', borderRadius:5 }] },
    options: { responsive:true, maintainAspectRatio:false,
      plugins:{legend:{display:false}},
      scales:{y:{beginAtZero:true,grid:{color:'#f1f5f9'},ticks:{color:'#94a3b8',font:{size:11}}},
              x:{grid:{display:false},ticks:{color:'#94a3b8',font:{size:11}}}} }
  });

  const memCtx = id('chart-membros-stat').getContext('2d');
  charts['membros-stat'] = new Chart(memCtx, {
    type: 'bar',
    data: { labels, datasets: [{ label:'Membros', data:memData, backgroundColor:'#2563eb', borderRadius:5 }] },
    options: { responsive:true, maintainAspectRatio:false,
      plugins:{legend:{display:false}},
      scales:{y:{beginAtZero:true,grid:{color:'#f1f5f9'},ticks:{color:'#94a3b8',font:{size:11}}},
              x:{grid:{display:false},ticks:{color:'#94a3b8',font:{size:11}}}} }
  });
}

function openEstatisticaForm() {
  let igOptions = '';
  if (currentUser.role === 'local') {
    const ig = allIgrejas.find(i => i.id === currentUser.churchId);
    igOptions = ig ? `<option value="${ig.id}" selected>${esc(ig.nome)}</option>` : '';
  } else {
    igOptions = allIgrejas.map(i =>
      `<option value="${i.id}">${esc(i.nome)}</option>`).join('');
  }
  const now = new Date();
  const periodoDefault = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
  const body = `
    <div class="grid grid-cols-2 gap-3">
      <div class="form-group col-span-2"><label class="form-label">Igreja *</label>
        <select id="f-churchId" class="form-input" ${currentUser.role==='local'?'disabled':''}>
          <option value="">Selecione</option>${igOptions}
        </select></div>
      <div class="form-group col-span-2"><label class="form-label">Período (mês/ano) *</label>
        <input id="f-periodo" type="month" class="form-input" value="${periodoDefault}"></div>
      <div class="form-group"><label class="form-label">Membros</label>
        <input id="f-membros" type="number" min="0" class="form-input" value="0"></div>
      <div class="form-group"><label class="form-label">Congregados</label>
        <input id="f-congregados" type="number" min="0" class="form-input" value="0"></div>
      <div class="form-group"><label class="form-label">Batismos</label>
        <input id="f-batismos" type="number" min="0" class="form-input" value="0"></div>
      <div class="form-group"><label class="form-label">Reconciliações</label>
        <input id="f-reconciliacoes" type="number" min="0" class="form-input" value="0"></div>
      <div class="form-group"><label class="form-label">Presença média (cultos)</label>
        <input id="f-presencaMedia" type="number" min="0" class="form-input" value="0"></div>
      <div class="form-group"><label class="form-label">Novos convertidos</label>
        <input id="f-convertidos" type="number" min="0" class="form-input" value="0"></div>
    </div>`;
  openModal('Relatório Mensal de Estatísticas', body,
    `<button class="btn btn-outline btn-sm" onclick="closeModal()">Cancelar</button>
     <button class="btn btn-success btn-sm" onclick="saveEstatistica()">Enviar Relatório</button>`
  );
}

async function saveEstatistica() {
  let churchId = val('f-churchId') || currentUser.churchId;
  if (!churchId) return showToast('Selecione a igreja.','error');
  const ig = allIgrejas.find(i => i.id === churchId);
  const periodo = val('f-periodo');
  if (!periodo) return showToast('Informe o período.','error');

  const docId = `${periodo}_${churchId}`;
  const data = {
    id:             docId,
    churchId,
    districtId:     ig?.districtId || currentUser.districtId || '',
    periodo,
    membros:        parseInt(val('f-membros'))        || 0,
    congregados:    parseInt(val('f-congregados'))    || 0,
    batismos:       parseInt(val('f-batismos'))       || 0,
    reconciliacoes: parseInt(val('f-reconciliacoes')) || 0,
    presencaMedia:  parseInt(val('f-presencaMedia'))  || 0,
    convertidos:    parseInt(val('f-convertidos'))    || 0,
    enviadoPor:     currentUser.uid,
    createdAt:      new Date().toISOString(),
  };
  try {
    const { error } = await supabase.from('estatisticas').upsert(data, { onConflict: 'id' });
    if (error) throw error;
    showToast('Relatório enviado! Estatísticas atualizadas em tempo real.','success');
    closeModal();
    loadEstatisticas();
  } catch(e) { showToast(e.message,'error'); }
}

// =====================================================================
// ATAS
// =====================================================================

async function loadAtas() {
  id('atas-grid').innerHTML = '<div class="col-span-3 text-center py-10 text-slate-400">Carregando...</div>';
  try {
    let q = supabase.from('atas').select('*').order('data', { ascending: false });
    if (currentUser.role === 'distrital') q = q.eq('districtId', currentUser.districtId);
    if (currentUser.role === 'local')     q = q.eq('churchId',   currentUser.churchId);
    const { data: snap, error } = await q;
    if (error) throw error;
    let list = snap || [];
    if (atasFilter) list = list.filter(a => a.tipo === atasFilter);
    renderAtas(list);
  } catch(e) { showToast(e.message,'error'); }
}

function filterAtas() {
  atasFilter = val('ata-filter-tipo');
  loadAtas();
}

function renderAtas(list) {
  const grid = id('atas-grid');
  if (!list.length) { grid.innerHTML = '<div class="col-span-3 text-center py-10 text-slate-400">Nenhuma ata encontrada</div>'; return; }
  const tipoBadge = { nacional:'badge-red', distrital:'badge-blue', local:'badge-green' };
  grid.innerHTML = list.map(a => `
    <div class="page-card hover:shadow-md transition-shadow cursor-pointer" onclick="viewAta('${a.id}')">
      <div class="p-4">
        <div class="flex items-start justify-between mb-2">
          <span class="badge ${tipoBadge[a.tipo]||'badge-gray'} text-xs">${capitalize(a.tipo||'–')}</span>
          <span class="text-xs text-slate-400">${a.data||'–'}</span>
        </div>
        <h3 class="font-semibold text-slate-800 text-sm mb-1">${esc(a.titulo||'Sem título')}</h3>
        <p class="text-xs text-slate-500 line-clamp-2">${esc(a.resumo||'')}</p>
        ${a.driveUrl?`<a href="${a.driveUrl}" target="_blank" class="text-xs text-blue-600 hover:underline mt-2 block" onclick="event.stopPropagation()">Abrir documento →</a>`:''}
      </div>
    </div>`).join('');
}

function openAtaForm() {
  const distOptions = allDistritos.map(d =>
    `<option value="${d.id}">${esc(d.nome)}</option>`).join('');
  const igOptions = allIgrejas.map(i =>
    `<option value="${i.id}">${esc(i.nome)}</option>`).join('');
  const body = `
    <div class="grid gap-3">
      <div class="form-group"><label class="form-label">Título *</label>
        <input id="f-titulo" class="form-input" placeholder="Ex: Ata da Assembleia Nacional 2025"></div>
      <div class="grid grid-cols-2 gap-3">
        <div class="form-group"><label class="form-label">Tipo</label>
          <select id="f-tipo" class="form-input">
            <option value="local">Local</option>
            <option value="distrital">Distrital</option>
            <option value="nacional" ${currentUser.role==='nacional'?'selected':''}>Nacional</option>
          </select></div>
        <div class="form-group"><label class="form-label">Data *</label>
          <input id="f-data" type="date" class="form-input" value="${new Date().toISOString().split('T')[0]}"></div>
      </div>
      <div class="form-group"><label class="form-label">Distrito (se distrital)</label>
        <select id="f-districtId" class="form-input"><option value="">–</option>${distOptions}</select></div>
      <div class="form-group"><label class="form-label">Igreja (se local)</label>
        <select id="f-churchId" class="form-input"><option value="">–</option>${igOptions}</select></div>
      <div class="form-group"><label class="form-label">Resumo</label>
        <textarea id="f-resumo" class="form-input" rows="3" placeholder="Principais decisões..."></textarea></div>
      <div class="form-group"><label class="form-label">Link do documento (Drive)</label>
        <input id="f-driveUrl" class="form-input" placeholder="https://drive.google.com/..."></div>
    </div>`;
  openModal('Nova Ata', body,
    `<button class="btn btn-outline btn-sm" onclick="closeModal()">Cancelar</button>
     <button class="btn btn-primary btn-sm" onclick="saveAta()">Salvar Ata</button>`
  );
}

async function saveAta() {
  const titulo = val('f-titulo');
  const data   = val('f-data');
  if (!titulo || !data) return showToast('Preencha título e data.','error');
  try {
    const { error } = await supabase.from('atas').insert({
      titulo, tipo: val('f-tipo'), data,
      districtId: val('f-districtId'),
      churchId:   val('f-churchId'),
      resumo:     val('f-resumo'),
      driveUrl:   val('f-driveUrl'),
      criadoPor:  currentUser.uid,
      createdAt:  new Date().toISOString(),
    });
    if (error) throw error;
    showToast('Ata salva!','success');
    closeModal();
    loadAtas();
  } catch(e) { showToast(e.message,'error'); }
}

async function viewAta(docId) {
  const { data: a, error } = await supabase.from('atas').select('*').eq('id', docId).single();
  if (error) return showToast(error.message,'error');
  const body = `
    <div class="space-y-3 text-sm">
      <div><span class="font-semibold text-slate-600">Tipo:</span> ${capitalize(a.tipo||'–')}</div>
      <div><span class="font-semibold text-slate-600">Data:</span> ${a.data||'–'}</div>
      <div><span class="font-semibold text-slate-600">Resumo:</span><br><p class="mt-1 text-slate-600">${esc(a.resumo||'–')}</p></div>
      ${a.driveUrl?`<div><a href="${a.driveUrl}" target="_blank" class="btn btn-primary btn-sm">Abrir documento completo no Drive</a></div>`:''}
    </div>`;
  openModal(esc(a.titulo||'Ata'), body,
    `<button class="btn btn-outline btn-sm" onclick="closeModal()">Fechar</button>
     ${canDelete(a)?`<button class="btn btn-danger btn-sm" onclick="confirmDelete('atas','${docId}','${esc(a.titulo)}');closeModal()">Excluir</button>`:''}`
  );
}

// =====================================================================
// PROPRIEDADES
// =====================================================================

async function loadPropriedades() {
  id('propriedades-tbody').innerHTML = loadingRow(7);
  try {
    const { data, error } = await scopedQuery('propriedades');
    if (error) throw error;
    allPropriedades = data || [];
    renderPropriedades(allPropriedades);
  } catch(e) { showToast(e.message,'error'); }
}

function renderPropriedades(list) {
  const tbody = id('propriedades-tbody');
  if (!list.length) { tbody.innerHTML = emptyRow(7,'Nenhuma propriedade cadastrada'); return; }
  const tipoBadge = { templo:'badge-blue', 'casa pastoral':'badge-green', terreno:'badge-yellow', outro:'badge-gray' };
  const sitBadge  = { proprio:'badge-green', alugado:'badge-yellow', cedido:'badge-blue' };
  tbody.innerHTML = list.map(p => {
    const dist = allDistritos.find(d => d.id === p.districtId);
    return `<tr>
      <td class="font-semibold">${esc(p.nome)}</td>
      <td><span class="badge ${tipoBadge[p.tipo]||'badge-gray'}">${capitalize(p.tipo||'–')}</span></td>
      <td>${esc(dist?.nome||'–')}</td>
      <td>${esc(p.cidade||'–')}</td>
      <td><span class="badge ${sitBadge[p.situacao]||'badge-gray'}">${capitalize(p.situacao||'–')}</span></td>
      <td>${p.driveUrl?`<a href="${p.driveUrl}" target="_blank" class="text-blue-600 text-xs hover:underline">Ver docs</a>`:'–'}</td>
      <td><div class="flex gap-1">
        <button class="btn btn-outline btn-sm" onclick="openPropriedadeForm('${p.id}')">Editar</button>
        ${canDelete(p)?`<button class="btn btn-danger btn-sm" onclick="confirmDelete('propriedades','${p.id}','${esc(p.nome)}')">×</button>`:''}
      </div></td>
    </tr>`;
  }).join('');
}

function openPropriedadeForm(docId) {
  const p = docId ? (allPropriedades.find(x => x.id === docId) || {}) : {};
  const distOptions = allDistritos.map(d =>
    `<option value="${d.id}" ${p.districtId===d.id?'selected':''}>${esc(d.nome)}</option>`).join('');
  const body = `
    <div class="grid grid-cols-2 gap-3">
      <div class="form-group col-span-2"><label class="form-label">Nome *</label>
        <input id="f-nome" class="form-input" value="${esc(p.nome||'')}" placeholder="Ex: Templo Central São Paulo"></div>
      <div class="form-group"><label class="form-label">Tipo</label>
        <select id="f-tipo" class="form-input">
          <option value="templo"        ${p.tipo==='templo'       ?'selected':''}>Templo</option>
          <option value="casa pastoral" ${p.tipo==='casa pastoral'?'selected':''}>Casa Pastoral</option>
          <option value="terreno"       ${p.tipo==='terreno'      ?'selected':''}>Terreno</option>
          <option value="outro"         ${p.tipo==='outro'        ?'selected':''}>Outro</option>
        </select></div>
      <div class="form-group"><label class="form-label">Situação</label>
        <select id="f-situacao" class="form-input">
          <option value="proprio" ${p.situacao==='proprio'?'selected':''}>Próprio</option>
          <option value="alugado" ${p.situacao==='alugado'?'selected':''}>Alugado</option>
          <option value="cedido"  ${p.situacao==='cedido' ?'selected':''}>Cedido</option>
        </select></div>
      <div class="form-group"><label class="form-label">Distrito</label>
        <select id="f-districtId" class="form-input"><option value="">Selecione</option>${distOptions}</select></div>
      <div class="form-group"><label class="form-label">Cidade</label>
        <input id="f-cidade" class="form-input" value="${esc(p.cidade||'')}"></div>
      <div class="form-group col-span-2"><label class="form-label">Endereço</label>
        <input id="f-endereco" class="form-input" value="${esc(p.endereco||'')}"></div>
      <div class="form-group col-span-2"><label class="form-label">Link documentos (Drive)</label>
        <input id="f-driveUrl" class="form-input" value="${esc(p.driveUrl||'')}" placeholder="https://drive.google.com/..."></div>
      <div class="form-group col-span-2"><label class="form-label">Observações</label>
        <textarea id="f-obs" class="form-input" rows="2">${esc(p.obs||'')}</textarea></div>
    </div>`;
  openModal((docId?'Editar':'Nova') + ' Propriedade', body,
    `<button class="btn btn-outline btn-sm" onclick="closeModal()">Cancelar</button>
     <button class="btn btn-primary btn-sm" onclick="savePropriedade('${docId||''}')">Salvar</button>`
  );
}

async function savePropriedade(docId) {
  const data = {
    nome:       val('f-nome'),
    tipo:       val('f-tipo'),
    situacao:   val('f-situacao'),
    districtId: val('f-districtId'),
    cidade:     val('f-cidade'),
    endereco:   val('f-endereco'),
    driveUrl:   val('f-driveUrl'),
    obs:        val('f-obs'),
    updatedAt:  new Date().toISOString(),
  };
  if (!data.nome) return showToast('Nome é obrigatório.','error');
  try {
    if (docId) {
      const { error } = await supabase.from('propriedades').update(data).eq('id', docId);
      if (error) throw error;
    } else {
      data.createdAt = new Date().toISOString();
      const { error } = await supabase.from('propriedades').insert(data);
      if (error) throw error;
    }
    showToast('Propriedade salva!','success');
    closeModal();
    allPropriedades = [];
    loadPropriedades();
  } catch(e) { showToast(e.message,'error'); }
}

// =====================================================================
// DISTRITOS
// =====================================================================

async function loadDistritos() {
  id('distritos-grid').innerHTML = '<div class="col-span-3 text-center py-10 text-slate-400"><div class="spinner mx-auto mb-2"></div>Carregando...</div>';
  try {
    const { data, error } = await supabase.from('distritos').select('*').order('nome');
    if (error) throw error;
    allDistritos = data || [];
    renderDistritos(allDistritos);
  } catch(e) { showToast(e.message,'error'); }
}

function renderDistritos(list) {
  const grid = id('distritos-grid');
  if (!list.length) {
    grid.innerHTML = '<div class="col-span-3 text-center py-10 text-slate-400">Nenhum distrito cadastrado. Clique em "Novo Distrito" para começar.</div>';
    return;
  }
  grid.innerHTML = list.map(d => {
    const igrejas  = allIgrejas.filter(i => i.districtId === d.id).length;
    const pastores = allPastores.filter(p => p.districtId === d.id).length;
    const canDel   = ['supervisor','nacional'].includes(currentUser.role);
    return `<div class="page-card p-4 hover:shadow-md transition-shadow">
      <div class="flex items-start justify-between mb-3">
        <div>
          <h3 class="font-bold text-slate-800">${esc(d.nome)}</h3>
          <p class="text-xs text-slate-500 mt-0.5">Supervisor: ${esc(d.supervisor||'–')}</p>
        </div>
        <span class="badge badge-blue text-xs">Ativo</span>
      </div>
      <div class="flex gap-3 text-xs text-slate-500 mb-4">
        <span><strong class="text-slate-800">${igrejas}</strong> igrejas</span>
        <span><strong class="text-slate-800">${pastores}</strong> pastores</span>
      </div>
      <div class="flex gap-2">
        ${['supervisor','nacional','auxiliar'].includes(currentUser.role)?`<button class="btn btn-outline btn-sm flex-1" onclick="openDistritoForm('${d.id}')">Editar</button>`:''}
        ${canDel?`<button class="btn btn-danger btn-sm" onclick="confirmDelete('distritos','${d.id}','${esc(d.nome)}')">×</button>`:''}
      </div>
    </div>`;
  }).join('');
}

function openDistritoForm(docId) {
  const d = docId ? allDistritos.find(x => x.id === docId) : {};
  const body = `
    <div class="grid gap-3">
      <div class="form-group"><label class="form-label">Nome do Distrito *</label>
        <input id="f-nome" class="form-input" value="${esc(d?.nome||'')}" placeholder="Ex: Distrito 1 — São Paulo"></div>
      <div class="form-group"><label class="form-label">Supervisor</label>
        <input id="f-supervisor" class="form-input" value="${esc(d?.supervisor||'')}" placeholder="Nome do supervisor"></div>
      <div class="form-group"><label class="form-label">Observações</label>
        <textarea id="f-obs" class="form-input" rows="2">${esc(d?.obs||'')}</textarea></div>
    </div>`;
  openModal((docId?'Editar':'Novo') + ' Distrito', body,
    `<button class="btn btn-outline btn-sm" onclick="closeModal()">Cancelar</button>
     <button class="btn btn-primary btn-sm" onclick="saveDistrito('${docId||''}')">Salvar</button>`
  );
}

async function saveDistrito(docId) {
  const nome = val('f-nome');
  if (!nome) return showToast('Nome é obrigatório.','error');
  const data = {
    nome,
    supervisor: val('f-supervisor'),
    obs:        val('f-obs'),
    updatedAt:  new Date().toISOString(),
  };
  try {
    if (docId) {
      const { error } = await supabase.from('distritos').update(data).eq('id', docId);
      if (error) throw error;
    } else {
      data.createdAt = new Date().toISOString();
      const { error } = await supabase.from('distritos').insert(data);
      if (error) throw error;
    }
    showToast('Distrito salvo!','success');
    closeModal();
    allDistritos = [];
    loadDistritos();
  } catch(e) { showToast(e.message,'error'); }
}

// =====================================================================
// CASOS ESPECIAIS
// =====================================================================

async function loadCasos() {
  id('casos-tbody').innerHTML = loadingRow(6);
  try {
    let q = scopedQuery('casos').order('createdAt', { ascending: false });
    if (casosFilter) q = scopedQuery('casos').eq('status', casosFilter).order('createdAt', { ascending: false });
    const { data: list, error } = await q;
    if (error) throw error;
    renderCasos(list || []);
  } catch(e) { showToast(e.message,'error'); }
}

function filterCasos(status, btn) {
  casosFilter = status;
  document.querySelectorAll('#section-casos .btn').forEach(b => b.className = 'btn btn-outline btn-sm');
  if (btn) btn.className = 'btn btn-primary btn-sm';
  loadCasos();
}

function renderCasos(list) {
  const tbody = id('casos-tbody');
  if (!list.length) { tbody.innerHTML = emptyRow(6,'Nenhum caso encontrado'); return; }
  tbody.innerHTML = list.map(c => {
    const d = allDistritos.find(x => x.id === c.districtId);
    const sBadge = { aberto:'badge-red', 'em andamento':'badge-yellow', resolvido:'badge-green' };
    return `<tr>
      <td class="font-semibold">${esc(c.assunto||'–')}</td>
      <td>${esc(c.envolvido||'–')}</td>
      <td>${esc(d?.nome||'–')}</td>
      <td class="text-xs">${formatDate(c.createdAt)}</td>
      <td><span class="badge ${sBadge[c.status]||'badge-gray'}">${capitalize(c.status||'–')}</span></td>
      <td><div class="flex gap-1">
        <button class="btn btn-outline btn-sm" onclick="viewCaso('${c.id}')">Ver</button>
        ${canEdit(c) && c.status!=='resolvido' ?`<button class="btn btn-success btn-sm" onclick="resolverCaso('${c.id}')">Resolver</button>`:''}
      </div></td>
    </tr>`;
  }).join('');
}

function openCasoForm() {
  const distOptions = allDistritos.map(d =>
    `<option value="${d.id}" ${d.id===currentUser.districtId?'selected':''}>${esc(d.nome)}</option>`).join('');
  const body = `
    <div class="grid gap-3">
      <div class="form-group"><label class="form-label">Assunto *</label>
        <input id="f-assunto" class="form-input" placeholder="Ex: Disciplina ministerial"></div>
      <div class="form-group"><label class="form-label">Pessoa(s) envolvida(s)</label>
        <input id="f-envolvido" class="form-input"></div>
      <div class="form-group"><label class="form-label">Distrito</label>
        <select id="f-districtId" class="form-input"><option value="">Selecione</option>${distOptions}</select></div>
      <div class="form-group"><label class="form-label">Descrição</label>
        <textarea id="f-descricao" class="form-input" rows="4" placeholder="Descreva o caso com detalhes..."></textarea></div>
      <div class="form-group"><label class="form-label">Confidencialidade</label>
        <select id="f-confidencial" class="form-input">
          <option value="normal">Normal</option>
          <option value="confidencial">Confidencial (só Secretaria Nacional)</option>
        </select></div>
    </div>`;
  openModal('Registrar Caso Especial', body,
    `<button class="btn btn-outline btn-sm" onclick="closeModal()">Cancelar</button>
     <button class="btn btn-primary btn-sm" onclick="saveCaso()">Registrar</button>`
  );
}

async function saveCaso() {
  const assunto = val('f-assunto');
  if (!assunto) return showToast('Informe o assunto.','error');
  try {
    const { error } = await supabase.from('casos').insert({
      assunto, envolvido: val('f-envolvido'),
      districtId:    val('f-districtId') || currentUser.districtId || '',
      churchId:      currentUser.churchId || '',
      descricao:     val('f-descricao'),
      confidencial:  val('f-confidencial'),
      status:        'aberto',
      registradoPor: currentUser.uid,
      createdAt:     new Date().toISOString(),
    });
    if (error) throw error;
    showToast('Caso registrado!','success');
    closeModal();
    loadCasos();
  } catch(e) { showToast(e.message,'error'); }
}

async function viewCaso(docId) {
  const { data: c, error } = await supabase.from('casos').select('*').eq('id', docId).single();
  if (error) return showToast(error.message,'error');
  const body = `
    <div class="space-y-3 text-sm">
      <div><span class="font-semibold text-slate-600">Assunto:</span> ${esc(c.assunto)}</div>
      <div><span class="font-semibold text-slate-600">Envolvido:</span> ${esc(c.envolvido||'–')}</div>
      <div><span class="font-semibold text-slate-600">Status:</span> ${capitalize(c.status)}</div>
      <div><span class="font-semibold text-slate-600">Descrição:</span><br><p class="mt-1 text-slate-600 bg-slate-50 p-3 rounded-lg">${esc(c.descricao||'–')}</p></div>
    </div>`;
  openModal(esc(c.assunto), body, `<button class="btn btn-outline btn-sm" onclick="closeModal()">Fechar</button>`);
}

async function resolverCaso(docId) {
  if (!confirm('Marcar este caso como resolvido?')) return;
  try {
    const { error } = await supabase.from('casos').update({
      status: 'resolvido',
      resolvidoPor: currentUser.uid,
      resolvidoEm:  new Date().toISOString(),
    }).eq('id', docId);
    if (error) throw error;
    showToast('Caso marcado como resolvido.','success');
    loadCasos();
  } catch(e) { showToast(e.message,'error'); }
}

// =====================================================================
// USUÁRIOS (Supervisor Geral e Secretário Nacional)
// =====================================================================

async function loadUsuarios() {
  id('usuarios-tbody').innerHTML = loadingRow(6);
  if (!['supervisor','nacional'].includes(currentUser.role)) {
    id('usuarios-tbody').innerHTML = emptyRow(6,'Acesso restrito ao Secretário Nacional e Supervisor Geral.');
    return;
  }
  try {
    const { data: list, error } = await supabase.from('usuarios').select('*').order('name');
    if (error) throw error;
    renderUsuarios(list || []);
  } catch(e) { showToast(e.message,'error'); }
}

function renderUsuarios(list) {
  const tbody = id('usuarios-tbody');
  if (!list.length) { tbody.innerHTML = emptyRow(6,'Nenhum usuário cadastrado'); return; }
  tbody.innerHTML = list.map(u => {
    const rBadge = ROLE_BADGE[u.role] || '';
    const rLabel = ROLE_LABELS[u.role] || u.role || '–';
    const dist   = allDistritos.find(d => d.id === u.districtId);
    const ig     = allIgrejas.find(i => i.id === u.churchId);
    const scope  = ['nacional','supervisor','auxiliar'].includes(u.role) ? 'Brasil' :
                   u.role === 'distrital' ? (dist?.nome || u.districtId || '–') :
                   (ig?.nome || u.churchId || '–');
    return `<tr>
      <td class="font-semibold">${esc(u.name||'–')}</td>
      <td class="text-xs">${esc(u.email||'–')}</td>
      <td><span class="badge ${rBadge}">${rLabel}</span></td>
      <td class="text-xs">${esc(scope)}</td>
      <td class="text-xs">${formatDate(u.createdAt)}</td>
      <td><div class="flex gap-1">
        <button class="btn btn-outline btn-sm" onclick="openUsuarioForm('${u.id}')">Editar</button>
        ${u.id !== currentUser.uid ? `<button class="btn btn-danger btn-sm" onclick="confirmDeleteUser('${u.id}','${esc(u.name)}')">×</button>` : ''}
      </div></td>
    </tr>`;
  }).join('');
}

function openUsuarioForm(docId) {
  const u = docId ? {} : {}; // form sempre começa vazio para simplicidade
  const distOptions = allDistritos.map(d =>
    `<option value="${d.id}">${esc(d.nome)}</option>`).join('');
  const igOptions = allIgrejas.map(i =>
    `<option value="${i.id}">${esc(i.nome)}</option>`).join('');
  const isNew = !docId;
  const body = `
    <div class="grid gap-3">
      <div class="form-group"><label class="form-label">Nome completo *</label>
        <input id="f-name" class="form-input"></div>
      ${isNew ? `
      <div class="form-group"><label class="form-label">E-mail *</label>
        <input id="f-email" type="email" class="form-input"></div>
      <div class="form-group"><label class="form-label">Senha inicial *</label>
        <input id="f-password" type="password" class="form-input" placeholder="mínimo 6 caracteres"></div>
      ` : ''}
      <div class="form-group"><label class="form-label">Nível de acesso *</label>
        <select id="f-role" class="form-input" onchange="toggleUserScope(this.value)">
          <option value="pendente">Pendente (aguardando ativação)</option>
          <option value="local">Secretário Local</option>
          <option value="distrital">Secretário Distrital</option>
          <option value="auxiliar">Auxiliar</option>
          <option value="nacional">Secretário Nacional</option>
          ${currentUser.role==='supervisor'?'<option value="supervisor">Supervisor Geral</option>':''}
        </select></div>
      <div id="scope-distrito" class="form-group"><label class="form-label">Distrito</label>
        <select id="f-districtId" class="form-input"><option value="">Selecione</option>${distOptions}</select></div>
      <div id="scope-igreja" class="form-group hidden"><label class="form-label">Igreja (para secretário local)</label>
        <select id="f-churchId" class="form-input"><option value="">Selecione</option>${igOptions}</select></div>
    </div>`;
  openModal((isNew ? 'Novo' : 'Editar') + ' Usuário', body,
    `<button class="btn btn-outline btn-sm" onclick="closeModal()">Cancelar</button>
     <button class="btn btn-primary btn-sm" onclick="saveUsuario('${docId||''}')">Salvar</button>`
  );
}

function toggleUserScope(role) {
  const elDist = id('scope-distrito');
  const elIg   = id('scope-igreja');
  if (elDist) elDist.style.display = (role==='nacional'||role==='supervisor'||role==='auxiliar') ? 'none' : 'block';
  if (elIg)   elIg.style.display   = role==='local' ? 'block' : 'none';
}

async function saveUsuario(docId) {
  const name = val('f-name');
  const role = val('f-role');
  if (!name) return showToast('Nome é obrigatório.','error');

  const data = {
    name, role,
    districtId: val('f-districtId') || '',
    churchId:   val('f-churchId')   || '',
    updatedAt:  new Date().toISOString(),
  };

  try {
    if (docId) {
      const { error } = await supabase.from('usuarios').update(data).eq('id', docId);
      if (error) throw error;
      showToast('Usuário atualizado!','success');
      closeModal();
      loadUsuarios();
    } else {
      const email = val('f-email');
      const pass  = val('f-password');
      if (!email || !pass) return showToast('E-mail e senha são obrigatórios.','error');
      if (pass.length < 6) return showToast('Senha deve ter pelo menos 6 caracteres.','error');

      _adminCreatingUser = true;
      try {
        // Salvar sessão do admin antes de criar novo usuário
        const { data: { session: adminSession } } = await supabase.auth.getSession();

        // signUp cria e loga automaticamente o novo usuário (email confirm desabilitado)
        const { data: newUser, error: signUpErr } = await supabase.auth.signUp({ email, password: pass });
        if (signUpErr) throw signUpErr;

        // Inserir perfil usando a sessão do novo usuário (ainda ativa)
        const { error: insErr } = await supabase.from('usuarios').insert({
          id: newUser.user.id,
          ...data, email,
          createdAt: new Date().toISOString(),
        });
        if (insErr) throw insErr;

        // Deslogar novo usuário e restaurar sessão do admin
        await supabase.auth.signOut();
        if (adminSession) {
          await supabase.auth.setSession({
            access_token:  adminSession.access_token,
            refresh_token: adminSession.refresh_token,
          });
        }
        _adminCreatingUser = false;
        showToast('Usuário criado com sucesso!','success');
        closeModal();
        loadUsuarios();
      } catch(innerErr) {
        _adminCreatingUser = false;
        throw innerErr;
      }
    }
  } catch(e) { showToast(e.message,'error'); }
}

async function confirmDeleteUser(uid, name) {
  if (!confirm(`Remover acesso de "${name}"? O usuário não conseguirá mais entrar no sistema.`)) return;
  try {
    const { error } = await supabase.from('usuarios').delete().eq('id', uid);
    if (error) throw error;
    showToast('Acesso removido.','info');
    loadUsuarios();
  } catch(e) { showToast(e.message,'error'); }
}

// =====================================================================
// DELETE GENÉRICO
// =====================================================================

function confirmDelete(collection, docId, name) {
  openModal('Confirmar Exclusão',
    `<p class="text-slate-600">Tem certeza que deseja excluir <strong>"${esc(name)}"</strong>? Esta ação não pode ser desfeita.</p>`,
    `<button class="btn btn-outline btn-sm" onclick="closeModal()">Cancelar</button>
     <button class="btn btn-danger btn-sm" onclick="deleteDoc('${collection}','${docId}')">Excluir</button>`
  );
}

async function deleteDoc(collection, docId) {
  try {
    const { error } = await supabase.from(collection).delete().eq('id', docId);
    if (error) throw error;
    showToast('Excluído com sucesso.','success');
    closeModal();
    const active = document.querySelector('.section.active');
    if (active) loadSection(active.id.replace('section-',''));
  } catch(e) { showToast(e.message,'error'); }
}

// =====================================================================
// HELPERS DE POPULATE
// =====================================================================

function populateDistritoSelects() {
  const selects = ['pastor-filter-dist','igreja-filter-dist','est-dist'];
  selects.forEach(selId => {
    const sel = id(selId);
    if (!sel) return;
    const cur = sel.value;
    sel.innerHTML = `<option value="">Todos os distritos</option>`;
    allDistritos.forEach(d => {
      sel.innerHTML += `<option value="${d.id}" ${d.id===cur?'selected':''}>${esc(d.nome)}</option>`;
    });
  });
}

function populateIgrejaSelect() {
  const sel = id('membro-filter-ig');
  if (!sel) return;
  sel.innerHTML = `<option value="">Todas as igrejas</option>`;
  allIgrejas.forEach(i => {
    sel.innerHTML += `<option value="${i.id}">${esc(i.nome)}</option>`;
  });
}

// =====================================================================
// MODAL
// =====================================================================

function openModal(title, body, footer) {
  id('modal-title').innerHTML  = title;
  id('modal-body').innerHTML   = body;
  id('modal-footer').innerHTML = footer || '';
  id('modal-overlay').classList.add('open');
}

function closeModal() {
  id('modal-overlay').classList.remove('open');
}

id('modal-overlay').addEventListener('click', e => {
  if (e.target === id('modal-overlay')) closeModal();
});

// =====================================================================
// TOAST
// =====================================================================

function showToast(message, type='info') {
  const icons = {
    success: '<svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="#16a34a" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>',
    error:   '<svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="#dc2626" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>',
    info:    '<svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="#2563eb" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>',
  };
  const t = document.createElement('div');
  t.className = `toast toast-${type}`;
  t.innerHTML = (icons[type]||'') + `<span>${message}</span>`;
  id('toast-container').appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

// =====================================================================
// UTILS
// =====================================================================

function id(i)        { return document.getElementById(i); }
function val(i)       { const el = id(i); return el ? el.value.trim() : ''; }
function esc(s)       { if(!s) return ''; return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function capitalize(s){ if(!s) return ''; return s.charAt(0).toUpperCase() + s.slice(1); }
function loadingRow(cols) { return `<tr><td colspan="${cols}" class="text-center py-8"><div class="spinner mx-auto"></div></td></tr>`; }
function emptyRow(cols, msg) { return `<tr><td colspan="${cols}" class="text-center py-10 text-slate-400">${msg}</td></tr>`; }

function formatDate(ts) {
  if (!ts) return '–';
  const d = ts instanceof Date ? ts : new Date(ts);
  if (isNaN(d.getTime())) return '–';
  return d.toLocaleDateString('pt-BR');
}

// Tecla ESC fecha modal
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeModal();
});

// Responsive
window.addEventListener('resize', () => {
  if (window.innerWidth >= 768) {
    id('overlay').classList.remove('show');
    id('sidebar').classList.remove('mobile-open');
  }
});
