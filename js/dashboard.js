/* ============================================================
   CONFIG — adicione novos anos aqui quando disponíveis
   ============================================================ */
const ANOS_CONFIG = [
  { ano: 2024, label: 'Lista 2024', arquivo: 'data/2024/lista_suja_2024.xlsx' },
  { ano: 2026, label: 'Lista 2026', arquivo: 'data/2026/lista_suja_2026.xlsx' },
];

// Nomes possíveis de cada coluna nos xlsx (tolerância a variações entre anos)
const COLUNAS = {
  anoFiscal:    ['Ano da ação fiscal', 'Ano da a??o fiscal', 'ANO'],
  uf:           ['UF'],
  empregador:   ['Empregador', 'EMPREGADOR'],
  cnpjCpf:      ['CNPJ/CPF', 'CPF/CNPJ', 'CNPJ'],
  estabelecimento: ['Estabelecimento', 'ESTABELECIMENTO'],
  municipio:    ['Município', 'Municipio', 'MUNICÍPIO'],
  trabalhadores:['Trabalhadores envolvidos', 'Trabalhadores'],
  cnae:         ['CNAE'],
  decisao:      ['Decisão administrativa de procedência', 'Decisão', 'Decisao'],
  inclusao:     ['Inclusão no Cadastro de Empregadores', 'Inclusão', 'Inclusao'],
};

/* ============================================================
   ESTADO
   ============================================================ */
let todosRegistros     = [];
let registrosFiltrados = [];
let paginaAtual        = 1;
const ITENS_POR_PAGINA = 50;

let sortColuna = null;
let sortDir    = 'asc';

/* ============================================================
   INICIALIZAÇÃO
   ============================================================ */
document.addEventListener('DOMContentLoaded', async () => {
  if (location.protocol === 'file:') {
    mostrarErro(
      'Este site precisa ser servido por um servidor HTTP para carregar os dados.',
      'Use o Live Server do VS Code, ou no terminal execute: <code>python -m http.server</code>'
    );
    return;
  }

  try {
    todosRegistros = await carregarTodosDados();

    if (todosRegistros.length === 0) {
      mostrarErro('Nenhum dado encontrado nos arquivos XLSX.', '');
      return;
    }

    todosRegistros = calcularStatus(todosRegistros);

    renderizarFiltrosAno();
    aplicarFiltros();

    document.getElementById('loadingState').style.display = 'none';
    document.getElementById('mainTable').style.display = 'table';
    document.getElementById('pagination').style.display = 'flex';

    document.getElementById('searchInput').addEventListener('input',
      debounce(() => { paginaAtual = 1; aplicarFiltros(); }, 300)
    );

    // Ordenação por colunas
    document.querySelectorAll('.data-table th[data-sort]').forEach(th => {
      th.addEventListener('click', () => {
        const col = th.dataset.sort;
        if (sortColuna === col) {
          sortDir = sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          sortColuna = col;
          sortDir = 'asc';
        }
        paginaAtual = 1;
        aplicarFiltros();
        atualizarIndicadores();
      });
    });

    atualizarNotaDados();
  } catch (err) {
    console.error(err);
    mostrarErro('Erro inesperado ao carregar os dados.', err.message);
  }
});

/* ============================================================
   CARREGAMENTO DE DADOS
   ============================================================ */
async function carregarTodosDados() {
  const todos = [];

  for (const cfg of ANOS_CONFIG) {
    try {
      const resp = await fetch(cfg.arquivo);
      if (!resp.ok) {
        console.warn(`[${cfg.ano}] Arquivo não encontrado (HTTP ${resp.status}): ${cfg.arquivo}`);
        continue;
      }

      const buffer   = await resp.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
      const planilha = workbook.Sheets[workbook.SheetNames[0]];

      // Os xlsx do MTE têm 7 linhas de preâmbulo + títulos antes dos dados (colunas reais na row 8)
      const linhas = XLSX.utils.sheet_to_json(planilha, { defval: '', range: 7, raw: false });

      console.log(`[${cfg.ano}] Colunas encontradas:`, Object.keys(linhas[0] || {}));

      let importados = 0;
      linhas.forEach((linha, idx) => {
        const reg = normalizarLinha(linha);
        if (reg.empregador) {
          todos.push({ ...reg, _ano: cfg.ano, _label: cfg.label, _id: `${cfg.ano}-${idx}` });
          importados++;
        }
      });

      console.log(`[${cfg.ano}] ${importados} registros importados de ${linhas.length} linhas`);
    } catch (err) {
      console.error(`[${cfg.ano}] Erro ao carregar ${cfg.arquivo}:`, err);
    }
  }

  return todos;
}

function normalizarLinha(linha) {
  const pegar = (campos) => {
    for (const c of campos) {
      const val = linha[c];
      if (val !== undefined && val !== null && val !== '') return String(val).trim();
    }
    // Busca case-insensitive como fallback
    const chaves = Object.keys(linha);
    for (const c of campos) {
      const chave = chaves.find(k => k.toLowerCase() === c.toLowerCase());
      if (chave && linha[chave] !== '') return String(linha[chave]).trim();
    }
    return '';
  };

  const cnpjCpf = pegar(COLUNAS.cnpjCpf);
  return {
    anoFiscal:      pegar(COLUNAS.anoFiscal),
    uf:             pegar(COLUNAS.uf),
    empregador:     pegar(COLUNAS.empregador),
    cnpjCpf,
    cnpjNorm:       normalizarCnpj(cnpjCpf),
    estabelecimento:pegar(COLUNAS.estabelecimento),
    municipio:      pegar(COLUNAS.municipio) || extrairMunicipio(pegar(COLUNAS.estabelecimento)),
    trabalhadores:  pegar(COLUNAS.trabalhadores),
    cnae:           pegar(COLUNAS.cnae),
    decisao:        pegar(COLUNAS.decisao),
    inclusao:       pegar(COLUNAS.inclusao),
  };
}

function normalizarCnpj(str) {
  return str.replace(/\D/g, '');
}

// Extrai município de strings como "RUA X, 10, CENTRO, IGARATÁ/SP"
function extrairMunicipio(estabelecimento) {
  const match = estabelecimento.match(/,\s*([^,/]+)\/[A-Z]{2}\s*$/);
  return match ? match[1].trim() : '';
}

/* ============================================================
   CÁLCULO DE STATUS
   ============================================================ */
function calcularStatus(registros) {
  const anosPresentes = [...new Set(registros.map(r => r._ano))].sort((a, b) => a - b);
  const anoMaisRecente = anosPresentes[anosPresentes.length - 1];
  const temMultiplosAnos = anosPresentes.length > 1;

  // Mapa: cnpjNorm → Set de anos em que aparece
  const aparicoesPorCnpj = {};
  registros.forEach(r => {
    if (!r.cnpjNorm) return;
    if (!aparicoesPorCnpj[r.cnpjNorm]) aparicoesPorCnpj[r.cnpjNorm] = new Set();
    aparicoesPorCnpj[r.cnpjNorm].add(r._ano);
  });

  // Set de CNPJs no ano mais recente
  const noAnoRecente = new Set(
    registros.filter(r => r._ano === anoMaisRecente && r.cnpjNorm).map(r => r.cnpjNorm)
  );

  return registros.map(r => {
    const anosDoRegistro = [...(aparicoesPorCnpj[r.cnpjNorm] || new Set())].sort((a, b) => a - b);
    const aparicoes      = anosDoRegistro.length;
    const naAtual        = noAnoRecente.has(r.cnpjNorm);
    const reincidente    = aparicoes > 1;
    const historico      = anosDoRegistro.join(', ');

    let status, statusClass;

    if (!temMultiplosAnos) {
      status = `Na Lista ${r._ano}`;
      statusClass = 'status-lista';
    } else if (r._ano === anoMaisRecente) {
      if (reincidente) {
        status = 'Reincidente';
        statusClass = 'status-reincidente';
      } else {
        status = 'Na Lista';
        statusClass = 'status-lista';
      }
    } else {
      if (naAtual) {
        status = 'Reincidente';
        statusClass = 'status-reincidente';
      } else {
        status = 'Saiu da Lista Atual';
        statusClass = 'status-conformidade';
      }
    }

    return { ...r, status, statusClass, historico };
  });
}

/* ============================================================
   FILTROS
   ============================================================ */
function renderizarFiltrosAno() {
  const anos = [...new Set(todosRegistros.map(r => r._ano))].sort();
  const container = document.getElementById('yearChips');
  container.innerHTML = '';

  anos.forEach(ano => {
    const label = document.createElement('label');
    label.className = 'year-chip';
    label.innerHTML = `<input type="checkbox" value="${ano}" checked> ${ano}`;
    label.querySelector('input').addEventListener('change', () => {
      paginaAtual = 1;
      aplicarFiltros();
    });
    container.appendChild(label);
  });
}

function aplicarFiltros() {
  const busca = document.getElementById('searchInput').value.toLowerCase().trim();
  const anosSelecionados = new Set(
    [...document.querySelectorAll('#yearChips input:checked')].map(el => Number(el.value))
  );

  registrosFiltrados = todosRegistros.filter(r => {
    if (!anosSelecionados.has(r._ano)) return false;
    if (!busca) return true;

    return (
      r.empregador.toLowerCase().includes(busca)         ||
      r.cnpjCpf.includes(busca)                          ||
      r.municipio.toLowerCase().includes(busca)          ||
      r.uf.toLowerCase().includes(busca)                 ||
      r.estabelecimento.toLowerCase().includes(busca)
    );
  });

  if (sortColuna) {
    registrosFiltrados = ordenar(registrosFiltrados, sortColuna, sortDir);
  }

  atualizarStats();
  renderizarTabela();
  renderizarPaginacao();
}

/* ============================================================
   ORDENAÇÃO
   ============================================================ */
const STATUS_PRIORIDADE = { 'Reincidente': 3, 'Na Lista': 2, 'Saiu da Lista Atual': 1 };

function ordenar(dados, col, dir) {
  return [...dados].sort((a, b) => {
    let va = a[col] ?? '';
    let vb = b[col] ?? '';

    // Colunas numéricas
    if (['trabalhadores', 'anoFiscal', '_ano'].includes(col)) {
      const na = parseFloat(String(va).replace(/\D/g, '')) || 0;
      const nb = parseFloat(String(vb).replace(/\D/g, '')) || 0;
      return dir === 'asc' ? na - nb : nb - na;
    }

    // Status: ordem por gravidade
    if (col === 'status') {
      const pa = STATUS_PRIORIDADE[String(va)] ?? (dir === 'asc' ? 0 : 999);
      const pb = STATUS_PRIORIDADE[String(vb)] ?? (dir === 'asc' ? 0 : 999);
      return dir === 'asc' ? pa - pb : pb - pa;
    }

    // Texto
    va = String(va).toLowerCase();
    vb = String(vb).toLowerCase();
    if (va < vb) return dir === 'asc' ? -1 : 1;
    if (va > vb) return dir === 'asc' ?  1 : -1;
    return 0;
  });
}

function atualizarIndicadores() {
  document.querySelectorAll('.data-table th[data-sort]').forEach(th => {
    const icon = th.querySelector('.sort-icon');
    if (!icon) return;
    if (th.dataset.sort === sortColuna) {
      icon.textContent = sortDir === 'asc' ? '↑' : '↓';
      th.classList.add('col-sorted');
    } else {
      icon.textContent = '↕';
      th.classList.remove('col-sorted');
    }
  });
}

/* ============================================================
   STATS
   ============================================================ */
function atualizarStats() {
  const total        = registrosFiltrados.length;
  const reincidentes = registrosFiltrados.filter(r => r.statusClass === 'status-reincidente').length;
  const conformidade = registrosFiltrados.filter(r => r.statusClass === 'status-conformidade').length;

  document.getElementById('totalCount').textContent       = total.toLocaleString('pt-BR');
  document.getElementById('reincidenteCount').textContent = reincidentes.toLocaleString('pt-BR');
  document.getElementById('conformidadeCount').textContent= conformidade.toLocaleString('pt-BR');
}

/* ============================================================
   TABELA
   ============================================================ */
function renderizarTabela() {
  const inicio   = (paginaAtual - 1) * ITENS_POR_PAGINA;
  const pagina   = registrosFiltrados.slice(inicio, inicio + ITENS_POR_PAGINA);
  const tbody    = document.getElementById('tableBody');

  if (pagina.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="empty-state">Nenhum registro encontrado.</td></tr>`;
    return;
  }

  tbody.innerHTML = pagina.map(r => `
    <tr>
      <td class="col-empregador">
        <span class="empregador-nome">${esc(r.empregador)}</span>
        ${r.estabelecimento ? `<span class="empregador-local">${esc(r.estabelecimento)}</span>` : ''}
      </td>
      <td class="col-cnpj col-hide-mobile">${esc(r.cnpjCpf)}</td>
      <td class="col-uf">${esc(r.uf)}</td>
      <td class="col-hide-sm">${esc(r.municipio)}</td>
      <td class="col-num col-hide-mobile">${esc(r.trabalhadores)}</td>
      <td class="col-num col-hide-mobile">${esc(String(r.anoFiscal))}</td>
      <td class="col-num">${esc(r._label)}</td>
      <td class="col-historico col-hide-tablet">${renderHistorico(r.historico, r._ano)}</td>
      <td><span class="status-badge ${r.statusClass}">${esc(r.status)}</span></td>
    </tr>
  `).join('');
}

/* ============================================================
   PAGINAÇÃO
   ============================================================ */
function renderizarPaginacao() {
  const total      = registrosFiltrados.length;
  const totalPags  = Math.ceil(total / ITENS_POR_PAGINA);
  const container  = document.getElementById('pagination');

  if (totalPags <= 1) { container.innerHTML = ''; return; }

  const inicio = (paginaAtual - 1) * ITENS_POR_PAGINA + 1;
  const fim    = Math.min(paginaAtual * ITENS_POR_PAGINA, total);

  const partes = [];
  partes.push(`<span class="pagination-info">Exibindo ${inicio}–${fim} de ${total.toLocaleString('pt-BR')}</span>`);
  partes.push(`<button onclick="irPara(${paginaAtual - 1})" ${paginaAtual === 1 ? 'disabled' : ''}>‹</button>`);

  const paginas = paginasVisiveis(paginaAtual, totalPags);
  paginas.forEach(p => {
    if (p === '…') {
      partes.push(`<span class="ellipsis">…</span>`);
    } else {
      partes.push(`<button onclick="irPara(${p})" class="${p === paginaAtual ? 'active' : ''}">${p}</button>`);
    }
  });

  partes.push(`<button onclick="irPara(${paginaAtual + 1})" ${paginaAtual === totalPags ? 'disabled' : ''}>›</button>`);
  container.innerHTML = partes.join('');
}

function paginasVisiveis(atual, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);

  const lista = [1];
  if (atual > 3)       lista.push('…');
  for (let i = Math.max(2, atual - 1); i <= Math.min(total - 1, atual + 1); i++) lista.push(i);
  if (atual < total - 2) lista.push('…');
  lista.push(total);
  return lista;
}

function irPara(pagina) {
  const total = Math.ceil(registrosFiltrados.length / ITENS_POR_PAGINA);
  paginaAtual = Math.max(1, Math.min(pagina, total));
  renderizarTabela();
  renderizarPaginacao();
  document.querySelector('.filters').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

/* ============================================================
   NOTA DE DADOS
   ============================================================ */
function atualizarNotaDados() {
  const anos = [...new Set(todosRegistros.map(r => r._ano))].sort();
  const el   = document.getElementById('dataNota');
  if (el) el.textContent = `Dados disponíveis: ${anos.join(', ')} · ${todosRegistros.length.toLocaleString('pt-BR')} registros no total`;
}

/* ============================================================
   UTILS
   ============================================================ */
function renderHistorico(historico, anoAtual) {
  if (!historico) return '<span class="hist-tag">—</span>';
  return historico.split(', ').map(ano => {
    const cls = Number(ano) === anoAtual ? 'hist-tag hist-atual' : 'hist-tag hist-anterior';
    return `<span class="${cls}">${esc(ano)}</span>`;
  }).join('');
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function debounce(fn, delay) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), delay); };
}

function mostrarErro(msg, detalhe) {
  document.getElementById('loadingState').style.display = 'none';
  const el = document.getElementById('errorState');
  el.style.display = 'flex';
  el.innerHTML = `
    <div style="font-size:2rem">⚠️</div>
    <p>${msg}</p>
    ${detalhe ? `<p style="font-size:.875rem">${detalhe}</p>` : ''}
  `;
}
