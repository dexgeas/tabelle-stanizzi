(() => {
  'use strict';
  const D = window.STIPENDI;
  const $ = (s) => document.querySelector(s);
  const TFR_SOGLIA = '2000-04-30'; // regime TFR nel pubblico impiego (DPCM 20/12/1999), come nel file Excel Stanizzi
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
  const nf = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const eur = (v) => (!v ? '<span class="nil">—</span>' : nf.format(v));
  const num = (v) => (!v ? '' : nf.format(v));
  const csvNum = (v) => (v ? v.toFixed(2).replace('.', ',') : '');
  const fdate = (s) => { if (!s) return ''; const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const qById = (id) => D.qualifiche.find((q) => q.id === id);
  const eraOf = (p) => (p.src === 'ccnl2527' ? 3 : p.fasce.length > 7 ? 0 : p.fasce.length === 7 ? 1 : 2);
  const inPeriod = (p, d) => p.dal <= d && (!p.al || p.al >= d);
  const findPeriod = (q, d) => (D.periodi[q] || []).find((p) => inPeriod(p, d));
  const findPrev = (q, d) => (D.previgenti[q] || []).find((p) => inPeriod(p, d));
  const periodText = (p) => (p.al ? `dal ${fdate(p.dal)} al ${fdate(p.al)}` : `dal ${fdate(p.dal)} in poi`);
  const today = () => new Date().toISOString().slice(0, 10);

  const FIXED = new Map();
  const SRC = { 'CCNL 25-27': 'ccnl2527', storico: 'storico' };
  D.correzioni.forEach((c) => FIXED.set(`${SRC[c.dataset]}|${c.q}|${c.dal}|${c.f}|${c.voce}`, c));
  const fixedFor = (q, p, f, voci) => voci.map((v) => FIXED.get(`${p.src}|${q}|${p.dal}|${f}|${v}`)).filter(Boolean);
  const anomalyFor = (q, dal, f) => D.anomalie.find((a) => a.q === q && a.f === f && (a.dal ? a.dal === dal : dal <= a.dal_max));
  const fixTitle = (list) => list.map((c) => `Valore corretto (${LABEL[c.voce]}): era ${nf.format(c.prima)} €, ora ${nf.format(c.dopo)} €`).join('\n');

  // Calcolo economico per fascia. Replica le formule del foglio Excel Stanizzi,
  // tranne la sottrazione della 13ª calcolata dalla base TFS/TFR (vedi "Fonti e correzioni").
  function calc(fascia, { ratio = 1, ggLav = null, ggMese = 30, tfrVigente = true } = {}) {
    const v = fascia.v;
    let totalFissa = 0, totalMag18 = 0;
    Object.entries(v).forEach(([k, imp]) => {
      if (k === 'h' || k === 'i' || k === 'l') return;
      if (D.voci[k].fissa) totalFissa += imp;
      if (D.voci[k].mag18) totalMag18 += imp;
    });
    let h = v.h || 0, hComputed = false;
    if (!v.h && totalFissa > 0) { h = totalFissa / 12; hComputed = true; }
    const hImp = h * ratio;
    const rpd = v.l || 0;
    const tfrBase = totalFissa + rpd;
    const ggRatio = ggLav ? ggLav / ggMese : 1;
    const tfrTeorica = tfrVigente ? (tfrBase / 12) * ratio : 0;
    return {
      totalFissa, totalMag18, h, hImp, hComputed, ciaRpd: v.i || v.l || 0,
      tfrTeorica, tfrValutabile: tfrTeorica * ggRatio,
      tfs: (totalFissa / 12) * 0.8 * ratio,
      tfr: tfrVigente ? (tfrBase / 12) * 0.8 * ratio : 0,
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
    if (['calcolo', 'tabella', 'fonti'].includes(h.get('v'))) S.view = h.get('v');
  }
  function writeHash() {
    history.replaceState(null, '', `#v=${S.view}&q=${S.q}&d=${S.d}`);
  }

  // ---------- views ----------
  function setView(v) {
    S.view = v;
    ['calcolo', 'tabella', 'fonti'].forEach((k) => {
      $('#tab-' + k).setAttribute('aria-selected', String(k === v));
      $('#view-' + k).hidden = k !== v;
    });
    $('.timeline-wrap').hidden = v === 'fonti';
    if (v === 'tabella') renderUnified();
    writeHash();
  }

  // ---------- timeline ----------
  function renderTimeline() {
    const periods = D.periodi[S.q];
    const pos = (t) => ((t - T0) / (T1 - T0)) * 100;
    let html = '';
    periods.forEach((p, i) => {
      const a = Date.parse(p.dal);
      const b = p.al ? Date.parse(p.al) + 864e5 : T1;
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
    const oreIn = parseInt($('#ore').value, 10);
    const ore = oreIn > 0 && oreIn <= q.ore_max ? oreIn : q.ore_max;
    const gm = parseInt($('#ggmese').value, 10);
    const ggMese = gm >= 28 && gm <= 31 ? gm : 30;
    const gl = parseInt($('#gglav').value, 10);
    const ggLav = gl > 0 && gl <= ggMese ? gl : null;
    const mode = document.querySelector('input[name="mode"]:checked').value;
    return { q, ore, ratio: ore / q.ore_max, ggLav, ggMese, mode, divisor: mode === 'mensile' ? 12 : 1, tfrVigente: S.d > TFR_SOGLIA };
  }

  function renderCalcolo() {
    renderTimeline();
    writeHash();
    const P = params();
    const p = findPeriod(S.q, S.d);
    const notes = [];
    $('#confronto').innerHTML = '';
    if (!p) {
      const first = D.periodi[S.q][0].dal;
      $('#res-title').textContent = P.q.nome;
      $('#res-facts').innerHTML = '';
      $('#res-notes').innerHTML = `<div class="msg msg--err">Nessun importo per ${esc(P.q.nome)} al ${fdate(S.d)}. I dati di questa qualifica partono dal ${fdate(first)}: scegli una data successiva.</div>`;
      $('#res-table').innerHTML = '';
      S.calcs = []; S.csv = null;
      return;
    }
    const era = eraOf(p);
    $('#res-title').textContent = P.q.nome;
    $('#res-facts').innerHTML = [
      ['Data', fdate(S.d)],
      ['Periodo', p.al ? `${fdate(p.dal)} – ${fdate(p.al)}` : `dal ${fdate(p.dal)}`],
      ['Ore', `${P.ore} su ${P.q.ore_max}`],
      ['Fonte', era === 3 ? '<span class="badge badge--new">CCNL 2025-27</span>' : '<span class="badge badge--old">Archivio storico</span>'],
    ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');

    if (P.ratio < 1) notes.push(['ok', `Importi riproporzionati a ${P.ore}/${P.q.ore_max} ore (coefficiente ${P.ratio.toFixed(4).replace('.', ',')}).`]);
    if (!P.tfrVigente) notes.push(['warn', 'Alla data scelta il regime TFR non era ancora in vigore per il pubblico impiego: le colonne TFR restano vuote, vale solo l\'imponibile TFS.']);
    const prev = findPrev(S.q, S.d);
    if (prev) notes.push(['warn', `Gli importi sono quelli rideterminati dal CCNL 2025-27 con decorrenza 1° gennaio 2025. Più in basso trovi il confronto con quanto pagato prima del rinnovo (${periodText(prev)}).`]);
    $('#res-notes').innerHTML = notes.map(([k, t]) => `<div class="msg msg--${k}">${t}</div>`).join('');

    // columns
    const present = new Set();
    p.fasce.forEach((f) => Object.keys(f.v).forEach((k) => present.add(k)));
    const main = MAIN_ORDER.filter((k) => present.has(k));
    const hasL = present.has('l');
    const opts = { ratio: P.ratio, ggLav: P.ggLav, ggMese: P.ggMese, tfrVigente: P.tfrVigente };
    const per = P.mode === 'mensile' ? 'mensile' : 'annuo';

    let h = '<thead><tr>';
    h += '<th rowspan="2">Fascia</th>';
    h += `<th class="group" colspan="${main.length}">Voci fisse e continuative, € ${per === 'mensile' ? 'mensili' : 'annui'}</th>`;
    h += '<th rowspan="2">13ª<br><small>annua</small></th>';
    h += `<th rowspan="2">${hasL ? 'RPD' : 'CIA'}<br><small>${per}</small></th>`;
    h += `<th class="group g-tot" colspan="2">Totali, € ${per === 'mensile' ? 'mensili' : 'annui'}</th>`;
    h += '<th rowspan="2">Voce unica PassWeb<br><small>annua</small></th>';
    h += '<th class="group g-tfr" colspan="2">Retribuzione TFR, € mensili</th>';
    h += '<th class="group g-tfs" colspan="2">Imponibile, € mensili</th>';
    h += '</tr><tr>';
    main.forEach((k) => {
      const m = D.voci[k];
      h += `<th title="${esc(m.n)}">${LABEL[k] || k}<div class="flags">` +
        `<b class="${m.fissa ? 'on' : ''}" title="${m.fissa ? 'Valutabile' : 'Non valutabile'} ai fini della 13ª">13ª</b>` +
        `<b class="${m.mag18 ? 'on' : ''}" title="${m.mag18 ? 'Maggiorabile' : 'Non maggiorabile'} del 18%">+18%</b></div></th>`;
    });
    h += '<th>Fisse e cont.</th><th>Maggiorabili</th>';
    h += `<th>Teorica</th><th>Valutabile<br><small>${P.ggLav ? `${P.ggLav}/${P.ggMese} gg` : 'mese intero'}</small></th>`;
    h += '<th>TFS</th><th>TFR</th></tr></thead><tbody>';

    const csv = [['Fascia', ...main.map((k) => D.voci[k].n), '13ª', hasL ? 'RPD' : 'CIA', 'Fisse e continuative', 'Maggiorabili 18%', 'PassWeb', 'TFR teorica', 'TFR valutabile', 'Imponibile TFS', 'Imponibile TFR']];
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
      h += `<td>${eur(c.hImp)}${c.hComputed ? '<span class="calc" title="13ª calcolata come voci fisse annue diviso 12">calc.</span>' : ''}</td>`;
      const cr = (c.ciaRpd / P.divisor) * P.ratio;
      const fxi = fixedFor(S.q, p, f.f, ['i']);
      h += `<td${fxi.length ? ` class="fixed" title="${esc(fixTitle(fxi))}"` : ''}><span class="v">${eur(cr)}</span></td>`;
      const tf = (c.totalFissa / P.divisor) * P.ratio, tm = (c.totalMag18 / P.divisor) * P.ratio;
      h += `<td class="tot">${eur(tf)}</td><td class="tot">${eur(tm)}</td>`;
      h += `<td class="key">${eur(c.passWeb)}</td>`;
      h += `<td>${eur(c.tfrTeorica)}</td><td>${eur(c.tfrValutabile)}</td>`;
      h += `<td class="key">${eur(c.tfs)}</td><td class="key">${eur(c.tfr)}</td></tr>`;
      row.push(csvNum(c.hImp), csvNum(cr), csvNum(tf), csvNum(tm), csvNum(c.passWeb), csvNum(c.tfrTeorica), csvNum(c.tfrValutabile), csvNum(c.tfs), csvNum(c.tfr));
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
    if (!S.calcs.length) { out.innerHTML = '<div class="msg msg--err">Per questa data non ci sono importi: scegli prima una data coperta dai dati.</div>'; return; }
    if (!raw || isNaN(v)) { out.innerHTML = '<div class="msg msg--err">Scrivi un importo mensile, ad esempio 1163,78.</div>'; return; }
    if (tipo === 'tfr' && S.d <= TFR_SOGLIA) { out.innerHTML = '<div class="msg msg--err">Alla data scelta il TFR non era in vigore. Cerca sull\'imponibile TFS.</div>'; return; }
    let best = null, diff = Infinity;
    S.calcs.forEach((c) => { const d = Math.abs(c[tipo] - v); if (d < diff) { diff = d; best = c; } });
    S.hit = best.f;
    renderCalcolo();
    const lbl = tipo === 'tfs' ? 'imponibile TFS' : 'imponibile TFR';
    out.innerHTML = diff <= 0.01
      ? `<div class="msg msg--ok">L'importo corrisponde alla fascia <strong>${esc(best.d)}</strong> (${lbl} ${nf.format(best[tipo])} €). La riga è evidenziata nella tabella.</div>`
      : `<div class="msg msg--warn">Nessuna corrispondenza esatta. La fascia più vicina è <strong>${esc(best.d)}</strong>: ${lbl} ${nf.format(best[tipo])} €, differenza ${nf.format(diff)} €.</div>`;
  }

  // ---------- tabella unica ----------
  const MONTHLY_ONLY = ['tfs', 'tfr'];
  const ANNUAL_ONLY = ['passweb'];
  function measure(voce, f, p) {
    const c = calc(f, { tfrVigente: p.dal > TFR_SOGLIA || (p.al && p.al > TFR_SOGLIA) });
    switch (voce) {
      case 'stip': return (f.v.a || 0) + (f.v.e || 0);
      case 'a': return f.v.a || 0;
      case 'fisse': return c.totalFissa;
      case 'ciarpd': return c.ciaRpd;
      case 'passweb': return c.passWeb;
      case 'tfs': return c.tfs;
      case 'tfr': return c.tfr;
    }
    return 0;
  }
  const VOCE_FIX = { ciarpd: ['i'], stip: ['a', 'e'], a: ['a'], fisse: ['a'], passweb: ['a'], tfs: ['a'], tfr: ['a'] };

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

    const vig = D.periodi[q].filter((p) => !p.al || p.al >= from).slice().reverse();
    let rows = [];
    vig.forEach((p) => {
      rows.push({ p, kind: p.src === 'ccnl2527' ? 'new' : 'old' });
      if (withPrev && p.src === 'ccnl2527' && p.dal.startsWith('2025')) {
        (D.previgenti[q] || []).slice().reverse().forEach((pp) => rows.push({ p: pp, kind: 'prev' }));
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
      <p>Gli importi sono stati confrontati con le tabelle A2, A3 e A5 del CCNL 2025-27 e con le tabelle del CCNL 2022-24. I valori qui sotto erano errati nel file originale e sono stati corretti; nelle tabelle compaiono sottolineati in rosso.</p>
      <div class="table-scroll"><table class="grid grid--plain"><thead><tr><th>Qualifica</th><th>Fasce</th><th>Dal</th><th>Voce</th><th>Prima</th><th>Corretto</th></tr></thead><tbody>${rows}</tbody></table></div>
      <h3>Correzione nel calcolo di TFS e TFR</h3>
      <p>Nel codice originale, quando la 13ª non era presente nei dati (cioè per tutte le date dal 2024 in poi), la 13ª calcolata veniva sottratta una seconda volta dalla base TFS/TFR. Per questo l'imponibile TFS di un collaboratore scolastico risultava più basso nel 2024 che nel 2023, nonostante l'aumento. Ora la base è sempre la somma delle voci fisse e continuative, come per gli anni in cui la 13ª è registrata nei dati.</p>

      <h2>Da verificare nella fonte storica</h2>
      <ul>${D.anomalie.map((a) => `<li><strong>${esc(byQ(a.q))}</strong>: ${esc(a.nota)}</li>`).join('')}</ul>
      <p>Questi valori sono stati lasciati come nel file originale; nelle tabelle la cella della fascia è evidenziata in rosa.</p>

      <h2>Come sono calcolati i valori</h2>
      <ul>
        <li><strong>Voci fisse e continuative</strong>: somma delle voci valutabili ai fini della 13ª (tabellare, IIS, posizioni economiche, IVC e voci storiche). CIA e RPD sono escluse.</li>
        <li><strong>13ª</strong>: quella registrata nei dati; se assente, voci fisse annue diviso 12.</li>
        <li><strong>Voce unica PassWeb</strong>: voci fisse + 18% delle voci maggiorabili + 13ª, su base annua.</li>
        <li><strong>Imponibile TFS mensile</strong>: 80% delle voci fisse mensili.</li>
        <li><strong>Imponibile TFR mensile</strong>: 80% di voci fisse più RPD, su base mensile; solo per date successive al 30 aprile 2000.</li>
        <li><strong>Retribuzione TFR valutabile</strong>: retribuzione teorica per giorni lavorati diviso giorni del mese.</li>
        <li><strong>Part-time</strong>: tutti gli importi sono moltiplicati per ore svolte diviso ore d'obbligo.</li>
      </ul>

      <h2>Fonti</h2>
      <ul>
        <li><a href="https://lentepubblica.it/wp-content/uploads/2026/07/2026_07_01_CCNL_C_IR_2025-2027-completo.pdf" rel="noopener">CCNL Istruzione e Ricerca 2025-2027, testo definitivo del 1° luglio 2026</a> (tabelle A2, A3, A5)</li>
        <li><a href="https://lentepubblica.it/scuola/rinnovo-ccnl-istruzione-e-ricerca-2025-2027-firma-definitiva-su-parte-economica/" rel="noopener">Lentepubblica: firma definitiva della parte economica 2025-27</a></li>
        <li><a href="https://www.tecnicadellascuola.it/quanto-guadagna-un-collaboratore-scolastico-gli-importi-del-nuovo-ccnl-2022-2024" rel="noopener">Tecnica della Scuola: importi del collaboratore scolastico nel CCNL 2022-24</a></li>
        <li><a href="https://www.orizzontescuola.it/stipendi-personale-ata-nel-cedolino-di-luglio-gli-aumenti-con-gli-arretrati-da-maggio-posizioni-economiche-rivalutate-fino-a-2-000-euro/" rel="noopener">Orizzonte Scuola: posizioni economiche ATA rivalutate fino a 2.000 €</a></li>
        <li>Archivio storico: elaborazione Stanizzi su CCNL Comparto Scuola e dati INPS</li>
      </ul>`;
  }

  // ---------- init ----------
  function init() {
    readHash();
    const opts = D.qualifiche.map((q) => `<option value="${q.id}">${esc(q.nome)}</option>`).join('');
    $('#q').innerHTML = opts; $('#u-q').innerHTML = opts;
    $('#q').value = S.q; $('#u-q').value = S.q;
    $('#d').value = S.d;
    const setOre = () => { const q = qById(S.q); $('#ore').value = q.ore_max; $('#ore').max = q.ore_max; $('#ore-note').textContent = `Orario pieno: ${q.ore_max} ore`; };
    setOre();

    let years = '';
    for (let y = 2027; y >= 1990; y--) years += `<option value="${y}"${y === 2016 ? ' selected' : ''}>${y}</option>`;
    $('#u-from').innerHTML = years;

    $('#q').addEventListener('change', () => { S.q = $('#q').value; S.hit = null; setOre(); $('#rev-out').innerHTML = ''; renderCalcolo(); });
    $('#d').addEventListener('change', () => { if ($('#d').value) { S.d = $('#d').value; S.hit = null; $('#rev-out').innerHTML = ''; renderCalcolo(); } });
    ['#ore', '#gglav', '#ggmese'].forEach((s) => $(s).addEventListener('input', renderCalcolo));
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
      const p = D.periodi[S.q][+b.dataset.i];
      S.d = p.dal; S.hit = null; $('#d').value = S.d; $('#rev-out').innerHTML = '';
      if (S.view !== 'calcolo') setView('calcolo');
      renderCalcolo();
    });

    const tabs = ['calcolo', 'tabella', 'fonti'];
    tabs.forEach((k, i) => {
      const t = $('#tab-' + k);
      t.addEventListener('click', () => { if (k === 'tabella') $('#u-q').value = S.q; setView(k); });
      t.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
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
