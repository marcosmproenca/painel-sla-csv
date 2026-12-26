(function () {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';

  var HEADER_ALIASES = {
    id: ['id', 'chamado', 'ticket', 'numero', 'codigo'],
    titulo: ['titulo', 'assunto', 'descricao', 'resumo'],
    dataAbertura: ['data_abertura', 'abertura', 'criado_em', 'data_criacao', 'data'],
    dataFechamento: ['data_fechamento', 'fechamento', 'data_resolucao', 'resolvido_em', 'encerrado_em'],
    equipe: ['equipe', 'grupo', 'time', 'area', 'fila'],
    analista: ['analista', 'responsavel', 'atendente', 'tecnico', 'agente'],
    categoria: ['categoria', 'tipo', 'assunto_categoria', 'servico'],
    prioridade: ['prioridade', 'severidade', 'urgencia'],
    status: ['status', 'situacao', 'estado'],
    slaHoras: ['sla_horas', 'sla', 'meta_sla', 'meta_horas', 'prazo_horas'],
    horasResolucao: ['horas_resolucao', 'tempo_resolucao', 'resolucao_horas', 'horas', 'tempo_gasto']
  };

  var REQUIRED_FIELDS = ['id', 'dataAbertura', 'equipe', 'categoria', 'status', 'slaHoras'];

  var FIELD_LABELS = {
    id: 'id',
    dataAbertura: 'data_abertura',
    equipe: 'equipe',
    categoria: 'categoria',
    status: 'status',
    slaHoras: 'sla_horas'
  };

  var state = {
    sourceLabel: 'Dados fictícios de exemplo',
    isCustom: false,
    records: [],
    filtered: [],
    groupMode: 'equipe',
    sortKey: 'dataAbertura',
    sortDir: 'desc',
    page: 1,
    pageSize: 15,
    warnings: []
  };

  var dom = {};

  function cacheDom() {
    dom.csvFileInput = document.getElementById('csvFileInput');
    dom.downloadTemplateBtn = document.getElementById('downloadTemplateBtn');
    dom.exportSummaryBtn = document.getElementById('exportSummaryBtn');
    dom.resetSampleBtn = document.getElementById('resetSampleBtn');
    dom.dropZone = document.getElementById('dropZone');
    dom.sourcePill = document.getElementById('sourcePill');
    dom.sourceName = document.getElementById('sourceName');
    dom.sourceMeta = document.getElementById('sourceMeta');
    dom.statusMessage = document.getElementById('statusMessage');

    dom.dateStart = document.getElementById('dateStart');
    dom.dateEnd = document.getElementById('dateEnd');
    dom.teamFilter = document.getElementById('teamFilter');
    dom.categoryFilter = document.getElementById('categoryFilter');
    dom.statusFilter = document.getElementById('statusFilter');
    dom.clearFiltersBtn = document.getElementById('clearFiltersBtn');

    dom.kpiTotal = document.getElementById('kpiTotal');
    dom.kpiTotalNote = document.getElementById('kpiTotalNote');
    dom.kpiResolved = document.getElementById('kpiResolved');
    dom.kpiResolvedNote = document.getElementById('kpiResolvedNote');
    dom.kpiSlaCard = document.getElementById('kpiSlaCard');
    dom.kpiSlaFill = document.getElementById('kpiSlaFill');
    dom.kpiSlaPct = document.getElementById('kpiSlaPct');
    dom.kpiSlaNote = document.getElementById('kpiSlaNote');
    dom.kpiAvgTime = document.getElementById('kpiAvgTime');
    dom.kpiAvgNote = document.getElementById('kpiAvgNote');
    dom.kpiOpen = document.getElementById('kpiOpen');
    dom.kpiOpenNote = document.getElementById('kpiOpenNote');

    dom.categoryChart = document.getElementById('categoryChart');
    dom.groupChart = document.getElementById('groupChart');
    dom.groupTeamBtn = document.getElementById('groupTeamBtn');
    dom.groupAnalystBtn = document.getElementById('groupAnalystBtn');
    dom.statusChart = document.getElementById('statusChart');
    dom.statusChartMeta = document.getElementById('statusChartMeta');
    dom.slaThresholdReadout = document.getElementById('slaThresholdReadout');

    dom.tableCount = document.getElementById('tableCount');
    dom.pageSizeSelect = document.getElementById('pageSizeSelect');
    dom.ticketsTable = document.getElementById('ticketsTable');
    dom.ticketsBody = document.getElementById('ticketsBody');
    dom.pageInfo = document.getElementById('pageInfo');
    dom.prevPageBtn = document.getElementById('prevPageBtn');
    dom.nextPageBtn = document.getElementById('nextPageBtn');
    dom.sortButtons = Array.prototype.slice.call(document.querySelectorAll('.sort-btn'));
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) {
      node.className = className;
    }
    if (text !== undefined && text !== null) {
      node.textContent = String(text);
    }
    return node;
  }

  function svgEl(tag, attrs) {
    var node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        node.setAttribute(key, String(attrs[key]));
      });
    }
    return node;
  }

  function clearNode(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function stripBom(text) {
    return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  }

  function normalizeKey(value) {
    return String(value || '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[\s-]+/g, '_')
      .replace(/[^a-z0-9_]/g, '');
  }

  function detectDelimiter(text) {
    var inQuotes = false;
    var commas = 0;
    var semicolons = 0;

    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (ch === '"') {
        if (inQuotes && text[i + 1] === '"') {
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (!inQuotes && (ch === '\n' || ch === '\r')) {
        break;
      } else if (!inQuotes) {
        if (ch === ',') commas++;
        if (ch === ';') semicolons++;
      }
    }

    return semicolons > commas ? ';' : ',';
  }

  /* Parser RFC-4180 com suporte a aspas, escapes "", vírgula ou ponto e vírgula */
  function parseCsvRows(rawText) {
    var text = stripBom(String(rawText || ''));
    if (!text.trim()) {
      return [];
    }

    var delimiter = detectDelimiter(text);
    var rows = [];
    var row = [];
    var field = '';
    var inQuotes = false;
    var i = 0;
    var len = text.length;

    while (i < len) {
      var ch = text[i];

      if (inQuotes) {
        if (ch === '"') {
          if (i + 1 < len && text[i + 1] === '"') {
            field += '"';
            i += 2;
          } else {
            inQuotes = false;
            i++;
          }
        } else {
          field += ch;
          i++;
        }
        continue;
      }

      if (ch === '"' && field.length === 0) {
        inQuotes = true;
        i++;
      } else if (ch === delimiter) {
        row.push(field);
        field = '';
        i++;
      } else if (ch === '\r') {
        row.push(field);
        field = '';
        rows.push(row);
        row = [];
        if (i + 1 < len && text[i + 1] === '\n') {
          i += 2;
        } else {
          i++;
        }
      } else if (ch === '\n') {
        row.push(field);
        field = '';
        rows.push(row);
        row = [];
        i++;
      } else {
        field += ch;
        i++;
      }
    }

    if (field.length > 0 || row.length > 0) {
      row.push(field);
      rows.push(row);
    }

    return rows.filter(function (r) {
      return r.some(function (cell) {
        return cell.trim() !== '';
      });
    });
  }

  function parseDateIso(raw) {
    var val = String(raw || '').trim();
    if (!val) return '';

    var isoMatch = val.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
      return isoMatch[1] + '-' + isoMatch[2] + '-' + isoMatch[3];
    }

    var brMatch = val.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if (brMatch) {
      return brMatch[3] + '-' + brMatch[2] + '-' + brMatch[1];
    }

    return '';
  }

  function parseNumber(raw) {
    var val = String(raw || '').trim();
    if (!val) return null;

    var cleaned = val.replace(/\s+/g, '');
    if (cleaned.indexOf(',') !== -1 && cleaned.indexOf('.') !== -1) {
      if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
        cleaned = cleaned.replace(/\./g, '').replace(',', '.');
      } else {
        cleaned = cleaned.replace(/,/g, '');
      }
    } else if (cleaned.indexOf(',') !== -1) {
      cleaned = cleaned.replace(',', '.');
    }

    var num = Number(cleaned);
    return Number.isFinite(num) && num >= 0 ? num : null;
  }

  function resolveColumnMap(headerRow) {
    var normalized = headerRow.map(normalizeKey);
    var map = {};

    Object.keys(HEADER_ALIASES).forEach(function (field) {
      var aliases = HEADER_ALIASES[field];
      for (var i = 0; i < normalized.length; i++) {
        if (aliases.indexOf(normalized[i]) !== -1) {
          map[field] = i;
          break;
        }
      }
    });

    return map;
  }

  function isResolvedStatus(statusText) {
    var s = normalizeKey(statusText);
    return s === 'resolvido' || s === 'fechado' || s === 'concluido' || s === 'encerrado';
  }

  function parseTicketsCsv(rawText) {
    var rows = parseCsvRows(rawText);
    if (rows.length < 2) {
      return {
        records: [],
        warnings: [],
        error: 'O arquivo CSV precisa ter ao menos uma linha de cabeçalho e uma linha de dados.'
      };
    }

    var headerRow = rows[0];
    var colMap = resolveColumnMap(headerRow);
    var missing = REQUIRED_FIELDS.filter(function (field) {
      return colMap[field] === undefined;
    });

    if (missing.length > 0) {
      return {
        records: [],
        warnings: [],
        error: 'Colunas obrigatórias ausentes: ' + missing.map(function (f) { return FIELD_LABELS[f]; }).join(', ') + '.'
      };
    }

    var records = [];
    var warnings = [];
    var skippedRows = 0;

    for (var i = 1; i < rows.length; i++) {
      var r = rows[i];
      var read = function (field) {
        var idx = colMap[field];
        return idx !== undefined && idx < r.length ? r[idx].trim() : '';
      };

      var id = read('id');
      var dataAbertura = parseDateIso(read('dataAbertura'));
      var slaHoras = parseNumber(read('slaHoras'));

      if (!id || !dataAbertura || slaHoras === null) {
        skippedRows++;
        continue;
      }

      var statusRaw = read('status') || 'Aberto';
      var resolved = isResolvedStatus(statusRaw);
      var horasResolucao = parseNumber(read('horasResolucao'));
      var dataFechamento = parseDateIso(read('dataFechamento'));

      var slaEstado = 'Aberto';
      if (resolved) {
        if (horasResolucao !== null) {
          slaEstado = horasResolucao <= slaHoras ? 'No prazo' : 'Estourado';
        } else {
          slaEstado = 'Sem medição';
        }
      }

      records.push({
        id: id,
        titulo: read('titulo') || '—',
        dataAbertura: dataAbertura,
        dataFechamento: dataFechamento,
        equipe: read('equipe') || 'Sem equipe',
        analista: read('analista') || 'Não atribuído',
        categoria: read('categoria') || 'Sem categoria',
        prioridade: read('prioridade') || '—',
        status: resolved ? 'Resolvido' : statusRaw,
        isResolved: resolved,
        slaHoras: slaHoras,
        horasResolucao: horasResolucao,
        slaEstado: slaEstado
      });
    }

    if (records.length === 0) {
      return {
        records: [],
        warnings: [],
        error: 'Nenhuma linha válida encontrada. Verifique o formato das datas e valores numéricos de SLA.'
      };
    }

    if (skippedRows > 0) {
      warnings.push(
        skippedRows === 1
          ? '1 linha foi ignorada por falta de ID, data de abertura válida ou meta de SLA numérica.'
          : skippedRows + ' linhas foram ignoradas por falta de ID, data de abertura válida ou meta de SLA numérica.'
      );
    }

    return { records: records, warnings: warnings, error: null };
  }

  function showNotice(type, text) {
    if (!text) {
      dom.statusMessage.hidden = true;
      dom.statusMessage.textContent = '';
      dom.statusMessage.className = 'notice';
      return;
    }

    dom.statusMessage.hidden = false;
    dom.statusMessage.className = 'notice is-' + type;
    dom.statusMessage.textContent = text;
  }

  function formatDateBr(iso) {
    if (!iso) return '—';
    var parts = iso.split('-');
    if (parts.length !== 3) return iso;
    return parts[2] + '/' + parts[1] + '/' + parts[0];
  }

  function formatNumber(num, decimals) {
    if (num === null || num === undefined || !Number.isFinite(num)) return '—';
    return num.toLocaleString('pt-BR', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  }

  function formatPct(num, den) {
    if (!den) return '—';
    return formatNumber((num / den) * 100, 1) + '%';
  }

  function uniqueSorted(records, key) {
    var set = {};
    records.forEach(function (item) {
      set[item[key]] = true;
    });
    return Object.keys(set).sort(function (a, b) {
      return a.localeCompare(b, 'pt-BR');
    });
  }

  function populateSelect(selectNode, values, defaultLabel) {
    var previous = selectNode.value;
    clearNode(selectNode);
    var optAll = el('option', null, defaultLabel);
    optAll.value = '';
    selectNode.appendChild(optAll);

    values.forEach(function (val) {
      var opt = el('option', null, val);
      opt.value = val;
      selectNode.appendChild(opt);
    });

    if (previous && values.indexOf(previous) !== -1) {
      selectNode.value = previous;
    } else {
      selectNode.value = '';
    }
  }

  function setDataset(records, label, isCustom, warnings) {
    state.records = records;
    state.sourceLabel = label;
    state.isCustom = isCustom;
    state.warnings = warnings || [];
    state.page = 1;

    dom.sourceName.textContent = label;
    dom.sourceMeta.textContent = '(' + records.length + (records.length === 1 ? ' chamado)' : ' chamados)');
    if (dom.sourcePill) {
      dom.sourcePill.classList.toggle('is-custom', Boolean(isCustom));
    }
    dom.resetSampleBtn.disabled = !isCustom;
    dom.resetSampleBtn.title = isCustom
      ? 'Restaurar a base fictícia de exemplo'
      : 'Você já está visualizando os dados de exemplo';

    populateSelect(dom.teamFilter, uniqueSorted(records, 'equipe'), 'Todas');
    populateSelect(dom.categoryFilter, uniqueSorted(records, 'categoria'), 'Todas');

    var dates = records.map(function (r) { return r.dataAbertura; }).sort();
    dom.dateStart.value = dates[0] || '';
    dom.dateEnd.value = dates[dates.length - 1] || '';
    dom.statusFilter.value = 'todos';

    if (state.warnings.length > 0) {
      showNotice('warn', state.warnings.join(' '));
    } else if (isCustom) {
      showNotice('info', 'Arquivo importado com sucesso: ' + records.length + ' chamados carregados.');
    } else {
      showNotice(null, '');
    }

    applyFiltersAndRender();
  }

  function applyFiltersAndRender() {
    var start = dom.dateStart.value;
    var end = dom.dateEnd.value;
    var team = dom.teamFilter.value;
    var category = dom.categoryFilter.value;
    var status = dom.statusFilter.value;

    state.filtered = state.records.filter(function (item) {
      if (start && item.dataAbertura < start) return false;
      if (end && item.dataAbertura > end) return false;
      if (team && item.equipe !== team) return false;
      if (category && item.categoria !== category) return false;

      if (status === 'aberto' && item.isResolved) return false;
      if (status === 'resolvido' && !item.isResolved) return false;
      if (status === 'dentro' && item.slaEstado !== 'No prazo') return false;
      if (status === 'fora' && item.slaEstado !== 'Estourado') return false;

      return true;
    });

    state.page = 1;
    renderAll();
  }

  function computeMetrics(list) {
    var total = list.length;
    var resolved = 0;
    var open = 0;
    var inSla = 0;
    var outSla = 0;
    var measured = 0;
    var hoursSum = 0;

    list.forEach(function (item) {
      if (item.isResolved) {
        resolved++;
        if (item.horasResolucao !== null) {
          measured++;
          hoursSum += item.horasResolucao;
          if (item.slaEstado === 'No prazo') inSla++;
          else if (item.slaEstado === 'Estourado') outSla++;
        }
      } else {
        open++;
      }
    });

    return {
      total: total,
      resolved: resolved,
      open: open,
      inSla: inSla,
      outSla: outSla,
      measured: measured,
      slaPct: measured > 0 ? (inSla / measured) * 100 : null,
      avgHours: measured > 0 ? hoursSum / measured : null
    };
  }

  function renderKpis(metrics) {
    dom.kpiTotal.textContent = String(metrics.total);
    dom.kpiTotalNote.textContent = metrics.total === state.records.length
      ? 'Base completa'
      : 'de ' + state.records.length + ' na base';

    dom.kpiResolved.textContent = String(metrics.resolved);
    dom.kpiResolvedNote.textContent = metrics.total > 0
      ? formatPct(metrics.resolved, metrics.total) + ' do total'
      : 'Nenhum registro';

    dom.kpiSlaPct.classList.remove('is-good', 'is-warn', 'is-alert');
    if (dom.kpiSlaCard) {
      dom.kpiSlaCard.classList.remove('is-good', 'is-warn', 'is-alert');
    }
    if (metrics.slaPct !== null) {
      var slaClass = metrics.slaPct >= 80 ? 'is-good' : (metrics.slaPct >= 60 ? 'is-warn' : 'is-alert');
      dom.kpiSlaPct.textContent = formatNumber(metrics.slaPct, 1) + '%';
      dom.kpiSlaPct.classList.add(slaClass);
      if (dom.kpiSlaCard) {
        dom.kpiSlaCard.classList.add(slaClass);
      }
      if (dom.kpiSlaFill) {
        dom.kpiSlaFill.style.width = Math.max(0, Math.min(100, metrics.slaPct)).toFixed(1) + '%';
      }
      dom.kpiSlaNote.textContent = metrics.inSla + ' de ' + metrics.measured + ' resolvidos no prazo';
    } else {
      dom.kpiSlaPct.textContent = '—';
      if (dom.kpiSlaFill) {
        dom.kpiSlaFill.style.width = '0%';
      }
      dom.kpiSlaNote.textContent = 'Sem resolvidos medidos';
    }

    if (metrics.avgHours !== null) {
      dom.kpiAvgTime.textContent = formatNumber(metrics.avgHours, 1) + ' h';
      dom.kpiAvgNote.textContent = 'Média de ' + metrics.measured + ' resolvidos';
    } else {
      dom.kpiAvgTime.textContent = '—';
      dom.kpiAvgNote.textContent = 'Horas até resolução';
    }

    dom.kpiOpen.textContent = String(metrics.open);
    dom.kpiOpenNote.textContent = metrics.total > 0
      ? formatPct(metrics.open, metrics.total) + ' aguardando conclusão'
      : 'Nenhum registro';
  }

  function groupRecords(list, field) {
    var map = {};
    list.forEach(function (item) {
      var key = item[field];
      if (!map[key]) {
        map[key] = {
          label: key,
          total: 0,
          inSla: 0,
          outSla: 0,
          open: 0,
          measured: 0
        };
      }
      var bucket = map[key];
      bucket.total++;
      if (!item.isResolved) {
        bucket.open++;
      } else if (item.slaEstado === 'No prazo') {
        bucket.inSla++;
        bucket.measured++;
      } else if (item.slaEstado === 'Estourado') {
        bucket.outSla++;
        bucket.measured++;
      }
    });

    return Object.keys(map)
      .map(function (k) { return map[k]; })
      .sort(function (a, b) {
        if (b.total !== a.total) return b.total - a.total;
        return a.label.localeCompare(b.label, 'pt-BR');
      });
  }

  function createStackedBarSvg(segments, totalScale, tall) {
    var track = el('div', tall ? 'bar-track bar-track-tall' : 'bar-track');
    track.setAttribute('role', 'img');

    var tooltipParts = [];
    segments.forEach(function (seg) {
      if (seg.label) {
        tooltipParts.push(seg.label + ': ' + seg.value);
      }
      if (seg.value <= 0 || totalScale <= 0) return;
      var pct = (seg.value / totalScale) * 100;
      var bar = el('div', 'bar-seg ' + seg.cls);
      bar.style.width = pct.toFixed(2) + '%';
      if (seg.label) {
        bar.title = seg.label + ': ' + seg.value + ' (' + formatPct(seg.value, totalScale) + ')';
      }
      track.appendChild(bar);
    });

    if (tooltipParts.length > 0) {
      track.setAttribute('aria-label', tooltipParts.join(', '));
    }

    return track;
  }

  function renderBarList(container, groups) {
    clearNode(container);
    if (groups.length === 0) {
      container.appendChild(el('div', 'empty-state', 'Nenhum chamado encontrado para os filtros atuais.'));
      return;
    }

    var maxTotal = Math.max.apply(null, groups.map(function (g) { return g.total; }));

    groups.forEach(function (g) {
      var row = el('div', 'chart-row');
      var head = el('div', 'chart-row-head');
      head.appendChild(el('span', 'chart-row-label', g.label));

      var stats = el('span', 'chart-row-stats');
      stats.appendChild(el('span', 'chart-row-count', g.total + ' · ' + g.inSla + '/' + g.measured));

      var chip = el('span', 'sla-chip');
      if (g.measured > 0) {
        var pct = (g.inSla / g.measured) * 100;
        chip.textContent = formatNumber(pct, 1) + '%';
        chip.classList.add(pct >= 80 ? 'is-good' : (pct >= 60 ? 'is-warn' : 'is-alert'));
        chip.title = g.inSla + ' de ' + g.measured + ' resolvidos dentro do SLA';
      } else {
        chip.textContent = '—';
        chip.title = 'Sem chamados resolvidos com tempo medido';
      }
      stats.appendChild(chip);
      head.appendChild(stats);

      var bar = createStackedBarSvg([
        { label: 'No prazo', value: g.inSla, cls: 'bar-seg-ok' },
        { label: 'Estourado', value: g.outSla, cls: 'bar-seg-bad' },
        { label: 'Aberto', value: g.open, cls: 'bar-seg-open' }
      ], maxTotal, false);

      row.appendChild(head);
      row.appendChild(bar);
      container.appendChild(row);
    });
  }

  function renderStatusDistribution(metrics) {
    clearNode(dom.statusChart);
    var unmeasured = Math.max(0, metrics.resolved - metrics.measured);
    dom.statusChartMeta.textContent = metrics.total === 0
      ? '0 chamados'
      : unmeasured > 0
        ? metrics.total + ' chamados (' + unmeasured + ' resolvido(s) sem horas informadas)'
        : metrics.total + ' chamados';

    if (dom.slaThresholdReadout) {
      dom.slaThresholdReadout.textContent = metrics.slaPct !== null
        ? 'SLA atual: ' + formatNumber(metrics.slaPct, 1) + '% (meta 80%)'
        : 'Meta SLA: 80%';
    }

    if (metrics.total === 0) {
      dom.statusChart.appendChild(el('div', 'empty-state', 'Nenhum chamado encontrado para os filtros atuais.'));
      return;
    }

    var bar = createStackedBarSvg([
      { label: 'No prazo', value: metrics.inSla, cls: 'bar-seg-ok' },
      { label: 'Estourado', value: metrics.outSla, cls: 'bar-seg-bad' },
      { label: 'Aberto', value: metrics.open, cls: 'bar-seg-open' }
    ], metrics.total, true);
    dom.statusChart.appendChild(bar);

    var grid = el('div', 'status-summary-grid');
    var items = [
      { label: 'No prazo', count: metrics.inSla, swatch: 'swatch-ok', cardCls: 'is-ok' },
      { label: 'Estourado', count: metrics.outSla, swatch: 'swatch-bad', cardCls: 'is-bad' },
      { label: 'Aberto', count: metrics.open, swatch: 'swatch-open', cardCls: 'is-open' }
    ];

    items.forEach(function (it) {
      var card = el('div', 'status-item ' + it.cardCls);
      var labelWrap = el('span', 'status-item-label');
      labelWrap.appendChild(el('i', 'swatch ' + it.swatch));
      labelWrap.appendChild(document.createTextNode(it.label));

      var valueWrap = el('span', 'status-item-value');
      valueWrap.appendChild(el('strong', null, String(it.count)));
      valueWrap.appendChild(document.createTextNode(' (' + formatPct(it.count, metrics.total) + ')'));

      card.appendChild(labelWrap);
      card.appendChild(valueWrap);
      grid.appendChild(card);
    });

    dom.statusChart.appendChild(grid);
  }

  function sortRecords(list) {
    var key = state.sortKey;
    var factor = state.sortDir === 'asc' ? 1 : -1;

    return list.slice().sort(function (a, b) {
      var va = a[key];
      var vb = b[key];

      if (key === 'slaHoras' || key === 'horasResolucao') {
        var na = va === null ? -Infinity : va;
        var nb = vb === null ? -Infinity : vb;
        if (na === nb) return a.id.localeCompare(b.id, 'pt-BR');
        return (na - nb) * factor;
      }

      var sa = String(va || '');
      var sb = String(vb || '');
      var cmp = sa.localeCompare(sb, 'pt-BR', { numeric: true });
      if (cmp !== 0) return cmp * factor;
      return a.id.localeCompare(b.id, 'pt-BR', { numeric: true });
    });
  }

  function updateSortHeaders() {
    dom.sortButtons.forEach(function (btn) {
      var th = btn.parentNode;
      if (btn.getAttribute('data-sort') === state.sortKey) {
        btn.setAttribute('data-dir', state.sortDir);
        th.setAttribute('aria-sort', state.sortDir === 'asc' ? 'ascending' : 'descending');
      } else {
        btn.removeAttribute('data-dir');
        th.setAttribute('aria-sort', 'none');
      }
    });
  }

  function renderTable() {
    updateSortHeaders();
    clearNode(dom.ticketsBody);

    var sorted = sortRecords(state.filtered);
    var total = sorted.length;
    var totalPages = Math.max(1, Math.ceil(total / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;

    var startIdx = (state.page - 1) * state.pageSize;
    var pageItems = sorted.slice(startIdx, startIdx + state.pageSize);

    dom.tableCount.textContent = total === 0
      ? '0 registros'
      : total === 1
        ? '1 registro'
        : total + ' registros';

    if (pageItems.length === 0) {
      var trEmpty = document.createElement('tr');
      var tdEmpty = el('td', 'empty-state', 'Nenhum chamado corresponde aos filtros selecionados.');
      tdEmpty.colSpan = 11;
      trEmpty.appendChild(tdEmpty);
      dom.ticketsBody.appendChild(trEmpty);
      dom.pageInfo.textContent = 'Página 0 de 0';
      dom.prevPageBtn.disabled = true;
      dom.nextPageBtn.disabled = true;
      return;
    }

    pageItems.forEach(function (item) {
      var tr = document.createElement('tr');

      tr.appendChild(el('td', 'mono', item.id));
      tr.appendChild(el('td', 'title-cell', item.titulo));
      tr.appendChild(el('td', 'mono', formatDateBr(item.dataAbertura)));
      tr.appendChild(el('td', 'mono', formatDateBr(item.dataFechamento)));
      tr.appendChild(el('td', null, item.equipe));
      tr.appendChild(el('td', null, item.analista));
      tr.appendChild(el('td', null, item.categoria));
      tr.appendChild(el('td', null, item.status));
      tr.appendChild(el('td', 'num', formatNumber(item.slaHoras, item.slaHoras % 1 === 0 ? 0 : 1)));
      tr.appendChild(el('td', 'num', item.horasResolucao !== null ? formatNumber(item.horasResolucao, 1) : '—'));

      var tdSla = document.createElement('td');
      var badgeClass = 'badge badge-open';
      if (item.slaEstado === 'No prazo') badgeClass = 'badge badge-ok';
      else if (item.slaEstado === 'Estourado') badgeClass = 'badge badge-bad';
      else if (item.slaEstado === 'Sem medição') badgeClass = 'badge badge-neutral';
      tdSla.appendChild(el('span', badgeClass, item.slaEstado));
      tr.appendChild(tdSla);

      dom.ticketsBody.appendChild(tr);
    });

    var endIdx = Math.min(total, startIdx + pageItems.length);
    dom.pageInfo.textContent = 'Mostrando ' + (startIdx + 1) + '–' + endIdx + ' de ' + total + ' (página ' + state.page + ' de ' + totalPages + ')';
    dom.prevPageBtn.disabled = state.page <= 1;
    dom.nextPageBtn.disabled = state.page >= totalPages;
  }

  function renderAll() {
    var metrics = computeMetrics(state.filtered);
    renderKpis(metrics);
    renderBarList(dom.categoryChart, groupRecords(state.filtered, 'categoria'));
    renderBarList(dom.groupChart, groupRecords(state.filtered, state.groupMode));
    renderStatusDistribution(metrics);
    renderTable();
  }

  function csvEscape(value) {
    var str = String(value === null || value === undefined ? '' : value);
    if (/[",\r\n;]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function downloadCsv(filename, content) {
    var blob = new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function exportSummaryCsv() {
    var groups = {};
    state.filtered.forEach(function (item) {
      var key = item.equipe + '||' + item.categoria;
      if (!groups[key]) {
        groups[key] = {
          equipe: item.equipe,
          categoria: item.categoria,
          total: 0,
          resolvidos: 0,
          abertos: 0,
          noPrazo: 0,
          estourados: 0,
          medidos: 0,
          somaHoras: 0
        };
      }
      var g = groups[key];
      g.total++;
      if (item.isResolved) {
        g.resolvidos++;
        if (item.horasResolucao !== null) {
          g.medidos++;
          g.somaHoras += item.horasResolucao;
          if (item.slaEstado === 'No prazo') g.noPrazo++;
          else if (item.slaEstado === 'Estourado') g.estourados++;
        }
      } else {
        g.abertos++;
      }
    });

    var rows = [
      ['equipe', 'categoria', 'total', 'resolvidos', 'abertos', 'no_prazo', 'estourados', 'pct_dentro_sla', 'tempo_medio_h'].join(',')
    ];

    Object.keys(groups)
      .sort(function (a, b) { return a.localeCompare(b, 'pt-BR'); })
      .forEach(function (k) {
        var g = groups[k];
        var pct = g.medidos > 0 ? ((g.noPrazo / g.medidos) * 100).toFixed(1) : '';
        var avg = g.medidos > 0 ? (g.somaHoras / g.medidos).toFixed(1) : '';
        rows.push([
          csvEscape(g.equipe),
          csvEscape(g.categoria),
          g.total,
          g.resolvidos,
          g.abertos,
          g.noPrazo,
          g.estourados,
          pct,
          avg
        ].join(','));
      });

    downloadCsv('resumo-sla.csv', rows.join('\r\n'));
  }

  function handleFile(file) {
    if (!file) return;
    if (!/\.csv$/i.test(file.name) && file.type && file.type.indexOf('csv') === -1 && file.type.indexOf('text') === -1) {
      showNotice('error', 'Selecione um arquivo com extensão .csv.');
      return;
    }

    var reader = new FileReader();
    reader.onload = function () {
      var result = parseTicketsCsv(String(reader.result || ''));
      if (result.error) {
        showNotice('error', result.error);
        return;
      }
      setDataset(result.records, file.name, true, result.warnings);
    };
    reader.onerror = function () {
      showNotice('error', 'Não foi possível ler o arquivo selecionado.');
    };
    reader.readAsText(file, 'utf-8');
  }

  function loadSampleData() {
    var result = parseTicketsCsv(window.PAINEL_SLA_SAMPLE_CSV || '');
    if (result.error) {
      showNotice('error', result.error);
      return;
    }
    setDataset(result.records, 'Dados fictícios de exemplo', false, []);
  }

  function bindEvents() {
    dom.csvFileInput.addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (file) handleFile(file);
      dom.csvFileInput.value = '';
    });

    dom.downloadTemplateBtn.addEventListener('click', function () {
      downloadCsv('chamados-exemplo.csv', (window.PAINEL_SLA_SAMPLE_CSV || '').replace(/\n/g, '\r\n'));
    });

    dom.exportSummaryBtn.addEventListener('click', exportSummaryCsv);
    dom.resetSampleBtn.addEventListener('click', loadSampleData);

    ['dragenter', 'dragover'].forEach(function (evtName) {
      dom.dropZone.addEventListener(evtName, function (e) {
        e.preventDefault();
        dom.dropZone.classList.add('is-dragover');
      });
    });

    ['dragleave', 'drop'].forEach(function (evtName) {
      dom.dropZone.addEventListener(evtName, function (e) {
        e.preventDefault();
        dom.dropZone.classList.remove('is-dragover');
      });
    });

    dom.dropZone.addEventListener('drop', function (e) {
      var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) handleFile(file);
    });

    [dom.dateStart, dom.dateEnd, dom.teamFilter, dom.categoryFilter, dom.statusFilter].forEach(function (input) {
      input.addEventListener('change', applyFiltersAndRender);
    });

    dom.clearFiltersBtn.addEventListener('click', function () {
      var dates = state.records.map(function (r) { return r.dataAbertura; }).sort();
      dom.dateStart.value = dates[0] || '';
      dom.dateEnd.value = dates[dates.length - 1] || '';
      dom.teamFilter.value = '';
      dom.categoryFilter.value = '';
      dom.statusFilter.value = 'todos';
      applyFiltersAndRender();
    });

    dom.groupTeamBtn.addEventListener('click', function () {
      state.groupMode = 'equipe';
      dom.groupTeamBtn.classList.add('is-active');
      dom.groupTeamBtn.setAttribute('aria-pressed', 'true');
      dom.groupAnalystBtn.classList.remove('is-active');
      dom.groupAnalystBtn.setAttribute('aria-pressed', 'false');
      renderBarList(dom.groupChart, groupRecords(state.filtered, state.groupMode));
    });

    dom.groupAnalystBtn.addEventListener('click', function () {
      state.groupMode = 'analista';
      dom.groupAnalystBtn.classList.add('is-active');
      dom.groupAnalystBtn.setAttribute('aria-pressed', 'true');
      dom.groupTeamBtn.classList.remove('is-active');
      dom.groupTeamBtn.setAttribute('aria-pressed', 'false');
      renderBarList(dom.groupChart, groupRecords(state.filtered, state.groupMode));
    });

    dom.sortButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.getAttribute('data-sort');
        if (state.sortKey === key) {
          state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          state.sortKey = key;
          state.sortDir = key === 'dataAbertura' || key === 'dataFechamento' ? 'desc' : 'asc';
        }
        state.page = 1;
        renderTable();
      });
    });

    dom.pageSizeSelect.addEventListener('change', function () {
      state.pageSize = Number(dom.pageSizeSelect.value) || 15;
      state.page = 1;
      renderTable();
    });

    dom.prevPageBtn.addEventListener('click', function () {
      if (state.page > 1) {
        state.page--;
        renderTable();
      }
    });

    dom.nextPageBtn.addEventListener('click', function () {
      var totalPages = Math.max(1, Math.ceil(state.filtered.length / state.pageSize));
      if (state.page < totalPages) {
        state.page++;
        renderTable();
      }
    });
  }

  function init() {
    cacheDom();
    bindEvents();
    loadSampleData();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
