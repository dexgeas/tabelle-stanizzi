(() => {
  'use strict';
  const D = window.STIPENDI;
  const $ = (s) => document.querySelector(s);
  const VIEWS = ['calcolo', 'tfr', 'tabella', 'fonti'];
  const DAY_MS = 864e5;
  const TFR_DAL = '2000-05-30'; // prima decorrenza del regime TFR, per i rapporti a tempo determinato
  const TFR_ACCESSORI_DAL = '2006-01-01'; // CCNL Scuola 29/11/2007, artt. 82-83
  const INFANZIA_25_ORE_DAL = '1990-09-01'; // DPR 399/1988, art. 14, comma 4
  const MAIN_ORDER = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'm', 'n'];
  const LABEL = {
    a: 'Tabellare', b: 'Ind. funzione', c: 'Vacanza contr.', d: 'Art. 7 L. 438/92', e: 'IIS',
    f: 'Pos. econ. ATA', g: 'IVC', m: 'IVC 2025', n: 'Anticipo CCNL', l: 'RPD', h: '13ª', i: 'CIA',
  };
  const ERAS = [
    { label: 'Classi biennali (1990-1995)' },
    { label: 'Sette fasce (1996-2015)' },
    { label: 'Sei fasce (2016-2024)' },
    { label: 'CCNL 2025-2027' },
  ];
  const T0 = Date.parse('1990-05-01');
  const T1 = Date.parse('2028-01-01');

  // ---------- helpers ----------
  const centesimi = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
  const nf = new Intl.NumberFormat('it-IT', centesimi);
  const csvFormat = new Intl.NumberFormat('it-IT', { ...centesimi, useGrouping: false });
  const eur = (v) => (!v ? '<span class="nil">—</span>' : nf.format(v));
  const csvNum = (v) => (v ? csvFormat.format(v) : '');
  const fdate = (s) => { if (!s) return ''; const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const qById = (id) => D.qualifiche.find((q) => q.id === id);
  const seriesId = (id) => qById(id).serie ?? id;
  const fullTimeHours = (q, date) => q.id === '7b' && date < INFANZIA_25_ORE_DAL ? 27 : q.ore_max;
  const countsFor13th = (voce) => voce.tredicesima ?? voce.fissa;
  const eraOf = (p) => (p.src === 'ccnl2527' ? 3 : p.fasce.length > 7 ? 0 : p.fasce.length === 7 ? 1 : 2);
  const inPeriod = (p, d) => p.dal <= d && (!p.al || p.al >= d);
  const findPeriod = (q, d) => D.periodi[seriesId(q)].find((p) => inPeriod(p, d));
  const findPrev = (q, d) => (D.previgenti[seriesId(q)] || []).find((p) => inPeriod(p, d));
  const periodText = (p) => (p.al ? `dal ${fdate(p.dal)} al ${fdate(p.al)}` : `dal ${fdate(p.dal)} in poi`);
  const today = () => new Date().toISOString().slice(0, 10);

  const FIXED = new Map();
  const SRC = { 'CCNL 25-27': 'ccnl2527', storico: 'storico' };
  D.correzioni.forEach((c) => FIXED.set(`${SRC[c.dataset]}|${c.q}|${c.dal}|${c.f}|${c.voce}`, c));
  const fixedFor = (q, p, f, voci) => voci.map((v) => FIXED.get(`${p.src}|${seriesId(q)}|${p.dal}|${f}|${v}`)).filter(Boolean);
  const anomalyFor = (q, dal, f) => D.anomalie.find((a) => a.q === seriesId(q) && a.f === f && (a.dal ? a.dal === dal : dal <= a.dal_max));
  const fixTitle = (list) => list.map((c) => `Valore corretto (${LABEL[c.voce]}): era ${nf.format(c.prima)} €, ora ${nf.format(c.dopo)} €`).join('\n');

  function calc(fascia, { date, ratio = 1, ggLav = null, ggMese = 30, tfrAccessori = true }) {
    const v = fascia.v;
    let totalFissa = 0, totalMag18 = 0, base13 = 0;
    Object.entries(v).forEach(([k, imp]) => {
      const voce = D.voci[k];
      if (voce.fissa) totalFissa += imp;
      if (voce.mag18) totalMag18 += imp;
      if (countsFor13th(voce)) base13 += imp;
    });
    const hImp = Math.round(base13 / 12 * 100) / 100 * ratio;
    const ciaRpd = v.i ?? v.l ?? 0;
    const mensileFisse = totalFissa / 12 * ratio;
    const tfrTeorica = date >= TFR_DAL ? mensileFisse : 0;
    const tfrUlteriore = date >= TFR_ACCESSORI_DAL ? ciaRpd / 12 * ratio : 0;
    const ggRatio = ggLav ? ggLav / ggMese : 1;
    return {
      totalFissa, totalMag18, hImp, ciaRpd, tfrTeorica, tfrUlteriore,
      tfrValutabile: (tfrTeorica + (tfrAccessori ? tfrUlteriore : 0)) * ggRatio,
      tfs: mensileFisse * 0.8,
      tfr: tfrTeorica * 0.8,
      passWeb: totalFissa * ratio + totalMag18 * 0.18 * ratio + hImp,
    };
  }

  function download(name, rows) {
    const text = '﻿' + rows.map((r) => r.map((c) => {
      const s = String(c ?? '');
      return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(';')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---------- state ----------
  const S = { view: 'calcolo', q: '1a', d: today(), hit: null, calcs: [], csv: null, ucsv: null };

  function readHash() {
    const h = new URLSearchParams(location.hash.slice(1));
    if (h.get('q') && qById(h.get('q'))) S.q = h.get('q');
    if (/^\d{4}-\d{2}-\d{2}$/.test(h.get('d') || '')) S.d = h.get('d');
    if (VIEWS.includes(h.get('v'))) S.view = h.get('v');
  }
  function writeHash() {
    history.replaceState(null, '', `#v=${S.view}&q=${S.q}&d=${S.d}`);
  }

  // ---------- views ----------
  function setView(v) {
    S.view = v;
    VIEWS.forEach((k) => {
      $('#tab-' + k).setAttribute('aria-selected', String(k === v));
      $('#view-' + k).hidden = k !== v;
    });
    $('.timeline-wrap').hidden = v === 'fonti' || v === 'tfr';
    if (v === 'tabella') renderUnified();
    if (v === 'tfr' && !$('#tfr-dal').value && !$('#tfr-al').value && $('#tfr-q').value !== S.q) {
      $('#tfr-q').value = S.q;
      setTfrLimits(true);
    }
    writeHash();
  }

  // ---------- timeline ----------
  function renderTimeline() {
    const periods = D.periodi[seriesId(S.q)];
    const pos = (t) => ((t - T0) / (T1 - T0)) * 100;
    let html = '';
    periods.forEach((p, i) => {
      const a = Date.parse(p.dal);
      const b = p.al ? Date.parse(p.al) + DAY_MS : T1;
      const cur = inPeriod(p, S.d);
      html += `<button type="button" class="tl-seg era-${eraOf(p)}" data-i="${i}" style="left:${pos(a)}%;width:${pos(b) - pos(a)}%"` +
        ` aria-label="Periodo ${periodText(p)}" title="${periodText(p)}"${cur ? ' aria-current="true"' : ''}></button>`;
    });
    const t = Date.parse(S.d);
    if (t >= T0 && t < T1) { const x = pos(t); html += `<div class="tl-marker${x > 88 ? ' tl-marker--r' : x < 12 ? ' tl-marker--l' : ''}" style="left:${x}%"><span>${fdate(S.d)}</span></div>`; }
    $('#timeline').innerHTML = html;

    let axis = '';
    for (let y = 1990; y <= 2025; y += 5) axis += `<span style="left:${pos(Date.parse(y + '-01-01'))}%">${y}</span>`;
    axis += `<span style="left:${pos(Date.parse('2027-01-01'))}%">2027</span>`;
    $('#timeline-axis').innerHTML = axis;

    const present = new Set(periods.map(eraOf));
    $('#timeline-legend').innerHTML = ERAS.map((e, i) => present.has(i)
      ? `<li><i class="tl-seg era-${i}" style="position:static"></i>${e.label}</li>` : '').join('');
    $('#timeline-caption').textContent = `${qById(S.q).nome}: ${periods.length} periodi con importi propri. Seleziona un tratto per spostarti a quella data.`;
  }

  // ---------- calcolo ----------
  function params() {
    const q = qById(S.q);
    const ore = $('#ore').valueAsNumber;
    const oreMax = fullTimeHours(q, S.d);
    const gm = parseInt($('#ggmese').value, 10);
    const ggMese = gm >= 28 && gm <= 31 ? gm : 30;
    const gl = parseInt($('#gglav').value, 10);
    const ggLav = gl > 0 && gl <= ggMese ? gl : null;
    const mode = document.querySelector('input[name="mode"]:checked').value;
    return { q, ore, oreMax, ratio: ore / oreMax, ggLav, ggMese, mode, divisor: mode === 'mensile' ? 12 : 1 };
  }

  function renderCalcolo() {
    renderTimeline();
    writeHash();
    const P = params();
    const p = findPeriod(S.q, S.d);
    const oreValide = $('#ore').validity.valid;
    const notes = [];
    $('#ore').setAttribute('aria-invalid', String(!oreValide));
    $('#res-title').textContent = P.q.nome;
    $('#confronto').innerHTML = '';
    if (!oreValide || !p) {
      const first = D.periodi[seriesId(S.q)][0].dal;
      const message = oreValide
        ? `Nessun importo per ${esc(P.q.nome)} al ${fdate(S.d)}. I dati di questa qualifica partono dal ${fdate(first)}: scegli una data successiva.`
        : `Inserisci un numero intero da 1 a ${P.oreMax} per le ore settimanali.`;
      $('#res-facts').innerHTML = '';
      $('#res-notes').innerHTML = `<div class="msg msg--err">${message}</div>`;
      $('#res-table').innerHTML = '';
      $('#csv-calcolo').disabled = true;
      S.calcs = []; S.csv = null;
      return;
    }
    $('#csv-calcolo').disabled = false;
    const era = eraOf(p);
    $('#res-facts').innerHTML = [
      ['Data', fdate(S.d)],
      ['Periodo', p.al ? `${fdate(p.dal)} – ${fdate(p.al)}` : `dal ${fdate(p.dal)}`],
      ['Ore', `${P.ore} su ${P.oreMax}`],
      ['Fonte', era === 3 ? '<span class="badge badge--new">CCNL 2025-27</span>' : '<span class="badge badge--old">Archivio storico</span>'],
    ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');

    if (P.ratio < 1) notes.push(['ok', `Importi riproporzionati a ${P.ore}/${P.oreMax} ore (coefficiente ${P.ratio.toFixed(4).replace('.', ',')}).`]);
    if (S.d < TFR_DAL) notes.push(['warn', 'Per la data scelta sono disponibili solo gli importi TFS.']);
    const prev = findPrev(S.q, S.d);
    if (prev) notes.push(['warn', `Gli importi sono quelli rideterminati dal CCNL 2025-27 con decorrenza 1° gennaio 2025. Più in basso trovi il confronto con quanto pagato prima del rinnovo (${periodText(prev)}).`]);
    $('#res-notes').innerHTML = notes.map(([k, t]) => `<div class="msg msg--${k}">${t}</div>`).join('');

    // columns
    const present = new Set();
    p.fasce.forEach((f) => Object.keys(f.v).forEach((k) => present.add(k)));
    const main = MAIN_ORDER.filter((k) => present.has(k));
    const hasL = present.has('l');
    const opts = { date: S.d, ratio: P.ratio, ggLav: P.ggLav, ggMese: P.ggMese };
    const per = P.mode === 'mensile' ? 'mensile' : 'annuo';

    let h = '<thead><tr>';
    h += '<th rowspan="2">Fascia</th>';
    h += `<th class="group" colspan="${main.length}">Voci fisse e continuative, € ${per === 'mensile' ? 'mensili' : 'annui'}</th>`;
    h += '<th rowspan="2">13ª teorica<br><small>annua</small></th>';
    h += `<th rowspan="2">${hasL ? 'RPD' : 'CIA'}<br><small>${per}</small></th>`;
    h += `<th class="group g-tot" colspan="2">Totali, € ${per === 'mensile' ? 'mensili' : 'annui'}</th>`;
    h += '<th rowspan="2">Voce unica PassWeb<br><small>annua</small></th>';
    h += '<th class="group g-tfr" colspan="2">Retribuzione TFR, € mensili</th>';
    h += '<th class="group g-tfs" colspan="3">Imponibile, € mensili</th>';
    h += '</tr><tr>';
    main.forEach((k) => {
      const m = D.voci[k];
      h += `<th title="${esc(m.n)}">${LABEL[k] || k}<div class="flags">` +
        `<b class="${countsFor13th(m) ? 'on' : ''}" title="${countsFor13th(m) ? 'Valutabile' : 'Non valutabile'} ai fini della 13ª">13ª</b>` +
        `<b class="${m.mag18 ? 'on' : ''}" title="${m.mag18 ? 'Maggiorabile' : 'Non maggiorabile'} del 18%">+18%</b></div></th>`;
    });
    h += '<th>Fisse e cont.</th><th>Maggiorabili</th>';
    h += `<th>Teorica</th><th>Valutabile<br><small>${P.ggLav ? `${P.ggLav}/${P.ggMese} gg` : 'mese intero'}</small></th>`;
    h += '<th>TFS</th><th>TFR (80%)</th><th>Ulteriore TFR (100%)</th></tr></thead><tbody>';

    const csv = [['Fascia', ...main.map((k) => D.voci[k].n), '13ª teorica', hasL ? 'RPD' : 'CIA', 'Fisse e continuative', 'Maggiorabili 18%', 'PassWeb', 'TFR teorica', 'TFR valutabile', 'Imponibile TFS', 'Imponibile TFR (80%)', 'Ulteriore imponibile TFR (100%)']];
    S.calcs = [];
    p.fasce.forEach((f) => {
      const c = calc(f, opts);
      S.calcs.push({ f: f.f, d: f.d, tfs: c.tfs, tfr: c.tfr });
      const anom = anomalyFor(S.q, p.dal, f.f);
      h += `<tr${S.hit === f.f ? ' class="hit"' : ''}>`;
      h += `<td${anom ? ` class="anom" title="${esc(anom.nota)}"` : ''}>${esc(f.d)}</td>`;
      const row = [f.d];
      main.forEach((k) => {
        const val = f.v[k] ? (f.v[k] / P.divisor) * P.ratio : 0;
        const fx = fixedFor(S.q, p, f.f, [k]);
        h += `<td${fx.length ? ` class="fixed" title="${esc(fixTitle(fx))}"` : ''}><span class="v">${eur(val)}</span></td>`;
        row.push(csvNum(val));
      });
      const hOrig = (f.v.h ?? 0) * P.ratio;
      const hNota = hOrig && Math.abs(hOrig - c.hImp) >= 0.01
        ? ` title="13ª registrata nell'archivio: ${nf.format(hOrig)} €"` : '';
      h += `<td${hNota}>${eur(c.hImp)}</td>`;
      const cr = (c.ciaRpd / P.divisor) * P.ratio;
      const fxi = fixedFor(S.q, p, f.f, ['i']);
      h += `<td${fxi.length ? ` class="fixed" title="${esc(fixTitle(fxi))}"` : ''}><span class="v">${eur(cr)}</span></td>`;
      const tf = (c.totalFissa / P.divisor) * P.ratio, tm = (c.totalMag18 / P.divisor) * P.ratio;
      h += `<td class="tot">${eur(tf)}</td><td class="tot">${eur(tm)}</td>`;
      h += `<td class="key">${eur(c.passWeb)}</td>`;
      h += `<td>${eur(c.tfrTeorica)}</td><td>${eur(c.tfrValutabile)}</td>`;
      h += `<td class="key">${eur(c.tfs)}</td><td class="key">${eur(c.tfr)}</td><td>${eur(c.tfrUlteriore)}</td></tr>`;
      row.push(csvNum(c.hImp), csvNum(cr), csvNum(tf), csvNum(tm), csvNum(c.passWeb), csvNum(c.tfrTeorica), csvNum(c.tfrValutabile), csvNum(c.tfs), csvNum(c.tfr), csvNum(c.tfrUlteriore));
      csv.push(row);
    });
    h += '</tbody>';
    const t = $('#res-table');
    t.innerHTML = h;
    const r1 = t.querySelector('thead tr');
    t.style.setProperty('--h1', r1.getBoundingClientRect().height + 'px');
    S.csv = { name: `stanizzi_${S.q}_${S.d}.csv`, rows: csv };

    if (prev) renderConfronto(p, prev, opts);
  }

  function renderConfronto(p, prev, opts) {
    let h = '<h3>Confronto con gli importi pagati prima del rinnovo</h3>';
    h += `<p>Importi annui delle voci fisse e continuative e imponibile TFS mensile. A sinistra quanto in vigore ${periodText(prev)}, comprensivo dell'IVC 2025 se prevista; a destra i valori del CCNL 2025-27.</p>`;
    h += '<div class="table-scroll"><table class="grid"><thead><tr><th>Fascia</th><th>Fisse annue prima (€)</th><th>Fisse annue CCNL 2025-27 (€)</th><th>Differenza annua (€)</th><th>Imp. TFS prima (€)</th><th>Imp. TFS CCNL 2025-27 (€)</th><th>Differenza (€)</th></tr></thead><tbody>';
    p.fasce.forEach((f, i) => {
      const o = prev.fasce.find((x) => x.f === f.f) || prev.fasce[i];
      if (!o) return;
      const a = calc(o, opts), b = calc(f, opts);
      const fa = a.totalFissa * opts.ratio, fb = b.totalFissa * opts.ratio;
      h += `<tr><td>${esc(f.d)}</td><td>${eur(fa)}</td><td>${eur(fb)}</td><td class="tot">${delta(fb - fa)}</td>` +
        `<td>${eur(a.tfs)}</td><td>${eur(b.tfs)}</td><td class="tot">${delta(b.tfs - a.tfs)}</td></tr>`;
    });
    h += '</tbody></table></div>';
    $('#confronto').innerHTML = h;
  }
  const delta = (v) => (Math.abs(v) < 0.005 ? '<span class="nil">0,00</span>' : `${v > 0 ? '+' : '−'}${nf.format(Math.abs(v))}`);

  function reverse() {
    const out = $('#rev-out');
    const tipo = $('#rev-tipo').value;
    const raw = $('#rev-importo').value.trim().replace(/\./g, '').replace(',', '.');
    const v = parseFloat(raw);
    if (!$('#ore').validity.valid) { $('#ore').reportValidity(); return; }
    if (!S.calcs.length) { out.innerHTML = '<div class="msg msg--err">Per questa data non ci sono importi: scegli prima una data coperta dai dati.</div>'; return; }
    if (!raw || isNaN(v)) { out.innerHTML = '<div class="msg msg--err">Scrivi un importo mensile, ad esempio 1163,78.</div>'; return; }
    if (tipo === 'tfr' && S.d < TFR_DAL) { out.innerHTML = '<div class="msg msg--err">Per questa data cerca sull’imponibile TFS.</div>'; return; }
    let best = null, diff = Infinity;
    S.calcs.forEach((c) => { const d = Math.abs(c[tipo] - v); if (d < diff) { diff = d; best = c; } });
    S.hit = best.f;
    renderCalcolo();
    const lbl = tipo === 'tfs' ? 'imponibile TFS' : 'imponibile TFR';
    out.innerHTML = diff <= 0.01
      ? `<div class="msg msg--ok">L'importo corrisponde alla fascia <strong>${esc(best.d)}</strong> (${lbl} ${nf.format(best[tipo])} €). La riga è evidenziata nella tabella.</div>`
      : `<div class="msg msg--warn">Nessuna corrispondenza esatta. La fascia più vicina è <strong>${esc(best.d)}</strong>: ${lbl} ${nf.format(best[tipo])} €, differenza ${nf.format(diff)} €.</div>`;
  }

  // ---------- TFR per periodo ----------
  const overlaps2025 = (dal, al) => Boolean(dal && al && dal <= '2025-12-31' && al >= '2025-01-01');
  const monthStart = (date) => date.slice(0, 7) + '-01';
  const isoDay = (time) => new Date(time).toISOString().slice(0, 10);
  const laterDate = (a, b) => a > b ? a : b;
  const earlierDate = (a, b) => a < b ? a : b;
  const serviceDays = (dal, al) => (Date.parse(al) - Date.parse(dal)) / DAY_MS + 1;
  const cent = (v) => Math.round(v * 100); // importi in centesimi interi, per sommare senza errori
  const fromCent = (c) => c / 100;
  // Data completa: anno di quattro cifre dal 1990, giorno esistente nel calendario.
  const completeDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && s >= '1990-01-01' && s <= '2099-12-31' && isoDay(Date.parse(s)) === s;
  const tfrStart = (q) => laterDate(TFR_DAL, D.periodi[seriesId(q.id)][0].dal);
  let tfrCsv = null;

  // Non tocca mai le date mentre si scrivono: cambiare min/max di un campo data
  // durante la digitazione azzera la parte già scritta (succede in Chrome ed Edge).
  function setTfrLimits(resetOre = false) {
    const q = qById($('#tfr-q').value);
    const start = tfrStart(q);
    ['#tfr-dal', '#tfr-al'].forEach((s) => {
      const input = $(s);
      if (input.min !== start && document.activeElement !== input) input.min = start;
    });
    const ore = $('#tfr-ore');
    const oreMax = fullTimeHours(q, start);
    if (resetOre) ore.value = oreMax;
    if (ore.max !== String(oreMax)) ore.max = oreMax;
    $('#tfr-ore-note').textContent = q.id === '7a'
      ? 'Tempo pieno di 24 ore, incluse 2 ore di programmazione.'
      : `Tempo pieno di ${oreMax} ore.`;
    updateTfrPrev();
  }

  function updateTfrPrev() {
    const dal = $('#tfr-dal').value;
    const al = $('#tfr-al').value;
    $('#tfr-prev-field').hidden = !(completeDate(dal) && completeDate(al) && overlaps2025(dal, al));
  }

  function tfrFascia(periodo, anni) {
    return periodo.fasce.find((f) => {
      const [min, max = Infinity] = f.d.match(/\d+/g).map(Number);
      return min <= anni && anni <= max;
    });
  }

  function tfrRows({ q, dal, al, ore, anni, accessori, usePrev }) {
    const rows = [];
    for (let month = monthStart(dal); month <= al;) {
      const [year, number] = month.split('-').map(Number);
      const last = isoDay(Date.UTC(year, number, 0));
      const from = laterDate(dal, month);
      const to = earlierDate(al, last);
      const meseIntero = from === month && to === last;
      const monthDays = serviceDays(from, to);
      // Frazioni in trentesimi; per il mese intero l'importo mensile spetta per intero.
      // Se cambia la tariffa in un mese intero, si ripartisce per giorni di calendario.
      const divisor = meseIntero ? monthDays : 30;

      for (let start = from; start <= to;) {
        const periodo = (usePrev && findPrev(q.id, start)) || findPeriod(q.id, start);
        const fascia = periodo && tfrFascia(periodo, anni);
        if (!fascia) return null;
        const end = earlierDate(to, periodo.al || to);
        const days = serviceDays(start, end);
        const c = calc(fascia, {
          date: start, ratio: ore / fullTimeHours(q, start),
          ggLav: days, ggMese: divisor, tfrAccessori: accessori,
        });
        const quota = days / divisor;
        const split = meseIntero && days < monthDays;
        rows.push({
          start, end, days, month, monthDays, meseIntero, fascia: fascia.d,
          // Ogni importo è arrotondato al centesimo come appare in tabella.
          teorica: cent(c.tfrTeorica),
          // Nel totale della teorica il mese intero conta una volta: le parti di un mese diviso pesano per giorni.
          teoricaTot: cent(split ? c.tfrTeorica * quota : c.tfrTeorica),
          valutabile: cent(c.tfrValutabile),
          tfs: cent(c.tfs * quota),
          tfr: cent(c.tfr * quota),
          ulteriore: accessori ? cent(c.tfrUlteriore * quota) : 0,
        });
        if (end === to) break;
        start = isoDay(Date.parse(end) + DAY_MS);
      }
      if (to === al) break;
      month = isoDay(Date.parse(last) + DAY_MS);
    }
    return rows;
  }

  function tfrTotals(rows) {
    const sum = (k) => rows.reduce((t, r) => t + r[k], 0);
    const months = [...new Set(rows.map((r) => r.month))];
    return {
      teorica: sum('teoricaTot'), valutabile: sum('valutabile'), tfs: sum('tfs'), tfr: sum('tfr'), ulteriore: sum('ulteriore'),
      days: sum('days'), months: months.length,
      fullMonths: months.filter((m) => rows.find((r) => r.month === m).meseIntero).length,
    };
  }

  function resetTfrResult(message, isError = false) {
    $('#tfr-facts').hidden = true;
    $('#tfr-summary').hidden = true;
    $('#tfr-output').hidden = true;
    $('#csv-tfr').disabled = true;
    tfrCsv = null;
    const status = $('#tfr-status');
    status.className = isError ? 'msg msg--err tfr-note' : 'tfr-note';
    status.textContent = message;
  }

  // Controlla i dati del modulo. Restituisce l'errore da mostrare e il campo da correggere.
  function tfrError({ q, dal, al, ore, oreMax, anni }) {
    const start = tfrStart(q);
    const dateMsg = (label, value) => {
      if (!value) return `Completa la data «${label}»: giorno, mese e anno di quattro cifre.`;
      if (!completeDate(value)) return `Controlla la data «${label}»: l’anno deve avere quattro cifre ed essere tra il 1990 e il 2099.`;
      if (value < start) {
        return start === TFR_DAL
          ? `La data «${label}» è prima del ${fdate(TFR_DAL)}. Il TFR si calcola dal ${fdate(TFR_DAL)} in poi.`
          : `La data «${label}» è prima del ${fdate(start)}. Per ${q.nome} i dati partono da quel giorno.`;
      }
      return '';
    };
    const errDal = dateMsg('Dal', dal);
    if (errDal) return ['#tfr-dal', errDal];
    const errAl = dateMsg('Al', al);
    if (errAl) return ['#tfr-al', errAl];
    if (al < dal) return ['#tfr-al', 'La data «Al» è prima della data «Dal». Inverti le date o correggile.'];
    if (!Number.isInteger(ore) || ore < 1 || ore > oreMax) return ['#tfr-ore', `Ore settimanali non valide: scrivi un numero intero da 1 a ${oreMax}.`];
    if (!Number.isInteger(anni) || anni < 0 || anni > 60) return ['#tfr-anz', 'Anzianità stipendiale non valida: scrivi gli anni compiuti, un numero intero da 0 a 60.'];
    return null;
  }

  function renderTfr(event) {
    event.preventDefault();
    const q = qById($('#tfr-q').value);
    const dal = $('#tfr-dal').value;
    const al = $('#tfr-al').value;
    const ore = $('#tfr-ore').valueAsNumber;
    const oreMax = fullTimeHours(q, tfrStart(q));
    const anni = $('#tfr-anz').valueAsNumber;
    ['#tfr-dal', '#tfr-al', '#tfr-ore', '#tfr-anz'].forEach((s) => $(s).removeAttribute('aria-invalid'));
    const error = tfrError({ q, dal, al, ore, oreMax, anni });
    if (error) {
      $(error[0]).setAttribute('aria-invalid', 'true');
      resetTfrResult(error[1], true);
      return;
    }
    const accessori = $('#tfr-accessori').checked;
    const in2025 = overlaps2025(dal, al);
    const usePrev = in2025 && $('#tfr-prev').checked;
    const rows = tfrRows({ q, dal, al, ore, anni, accessori, usePrev });
    if (!rows) {
      resetTfrResult('Per questa qualifica e fascia mancano dati in una parte del periodo indicato.', true);
      return;
    }
    const tot = tfrTotals(rows);
    const showUlt = accessori && tot.ulteriore > 0;
    const money = (c) => nf.format(fromCent(c));

    const facts = [['Qualifica', q.nome], ['Periodo', `${fdate(dal)} – ${fdate(al)}`], ['Ore settimanali', `${ore} su ${oreMax}`], ['Anzianità', `${anni} ${anni === 1 ? 'anno' : 'anni'}`]];
    if (in2025) facts.push(['Tabella 2025', usePrev ? 'Prima del rinnovo' : 'CCNL 2025–27']);
    $('#tfr-facts').innerHTML = facts.map(([key, value]) => `<div><dt>${key}</dt><dd>${esc(value)}</dd></div>`).join('');
    $('#tfr-facts').hidden = false;

    const mesi = `${tot.months} ${tot.months === 1 ? 'mese' : 'mesi'}${tot.fullMonths !== tot.months ? `, ${tot.fullMonths} interi` : ''}`;
    const cards = [
      ['Imponibile TFR (80%)', money(tot.tfr), true],
      ...(showUlt ? [['Ulteriore imponibile TFR (100%)', money(tot.ulteriore), true]] : []),
      ['Imponibile TFS', money(tot.tfs)],
      ['Retribuzione TFR valutabile', money(tot.valutabile)],
      ['Retribuzione TFR teorica', money(tot.teorica)],
    ].map(([k, v, key]) => `<div${key ? ' class="key"' : ''}><dt>${k}</dt><dd>${v} €</dd></div>`);
    cards.push(`<div><dt>Servizio</dt><dd>${tot.days} giorni<small>${esc(mesi)}</small></dd></div>`);
    $('#tfr-summary').innerHTML = `<h3>Totali del periodo</h3><dl>${cards.join('')}</dl>`;
    $('#tfr-summary').hidden = false;

    $('#tfr-table').classList.toggle('no-ult', !showUlt);
    let hasShortMonth = false;
    $('#tfr-table tbody').innerHTML = rows.map((r, i) => {
      const firstMonth = r.month === rows[0].month;
      const firstSegment = i === 0 || r.month !== rows[i - 1].month;
      const shortMonth = firstSegment && r.monthDays < 15;
      if (shortMonth) hasShortMonth = true;
      const label = i === 0 ? '<small class="tfr-period-label">Primo mese</small>' : '';
      return `<tr${firstMonth ? ' class="tfr-first"' : ''}>
        <th scope="row">${label}<span>${fdate(r.start)}</span><span class="tfr-period-end"> – ${fdate(r.end)}</span></th>
        <td>${r.days}${shortMonth ? ' *' : ''}</td>
        <td>${money(r.teorica)}</td>
        <td>${money(r.valutabile)}</td>
        <td class="key">${money(r.tfs)}</td>
        <td class="key">${money(r.tfr)}</td>
        <td class="tfr-ult">${money(r.ulteriore)}</td>
        <td>${esc(r.fascia)}</td>
      </tr>`;
    }).join('');
    $('#tfr-table tfoot').innerHTML = `<tr>
        <th scope="row">Totale<small>${esc(mesi)}</small></th>
        <td>${tot.days}</td>
        <td>${money(tot.teorica)}</td>
        <td>${money(tot.valutabile)}</td>
        <td class="key">${money(tot.tfs)}</td>
        <td class="key">${money(tot.tfr)}</td>
        <td class="tfr-ult">${money(tot.ulteriore)}</td>
        <td></td>
      </tr>`;
    $('#tfr-output').hidden = false;

    const head = ['Dal', 'Al', 'Giorni di servizio', 'Fascia', 'Retribuzione TFR teorica', 'Retribuzione TFR valutabile', 'Imponibile TFS', 'Imponibile TFR (80%)', ...(showUlt ? ['Ulteriore imponibile TFR (100%)'] : [])];
    const csvRow = (r) => [r.teorica, r.valutabile, r.tfs, r.tfr, ...(showUlt ? [r.ulteriore] : [])].map((c) => csvNum(fromCent(c)));
    tfrCsv = {
      name: `stanizzi_tfr_${q.id}_${dal}_${al}.csv`,
      rows: [head,
        ...rows.map((r) => [fdate(r.start), fdate(r.end), r.days, r.fascia, ...csvRow(r)]),
        ['Totale', mesi, tot.days, '', ...csvRow(tot)]],
    };
    $('#csv-tfr').disabled = false;

    const status = $('#tfr-status');
    status.className = hasShortMonth ? 'msg msg--warn tfr-note' : 'tfr-note';
    status.textContent = hasShortMonth
      ? '* Mese con meno di 15 giorni di servizio nell’intervallo. La frazione da sola non raggiunge la soglia per l’accantonamento TFR.'
      : '';
  }

  // ---------- tabella unica ----------
  const MONTHLY_ONLY = ['tfs', 'tfr', 'tfr-ulteriore'];
  const ANNUAL_ONLY = ['passweb'];
  function measure(voce, f, p) {
    const c = calc(f, { date: p.al || p.dal });
    switch (voce) {
      case 'stip': return (f.v.a || 0) + (f.v.e || 0);
      case 'a': return f.v.a || 0;
      case 'fisse': return c.totalFissa;
      case 'ciarpd': return c.ciaRpd;
      case 'passweb': return c.passWeb;
      case 'tfs': return c.tfs;
      case 'tfr': return c.tfr;
      case 'tfr-ulteriore': return c.tfrUlteriore;
    }
    return 0;
  }
  const VOCE_FIX = { ciarpd: ['i'], stip: ['a', 'e'], a: ['a'], fisse: ['a'], passweb: ['a'], tfs: ['a'], tfr: ['a'], 'tfr-ulteriore': ['i'] };

  function renderUnified() {
    const q = $('#u-q').value;
    const voce = $('#u-voce').value;
    const fixedPeriod = MONTHLY_ONLY.includes(voce) || ANNUAL_ONLY.includes(voce);
    $('#u-mode').disabled = fixedPeriod;
    const mode = document.querySelector('input[name="u-mode"]:checked').value;
    const div = fixedPeriod ? 1 : mode === 'mensile' ? 12 : 1;
    const showDelta = $('#u-delta').checked;
    const withPrev = $('#u-prev').checked;
    const from = $('#u-from').value + '-01-01';

    const serie = seriesId(q);
    const vig = D.periodi[serie].filter((p) => !p.al || p.al >= from).slice().reverse();
    let rows = [];
    vig.forEach((p) => {
      rows.push({ p, kind: p.src === 'ccnl2527' ? 'new' : 'old' });
      if (withPrev && p.src === 'ccnl2527' && p.dal.startsWith('2025')) {
        (D.previgenti[serie] || []).slice().reverse().forEach((pp) => rows.push({ p: pp, kind: 'prev' }));
      }
    });

    const voceLabel = $('#u-voce').selectedOptions[0].textContent;
    const perLbl = MONTHLY_ONLY.includes(voce) ? 'mensile' : ANNUAL_ONLY.includes(voce) ? 'annuo' : mode === 'mensile' ? 'mensile' : 'annuo';
    $('#u-caption').textContent = `${qById(q).nome}. Valore mostrato: ${voceLabel}, importo ${perLbl} lordo in euro per fascia di anzianità, dal periodo più recente al più vecchio. ` +
      (withPrev ? 'Le righe in ocra sono gli importi 2025 pagati prima del rinnovo, poi sostituiti dal CCNL 2025-27. ' : '') +
      'I valori sottolineati in rosso sono stati corretti rispetto al file originale.';

    let h = '<tbody>';
    let sig = null, first = true;
    const csv = [];
    rows.forEach((r, idx) => {
      const p = r.p;
      const s = p.fasce.map((f) => f.d).join('|');
      if (s !== sig) {
        sig = s;
        h += `<tr class="era${first ? ' first' : ''}"><th>Periodo</th>${p.fasce.map((f) => `<th class="fx">${esc(f.d)}</th>`).join('')}</tr>`;
        csv.push(['Periodo', 'Dal', 'Al', 'Tipo', ...p.fasce.map((f) => f.d)]);
        first = false;
      }
      const next = rows[idx + 1] && rows[idx + 1].p.fasce.map((f) => f.d).join('|') === s ? rows[idx + 1].p : null;
      const tag = r.kind === 'new' ? 'CCNL 2025-27' : r.kind === 'prev' ? 'prima del rinnovo' : '';
      const label = `<span class="per">${p.al ? `${fdate(p.dal)} – ${fdate(p.al)}` : `dal ${fdate(p.dal)}`}${tag ? `<small>${tag}</small>` : ''}</span>`;
      h += `<tr class="${r.kind}"><td>${label}</td>`;
      const crow = [p.al ? `${fdate(p.dal)} - ${fdate(p.al)}` : `dal ${fdate(p.dal)}`, fdate(p.dal), fdate(p.al), tag || 'archivio'];
      p.fasce.forEach((f, i) => {
        const v = measure(voce, f, p) / div;
        const fx = fixedFor(q, p, f.f, VOCE_FIX[voce]);
        const anom = anomalyFor(q, p.dal, f.f);
        const cls = [fx.length ? 'fixed' : '', anom ? 'anom' : ''].filter(Boolean).join(' ');
        const title = [fx.length ? fixTitle(fx) : '', anom ? anom.nota : ''].filter(Boolean).join('\n');
        let dl = '';
        if (showDelta && next && next.fasce[i]) {
          const pv = measure(voce, next.fasce[i], next) / div;
          const dv = v - pv;
          if (pv && Math.abs(dv) >= 0.005) dl = `<span class="delta ${dv > 0 ? 'up' : 'down'}">${dv > 0 ? '+' : '−'}${nf.format(Math.abs(dv))}</span>`;
        }
        h += `<td${cls ? ` class="${cls}" title="${esc(title)}"` : ''}><span class="v">${v ? nf.format(v) : '<span class="nil">—</span>'}</span>${dl}</td>`;
        crow.push(csvNum(v));
      });
      h += '</tr>';
      csv.push(crow);
    });
    h += '</tbody>';
    $('#u-table').innerHTML = h;
    S.ucsv = { name: `stanizzi_tabella_${q}_${voce}.csv`, rows: csv };
  }

  // ---------- fonti ----------
  function renderFonti() {
    const byQ = (id) => qById(id).nome;
    const qGroup = (qs) => { const base = byQ(qs[0]); const sub = qs.slice(1).map((id) => (byQ(id).match(/\((.+)\)/) || [])[1]).filter(Boolean); return sub.length ? `${base} (anche ${sub.join(' e ')})` : base; };
    const vlabel = { a: 'Stipendio tabellare', i: 'CIA' };
    const groups = new Map();
    D.correzioni.forEach((c) => {
      const k = `${c.voce}|${c.dal}|${c.prima}|${c.dopo}|${c.f}`;
      if (!groups.has(k)) groups.set(k, { ...c, qs: [] });
      const g = groups.get(k);
      if (!g.qs.includes(c.q)) g.qs.push(c.q);
    });
    const merged = new Map();
    groups.forEach((g) => {
      const k = `${g.voce}|${g.dal}|${g.prima}|${g.dopo}|${g.qs.join(',')}`;
      if (!merged.has(k)) merged.set(k, { ...g, fs: [] });
      merged.get(k).fs.push(g.f);
    });
    const rows = [...merged.values()].map((g) => `<tr><td>${esc(qGroup(g.qs))}</td><td>${g.fs.length === 6 ? 'tutte' : g.fs.join(', ')}</td><td>${fdate(g.dal)}</td><td>${vlabel[g.voce]}</td><td>${nf.format(g.prima)} €</td><td class="tot">${nf.format(g.dopo)} €</td></tr>`).join('');

    $('#fonti').innerHTML = `
      <h2>Cosa contiene il sito</h2>
      <p>Le tabelle riuniscono in un'unica serie l'archivio storico Stanizzi (dal 1° maggio 1990 al 2025) e gli importi del CCNL Istruzione e Ricerca 2025-2027. Dal 1° gennaio 2025 valgono gli importi rideterminati dal nuovo contratto; quelli pagati nel 2025 prima del rinnovo, comprensivi dell'IVC 2025, restano consultabili nel confronto e nella tabella unica.</p>
      <p>Il CCNL 2025-2027 è stato sottoscritto in via definitiva il 1° luglio 2026 e conferma l'ipotesi del 1° aprile 2026. Gli aumenti tabellari decorrono dal 1° gennaio 2025, 2026 e 2027; CIA e RPD aumentano dal 1° gennaio 2027. Le posizioni economiche ATA restano agli importi in vigore (700, 1.300 e 2.000 € annui).</p>

      <h2>Correzioni ai dati</h2>
      <p>Gli importi storici dei profili disponibili sono stati confrontati con il foglio Stanizzi del 1° aprile 2026. I tabellari, la RPD e il CIA dal 2024 al 2027 sono stati verificati con le tabelle A2, A3 e A5 dei rispettivi CCNL. Le correzioni già recepite compaiono sottolineate in rosso.</p>
      <div class="table-scroll"><table class="grid grid--plain"><thead><tr><th>Qualifica</th><th>Fasce</th><th>Dal</th><th>Voce</th><th>Prima</th><th>Corretto</th></tr></thead><tbody>${rows}</tbody></table></div>
      <h3>La tredicesima nel 2010</h3>
      <p>Per un docente di infanzia o primaria in prima fascia, da luglio 2010 il foglio Stanizzi calcola € 1.622,44 sommando tabellare, IIS e IVC e dividendo per 12. Nell’archivio di base la tredicesima è di € 1.610,36, pari a tabellare e IIS divisi per 12. La RPD di € 164,00 mensili porta la stima della valutabile TFR per un mese intero a € 1.786,44.</p>

      <h2>Da verificare nella fonte storica</h2>
      <ul>${D.anomalie.map((a) => `<li><strong>${esc(byQ(a.q))}</strong>: ${esc(a.nota)}</li>`).join('')}</ul>
      <p>Questi valori sono stati lasciati come nel file originale; nelle tabelle la cella della fascia è evidenziata in rosa.</p>

      <h2>Come sono calcolati i valori</h2>
      <ul>
        <li><strong>Voci fisse e continuative.</strong> Somma del tabellare, dell’IIS, delle posizioni economiche, dell’IVC e delle voci storiche fisse.</li>
        <li><strong>13ª teorica.</strong> Somma delle voci annue tredicesimabili divisa per 12, come nella scheda di calcolo Stanizzi. Se l’archivio riporta un importo diverso, lo trovi passando sulla cella.</li>
        <li><strong>Voce unica PassWeb.</strong> Voci fisse, maggiorazione del 18% sulle voci previste e tredicesima teorica, su base annua.</li>
        <li><strong>Imponibili mensili TFS e TFR.</strong> Per un mese ordinario, l’80% delle voci mensili comuni. Dal 1° gennaio 2006 il CIA o la RPD, se spettanti, concorrono al 100% nel campo «Ulteriore imponibile TFR». I valori TFR sono consultabili dal 30 maggio 2000. Il regime applicabile dipende dal rapporto di lavoro.</li>
        <li><strong>Retribuzione TFR teorica e valutabile.</strong> La teorica è la base mensile da tabella rapportata all’orario. La valutabile stima le voci utili, compreso il CIA o la RPD dal 2006 se spettanti, in proporzione ai giorni retribuiti indicati. In ListaPosPA si usa quanto effettivamente corrisposto, con la tredicesima valorizzata nel mese di pagamento.</li>
        <li><strong>TFR per periodo.</strong> Il calcolo usa le date di servizio, estremi inclusi, e la fascia corrispondente all’anzianità stipendiale. Le frazioni di mese si stimano in trentesimi. Per un mese intero si usa l’intero importo mensile, ripartito per giorni di calendario se cambia il tabellare all’interno del mese. Se cambiano ore o anzianità stipendiale, calcola separatamente ciascun intervallo.</li>
        <li><strong>Part-time.</strong> Gli importi sono riproporzionati alle ore settimanali del contratto. Il tempo pieno è di 24 ore nella primaria (22 di insegnamento e 2 di programmazione), 25 nell’infanzia (27 fino al 31 agosto 1990), 18 nella secondaria e 36 per il personale ATA.</li>
      </ul>

      <h2>Fonti</h2>
      <ul>
        <li><a href="https://www.aranagenzia.it/documento_pubblico/contratto-collettivo-nazionale-di-lavoro-sui-principali-aspetti-del-trattamento-economico-del-personale-del-comparto-istruzione-e-ricerca-triennio-2025-2027/" rel="noopener">CCNL Istruzione e Ricerca 2025-2027, testo definitivo del 1° luglio 2026</a> (tabelle A2, A3, A5)</li>
        <li><a href="https://www.aranagenzia.it/novita/ccnl-comparto-istruzione-e-ricerca-triennio-2022-2024/" rel="noopener">CCNL Istruzione e Ricerca 2022-2024</a> (tabelle A2, A3, A5)</li>
        <li><a href="https://www.aranagenzia.it/documento_pubblico/contratto-collettivo-nazionale-di-lavoro-del-personale-del-comparto-istruzione-e-ricerca-periodo-2019-2021/" rel="noopener">CCNL Istruzione e Ricerca 2019-2021</a> (art. 43, orario dei docenti)</li>
        <li><a href="https://www.gazzettaufficiale.it/eli/id/1988/09/10/088G0460/sg" rel="noopener">DPR 399/1988</a> (art. 14, orario storico)</li>
        <li><a href="https://www.aranagenzia.it/documento_pubblico/contratto-collettivo-nazionale-di-lavoro-relativo-al-personale-del-comparto-scuola-per-il-quadriennio-normativo-2006-2009-e-biennio-economico-2006-2007/" rel="noopener">CCNL Scuola 29 novembre 2007</a> (artt. 82 e 83, CIA e RPD ai fini TFR)</li>
        <li><a href="https://www.inps.it/content/dam/inps-site/it/scorporati/circolari-e-messaggi/2023/05/Circolare_14152/Allegati/14163_Messaggio-numero-1645-del-08-05-2023_Allegato-n-1.pdf" rel="noopener">INPS, Manuale integrato TFR</a> (campi della denuncia retributiva)</li>
        <li><a href="https://www.inps.it/it/it/dettaglio-scheda.it.schede-servizio-strumento.schede-servizi.il-trattamento-di-fine-rapporto-tfr-per-i-dipendenti-pubblici-50229.il-trattamento-di-fine-rapporto-tfr-per-i-dipendenti-pubblici.html" rel="noopener">INPS, TFR per i dipendenti pubblici</a> (soglia di 15 giorni)</li>
        <li><a href="https://www.info-scuole.it/doc/2013/retribuzioni/usr-veneto_nota_110313.pdf" rel="noopener">USR Veneto e assistenza NoiPA, 11 marzo 2013</a> (retribuzione mensile e frazioni in trentesimi)</li>
        <li><a href="https://www.inps.it/docallegati/Configurazione/Redazionale/Lists/Normative/01-08-2002-Circ30.pdf" rel="noopener">INPDAP, circolare n. 30/2002</a> (decorrenze TFR)</li>
        <li><a href="https://www.orizzontescuola.it/stipendi-personale-ata-nel-cedolino-di-luglio-gli-aumenti-con-gli-arretrati-da-maggio-posizioni-economiche-rivalutate-fino-a-2-000-euro/" rel="noopener">Orizzonte Scuola: posizioni economiche ATA rivalutate fino a 2.000 €</a></li>
        <li><a href="https://www.anaascuole.org/tabelle-stanizzi-aggiornate/" rel="noopener">Tabelle Stanizzi, versione del 1° aprile 2026</a> (archivio storico)</li>
      </ul>`;
  }

  // ---------- init ----------
  function init() {
    readHash();
    const opts = D.qualifiche.map((q) => `<option value="${q.id}">${esc(q.nome)}</option>`).join('');
    $('#q').innerHTML = opts; $('#u-q').innerHTML = opts;
    $('#tfr-q').innerHTML = opts; $('#tfr-q').value = S.q;
    setTfrLimits(true);
    $('#tfr-params').addEventListener('submit', renderTfr);
    $('#tfr-params').addEventListener('input', (e) => {
      if (e.target.id === 'tfr-q') setTfrLimits(true);
      else updateTfrPrev();
      e.target.removeAttribute('aria-invalid');
      resetTfrResult('Seleziona Calcola per aggiornare gli importi.');
    });
    $('#csv-tfr').addEventListener('click', () => tfrCsv && download(tfrCsv.name, tfrCsv.rows));
    $('#q').value = S.q; $('#u-q').value = S.q;
    $('#d').value = S.d;
    const setOre = (reset = true) => {
      const q = qById(S.q);
      const ore = $('#ore');
      const oreMax = fullTimeHours(q, S.d);
      if (reset || ore.value === ore.max) ore.value = oreMax;
      ore.max = oreMax;
      $('#ore-note').textContent = q.id === '7a' && S.d >= INFANZIA_25_ORE_DAL
        ? 'Tempo pieno di 24 ore, incluse 2 ore di programmazione. Inserisci il totale previsto dal contratto.'
        : `Orario pieno di ${oreMax} ore.`;
    };
    setOre();

    let years = '';
    for (let y = 2027; y >= 1990; y--) years += `<option value="${y}"${y === 2016 ? ' selected' : ''}>${y}</option>`;
    $('#u-from').innerHTML = years;

    $('#q').addEventListener('change', () => { S.q = $('#q').value; S.hit = null; setOre(); $('#rev-out').innerHTML = ''; renderCalcolo(); });
    $('#d').addEventListener('change', () => { if ($('#d').value) { S.d = $('#d').value; S.hit = null; setOre(false); $('#rev-out').innerHTML = ''; renderCalcolo(); } });
    $('#ore').addEventListener('input', () => { S.hit = null; $('#rev-out').innerHTML = ''; renderCalcolo(); });
    ['#gglav', '#ggmese'].forEach((s) => $(s).addEventListener('input', renderCalcolo));
    document.querySelectorAll('input[name="mode"]').forEach((r) => r.addEventListener('change', renderCalcolo));
    $('#rev-go').addEventListener('click', reverse);
    $('#rev-importo').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); reverse(); } });
    $('#csv-calcolo').addEventListener('click', () => S.csv && download(S.csv.name, S.csv.rows));
    $('#csv-tabella').addEventListener('click', () => S.ucsv && download(S.ucsv.name, S.ucsv.rows));
    ['#u-q', '#u-voce', '#u-delta', '#u-prev', '#u-from'].forEach((s) => $(s).addEventListener('change', renderUnified));
    document.querySelectorAll('input[name="u-mode"]').forEach((r) => r.addEventListener('change', renderUnified));

    $('#timeline').addEventListener('click', (e) => {
      const b = e.target.closest('.tl-seg');
      if (!b) return;
      const p = D.periodi[seriesId(S.q)][+b.dataset.i];
      S.d = p.dal; S.hit = null; $('#d').value = S.d; setOre(false); $('#rev-out').innerHTML = '';
      if (S.view !== 'calcolo') setView('calcolo');
      renderCalcolo();
    });

    VIEWS.forEach((k, i) => {
      const t = $('#tab-' + k);
      t.addEventListener('click', () => { if (k === 'tabella') $('#u-q').value = S.q; setView(k); });
      t.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        const n = VIEWS[(i + (e.key === 'ArrowRight' ? 1 : VIEWS.length - 1)) % VIEWS.length];
        $('#tab-' + n).focus(); setView(n);
      });
    });

    window.addEventListener('hashchange', () => {
      readHash();
      $('#q').value = S.q; $('#u-q').value = S.q; $('#d').value = S.d; S.hit = null; setOre();
      renderCalcolo(); setView(S.view);
    });

    renderFonti();
    renderCalcolo();
    setView(S.view);
  }
  init();
})();
