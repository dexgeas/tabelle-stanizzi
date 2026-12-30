(() => {
  'use strict';
  const D = window.STIPENDI;
  const $ = (s) => document.querySelector(s);
  const VIEWS = ['calcolo', 'tfr', 'passweb', 'rili', 'tabella', 'fonti'];
  const DAY_MS = 864e5;
  const TFR_DAL = '2000-05-30'; // prima decorrenza del regime TFR, per i rapporti a tempo determinato
  const TFR_ACCESSORI_DAL = '2006-01-01'; // CCNL Scuola 29/11/2007, artt. 82-83
  const INFANZIA_25_ORE_DAL = '1990-09-01'; // DPR 399/1988, art. 14, comma 4
  const MAIN_ORDER = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'm', 'n'];
  const LABEL = {
    a: 'Tabellare', b: 'Ind. funzione', c: 'Vacanza contr.', d: 'Art. 7 L. 438/92', e: 'IIS',
    f: 'Pos. econ. ATA', g: 'IVC', m: 'IVC 2025', n: 'Anticipo CCNL', l: 'RPD', h: '13ª', i: 'CIA', p: 'Ind. direzione',
  };
  const ERAS = [
    { label: 'Classi biennali (1990-1995)' },
    { label: 'Sette fasce (1996-2015)' },
    { label: 'Sei fasce (2016-2024)' },
    { label: 'CCNL 2025-2027' },
  ];
  // Estremi della linea del tempo ricavati dai dati: al prossimo CCNL non serve toccarli.
  const ALL_DAL = Object.values(D.periodi).flat().map((p) => p.dal).sort();
  const FIRST_YEAR = +ALL_DAL[0].slice(0, 4);
  const LAST_YEAR = +ALL_DAL[ALL_DAL.length - 1].slice(0, 4);
  const T0 = Date.parse(ALL_DAL[0]);
  const T1 = Date.parse(`${LAST_YEAR + 1}-01-01`);

  // ---------- helpers ----------
  const centesimi = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
  const nf = new Intl.NumberFormat('it-IT', { ...centesimi, useGrouping: 'always' }); // 1.047,60 e non 1047,60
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
  const today = () => {
    const n = new Date(); // data locale, non UTC
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
  };

  // Importi scritti all'italiana o all'inglese: 1.163,78 · 1163,78 · 1163.78 · 1.163 · € 1.163,78.
  // Restituisce NaN se l'importo non è valido o è ambiguo (es. 1,163).
  function parseImporto(input) {
    let s = String(input).replace(/[\s\u00a0\u202f]+/g, ' ').replace(/^\s*(€|eur(o)?)\s*/i, '').replace(/\s*(€|eur(o)?)\s*$/i, '').trim();
    if (/\s/.test(s)) { // spazi ammessi solo come separatore delle migliaia: 1 163,78
      if (!/^\d{1,3}( \d{3})+([.,]\d{1,2})?$/.test(s)) return NaN;
      s = s.replace(/ /g, '');
    }
    if (!/^\d[\d.,]*$/.test(s) || /[.,]$/.test(s)) return NaN;
    const seps = s.match(/[.,]/g) || [];
    const kinds = new Set(seps);
    let int = s, dec = '';
    if (kinds.size === 2) {
      const last = seps[seps.length - 1];
      const th = last === ',' ? '.' : ',';
      if (s.split(last).length !== 2) return NaN;
      [int, dec] = s.split(last);
      if (!new RegExp(`^\\d{1,3}(\\${th}\\d{3})+$`).test(int) || !/^\d{1,2}$/.test(dec)) return NaN;
      int = int.split(th).join('');
    } else if (kinds.size === 1) {
      const sep = seps[0];
      const parts = s.split(sep);
      if (parts.length > 2) { // solo migliaia: 1.163.450
        if (!new RegExp(`^\\d{1,3}(\\${sep}\\d{3})+$`).test(s)) return NaN;
        int = parts.join('');
      } else if (/^\d{1,2}$/.test(parts[1])) {
        [int, dec] = parts;
      } else if (parts[1].length === 3 && sep === '.' && /^[1-9]\d{0,2}$/.test(parts[0])) {
        int = parts.join(''); // 1.163 = 1163 euro
      } else return NaN;
    }
    if (int.length > 1 && int[0] === '0') return NaN;
    return Number(dec ? `${int}.${dec}` : int);
  }
  // Solo per la visualizzazione: f.d resta la chiave dei dati ("Da 0 A 8", "Da 35+").
  const fasciaLabel = (d) => {
    const m = /^Da (\d+)(?: A (\d+)|(\+))$/.exec(String(d).trim());
    if (!m) return String(d);
    if (m[3]) return `${m[1]} anni e oltre`;
    return m[1] === m[2] ? `${m[1]} anni` : `${m[1]}–${m[2]} anni`;
  };
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* archiviazione non disponibile */ } },
  };
  const VISTA_KEY = 'stanizzi-vista';
  const TEMA_KEY = 'stanizzi-tema';

  const FIXED = new Map();
  const SRC = { 'CCNL 25-27': 'ccnl2527', storico: 'storico' };
  D.correzioni.forEach((c) => FIXED.set(`${SRC[c.dataset]}|${c.q}|${c.dal}|${c.f}|${c.voce}`, c));
  const fixedFor = (q, p, f, voci) => voci.map((v) => FIXED.get(`${p.src}|${seriesId(q)}|${p.dal}|${f}|${v}`)).filter(Boolean);
  const anomalyFor = (q, dal, f) => D.anomalie.find((a) => a.q === seriesId(q) && a.f === f && (a.dal ? a.dal === dal : dal <= a.dal_max));
  // Note delle celle: testo in data-nota, letto dai lettori di schermo tramite aria-describedby
  // e mostrato a tutti nel popover (tap, click o Invio sulla cella).
  const NOTE_IDS = new Map();
  function nota(text) {
    if (!NOTE_IDS.has(text)) {
      let box = document.getElementById('note-testi');
      if (!box) { box = document.createElement('div'); box.id = 'note-testi'; box.hidden = true; document.body.appendChild(box); }
      const span = document.createElement('span');
      span.id = 'nota-' + (NOTE_IDS.size + 1);
      span.textContent = text;
      box.appendChild(span);
      NOTE_IDS.set(text, span.id);
    }
    return ` tabindex="0" data-nota="${esc(text)}" aria-describedby="${NOTE_IDS.get(text)}"`;
  }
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
    const ciaRpd = v.i ?? v.l ?? v.p ?? 0; // CIA (ATA), RPD (docenti) o indennità di direzione parte fissa (DSGA)
    const mensileFisse = totalFissa / 12 * ratio;
    const tfrBase = date >= TFR_DAL ? mensileFisse : 0;
    const tfrUlteriore = date >= TFR_ACCESSORI_DAL ? ciaRpd / 12 * ratio : 0;
    // Teorica tabellare TFR su base mensile: 1/12 delle voci fisse annue (senza 13ª, senza abbattimento all'80%)
    // più RPD o CIA dal 2006, se spettanti; rapportata all'orario, non ridotta per giorni o assenze.
    const tfrTeorica = tfrBase + (tfrAccessori ? tfrUlteriore : 0);
    const ggRatio = ggLav ? ggLav / ggMese : 1;
    return {
      totalFissa, totalMag18, hImp, ciaRpd, tfrTeorica, tfrUlteriore,
      tfrValutabile: tfrTeorica * ggRatio,
      tfs: mensileFisse * 0.8,
      tfr: tfrBase * 0.8,
      tfrComplessivo: tfrBase * 0.8 + tfrUlteriore, // 80% delle voci fisse + CIA o RPD al 100%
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

  // Chiavi brevi del link: o ore, gl giorni retribuiti, gm giorni del mese, m modalità (a = annuale),
  // uq/uv/um/ud/up/uf impostazioni della Tabella unica. I valori predefiniti non vengono scritti.
  const U_FROM_DEFAULT = 2016;
  const intIn = (s, min, max) => (/^\d{1,4}$/.test(s || '') && +s >= min && +s <= max ? +s : null);
  function readHash() {
    const h = new URLSearchParams(location.hash.slice(1));
    if (h.get('q') && qById(h.get('q'))) S.q = h.get('q');
    if (/^\d{4}-\d{2}-\d{2}$/.test(h.get('d') || '') && !isNaN(Date.parse(h.get('d')))) S.d = h.get('d');
    if (VIEWS.includes(h.get('v'))) S.view = h.get('v');
    S.h = h;
  }
  // Applica ai campi le impostazioni lette dal link (dopo che le ore sono state portate al tempo pieno).
  function applyHash() {
    const h = S.h || new URLSearchParams();
    const ore = $('#ore');
    const o = intIn(h.get('o'), 1, +ore.max);
    if (o) ore.value = o;
    const gm = intIn(h.get('gm'), 28, 31);
    $('#ggmese').value = gm || 30;
    const gl = intIn(h.get('gl'), 1, 31);
    $('#gglav').value = gl || '';
    document.querySelector(`input[name="mode"][value="${h.get('m') === 'a' ? 'annuale' : 'mensile'}"]`).checked = true;
    const uq = h.get('uq');
    $('#u-q').value = uq && qById(uq) ? uq : S.q;
    const uv = h.get('uv');
    const voce = $('#u-voce');
    voce.value = [...voce.options].some((op) => op.value === uv) ? uv : voce.options[0].value;
    document.querySelector(`input[name="u-mode"][value="${h.get('um') === 'm' ? 'mensile' : 'annuale'}"]`).checked = true;
    $('#u-delta').checked = h.get('ud') === '1';
    $('#u-prev').checked = h.get('up') !== '0';
    const uf = intIn(h.get('uf'), FIRST_YEAR, LAST_YEAR);
    $('#u-from').value = uf || U_FROM_DEFAULT;
  }
  function writeHash() {
    const h = new URLSearchParams({ v: S.view, q: S.q, d: S.d });
    const ore = $('#ore');
    if (ore.validity.valid && ore.value && ore.value !== ore.max) h.set('o', ore.value);
    if ($('#gglav').value) h.set('gl', $('#gglav').value);
    if ($('#ggmese').value && $('#ggmese').value !== '30') h.set('gm', $('#ggmese').value);
    if (document.querySelector('input[name="mode"]:checked').value === 'annuale') h.set('m', 'a');
    if ($('#u-q').value && $('#u-q').value !== S.q) h.set('uq', $('#u-q').value);
    if ($('#u-voce').selectedIndex > 0) h.set('uv', $('#u-voce').value);
    if (document.querySelector('input[name="u-mode"]:checked').value === 'mensile') h.set('um', 'm');
    if ($('#u-delta').checked) h.set('ud', '1');
    if (!$('#u-prev').checked) h.set('up', '0');
    if ($('#u-from').value && +$('#u-from').value !== U_FROM_DEFAULT) h.set('uf', $('#u-from').value);
    history.replaceState(null, '', '#' + h.toString());
  }

  // ---------- views ----------
  function setView(v) {
    S.view = v;
    VIEWS.forEach((k) => {
      $('#tab-' + k).setAttribute('aria-selected', String(k === v));
      $('#tab-' + k).tabIndex = k === v ? 0 : -1; // roving tabindex: solo la scheda attiva entra nel Tab
      $('#view-' + k).hidden = k !== v;
    });
    $('.timeline-wrap').hidden = ['fonti', 'tfr', 'passweb', 'rili'].includes(v);
    if (v === 'tabella') renderUnified();
    if (v === 'tfr' && !$('#tfr-dal').value && !$('#tfr-al').value && $('#tfr-q').value !== S.q) {
      $('#tfr-q').value = S.q;
      setTfrLimits(true);
    }
    if (v === 'passweb' && !$('#pw-dal').value && !$('#pw-al').value && $('#pw-q').value !== S.q) {
      $('#pw-q').value = S.q;
      setPwLimits(true);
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
    for (let y = FIRST_YEAR; y <= LAST_YEAR - 2; y += 5) axis += `<span style="left:${pos(Date.parse(y + '-01-01'))}%">${y}</span>`;
    axis += `<span style="left:${pos(Date.parse(LAST_YEAR + '-01-01'))}%">${LAST_YEAR}</span>`;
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
      const serie = D.periodi[seriesId(S.q)];
      const first = serie[0].dal, last = serie[serie.length - 1];
      const message = oreValide
        ? (S.d < first
          ? `Nessun importo per ${esc(P.q.nome)} al ${fdate(S.d)}. I dati di questa qualifica partono dal ${fdate(first)}: scegli una data successiva.`
          : `Nessun importo per ${esc(P.q.nome)} al ${fdate(S.d)}. I dati di questa qualifica arrivano al ${fdate(last.al || last.dal)}: scegli una data precedente.`)
        : `Inserisci un numero intero da 1 a ${P.oreMax} per le ore settimanali.`;
      $('#res-facts').innerHTML = '';
      $('#res-notes').innerHTML = `<div class="msg msg--err">${message}</div>`;
      $('#res-table').innerHTML = '';
      $('#res-cards').innerHTML = '';
      $('#print-head').innerHTML = '';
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
    renderPrintHead(P, p, era);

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

    const perPl = per === 'mensile' ? 'mensili' : 'annui';
    const ciaLbl = hasL ? 'RPD' : present.has('p') ? 'Ind. direzione' : 'CIA';
    // c-x: solo vista completa; c-e: solo vista essenziale (vedi style.css)
    let h = '<thead><tr>';
    h += '<th rowspan="2">Fascia</th>';
    h += `<th rowspan="2" class="c-e">Fisse e continuative<br><small>totale ${per}</small></th>`;
    h += `<th class="group c-x" colspan="${main.length}">Voci fisse e continuative, € ${perPl}</th>`;
    h += '<th rowspan="2">13ª teorica<br><small>annua</small></th>';
    h += `<th rowspan="2">${ciaLbl}<br><small>${per}</small></th>`;
    h += `<th class="group g-tot c-x" colspan="2">Totali, € ${perPl}</th>`;
    h += '<th rowspan="2">Voce unica PassWeb<br><small>annua</small></th>';
    h += '<th class="group g-tfr c-x" colspan="2">Retribuzione TFR, € mensili</th>';
    h += '<th class="group g-tfs" colspan="4">Imponibile, € mensili</th>';
    h += '</tr><tr>';
    main.forEach((k) => {
      const m = D.voci[k];
      h += `<th class="c-x" title="${esc(m.n)}">${LABEL[k] || k}<div class="flags">` +
        `<b class="${countsFor13th(m) ? 'on' : ''}" title="${countsFor13th(m) ? 'Valutabile' : 'Non valutabile'} ai fini della 13ª">13ª</b>` +
        `<b class="${m.mag18 ? 'on' : ''}" title="${m.mag18 ? 'Maggiorabile' : 'Non maggiorabile'} del 18%">+18%</b></div></th>`;
    });
    h += '<th class="c-x">Fisse e cont.</th><th class="c-x">Maggiorabili</th>';
    h += `<th class="c-x">Teorica</th><th class="c-x">Valutabile<br><small>${P.ggLav ? `${P.ggLav}/${P.ggMese} gg` : 'mese intero'}</small></th>`;
    h += '<th>TFS</th><th class="th-key">TFR complessivo<br><small>80% + CIA/RPD</small></th><th>TFR (80%)<br><small>per la denuncia</small></th><th>Ulteriore TFR (100%)<br><small>per la denuncia</small></th></tr></thead><tbody>';

    const csv = [['Fascia', ...main.map((k) => D.voci[k].n), '13ª teorica', ciaLbl, 'Fisse e continuative', 'Maggiorabili 18%', 'PassWeb', 'TFR teorica', 'TFR valutabile', 'Imponibile TFS', 'Imponibile TFR complessivo', 'Imponibile TFR (80%)', 'Ulteriore imponibile TFR (100%)']];
    let cards = '';
    S.calcs = [];
    p.fasce.forEach((f) => {
      const c = calc(f, opts);
      const fl = fasciaLabel(f.d);
      S.calcs.push({ f: f.f, d: f.d, tfs: c.tfs, tfr: c.tfr });
      const anom = anomalyFor(S.q, p.dal, f.f);
      const hit = S.hit === f.f;
      h += `<tr${hit ? ' class="hit"' : ''}>`;
      h += `<td${anom ? ` class="anom"${nota(anom.nota)}` : ''}>${esc(fl)}</td>`;
      const tf = (c.totalFissa / P.divisor) * P.ratio, tm = (c.totalMag18 / P.divisor) * P.ratio;
      h += `<td class="tot c-e">${eur(tf)}</td>`;
      const row = [fl];
      const voci = [];
      main.forEach((k) => {
        const val = f.v[k] ? (f.v[k] / P.divisor) * P.ratio : 0;
        const fx = fixedFor(S.q, p, f.f, [k]);
        const attr = fx.length ? ` class="fixed"${nota(fixTitle(fx))}` : '';
        h += `<td${fx.length ? ` class="fixed c-x"${nota(fixTitle(fx))}` : ' class="c-x"'}><span class="v">${eur(val)}</span></td>`;
        voci.push(`<div${attr}><dt>${esc(LABEL[k] || k)}</dt><dd><span class="v">${eur(val)}</span></dd></div>`);
        row.push(csvNum(val));
      });
      const hOrig = (f.v.h ?? 0) * P.ratio;
      const hNota = hOrig && Math.abs(hOrig - c.hImp) >= 0.01
        ? nota(`13ª registrata nell'archivio: ${nf.format(hOrig)} €`) : '';
      h += `<td${hNota}>${eur(c.hImp)}</td>`;
      const cr = (c.ciaRpd / P.divisor) * P.ratio;
      const fxi = fixedFor(S.q, p, f.f, ['i']);
      const fxiAttr = fxi.length ? ` class="fixed"${nota(fixTitle(fxi))}` : '';
      h += `<td${fxiAttr}><span class="v">${eur(cr)}</span></td>`;
      h += `<td class="tot c-x">${eur(tf)}</td><td class="tot c-x">${eur(tm)}</td>`;
      h += `<td class="key">${eur(c.passWeb)}</td>`;
      h += `<td class="c-x">${eur(c.tfrTeorica)}</td><td class="c-x">${eur(c.tfrValutabile)}</td>`;
      h += `<td class="key">${eur(c.tfs)}</td><td class="key">${eur(c.tfrComplessivo)}</td><td>${eur(c.tfr)}</td><td>${eur(c.tfrUlteriore)}</td></tr>`;
      row.push(csvNum(c.hImp), csvNum(cr), csvNum(tf), csvNum(tm), csvNum(c.passWeb), csvNum(c.tfrTeorica), csvNum(c.tfrValutabile), csvNum(c.tfs), csvNum(c.tfrComplessivo), csvNum(c.tfr), csvNum(c.tfrUlteriore));
      csv.push(row);

      const item = (label, val, cls = '', attr = '') => `<div class="${cls}"${attr}><dt>${label}</dt><dd><span class="v">${eur(val)}</span></dd></div>`;
      cards += `<article class="fcard${hit ? ' hit' : ''}">` +
        `<h3${anom ? ` class="anom"${nota(anom.nota)}` : ''}>${esc(fl)}${anom ? ' <small>da verificare</small>' : ''}</h3>` +
        '<dl class="fcard__main">' +
        item('Imponibile TFS <small>mensile</small>', c.tfs, 'key') +
        item('Imponibile TFR complessivo <small>80% + CIA/RPD, mensile</small>', c.tfrComplessivo, 'key') +
        item('Imponibile TFR <small>80%, per la denuncia</small>', c.tfr) +
        item('Ulteriore TFR <small>100%, per la denuncia</small>', c.tfrUlteriore) +
        item('Voce unica PassWeb <small>annua</small>', c.passWeb, 'key') +
        item(`Fisse e continuative <small>${per}</small>`, tf, 'tot') +
        item('13ª teorica <small>annua</small>', c.hImp, '', hNota) +
        item(`${ciaLbl} <small>${per}</small>`, cr, fxi.length ? 'fixed' : '', fxi.length ? nota(fixTitle(fxi)) : '') +
        (S.vista === 'completa'
          ? item(`Maggiorabili <small>${per}</small>`, tm) +
            item('Retribuzione TFR teorica', c.tfrTeorica) +
            item(`Retribuzione TFR valutabile <small>${P.ggLav ? `${P.ggLav}/${P.ggMese} gg` : 'mese intero'}</small>`, c.tfrValutabile)
          : '') +
        '</dl>' +
        (S.vista === 'completa' ? `<p class="fcard__sub">Voci fisse e continuative, € ${perPl}</p><dl class="fcard__voci">${voci.join('')}</dl>` : '') +
        '</article>';
    });
    h += '</tbody>';
    const t = $('#res-table');
    t.classList.toggle('vista-essenziale', S.vista !== 'completa');
    t.innerHTML = h;
    const r1 = t.querySelector('thead tr');
    t.style.setProperty('--h1', r1.getBoundingClientRect().height + 'px');
    $('#res-cards').innerHTML = cards;
    S.csv = { name: `stanizzi_${S.q}_${S.d}.csv`, rows: csv };

    if (prev) renderConfronto(p, prev, opts);
  }

  // Intestazione visibile solo in stampa: riassume i parametri, che in stampa sono nascosti.
  function renderPrintHead(P, p, era) {
    const oggi = new Date().toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const righe = [
      ['Qualifica', esc(P.q.nome)],
      ['Data di riferimento', fdate(S.d)],
      ['Ore settimanali', `${P.ore} su ${P.oreMax}`],
      ['Importi delle voci', P.mode === 'mensile' ? 'mensili' : 'annuali'],
      ['Giorni retribuiti', P.ggLav ? `${P.ggLav} su ${P.ggMese}` : 'mese intero'],
      ['Fonte del periodo', `${era === 3 ? 'CCNL 2025-27' : 'Archivio storico'}, ${periodText(p)}`],
      ['Elaborato il', oggi],
    ];
    $('#print-head').innerHTML = '<p class="print-head__title">Tabelle Stanizzi · Calcolo per data</p>' +
      `<dl>${righe.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` +
      '<p class="print-head__note">Importi lordi da verificare sul caso concreto.</p>';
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
      h += `<tr><td>${esc(fasciaLabel(f.d))}</td><td>${eur(fa)}</td><td>${eur(fb)}</td><td class="tot">${delta(fb - fa)}</td>` +
        `<td>${eur(a.tfs)}</td><td>${eur(b.tfs)}</td><td class="tot">${delta(b.tfs - a.tfs)}</td></tr>`;
    });
    h += '</tbody></table></div>';
    $('#confronto').innerHTML = h;
  }
  const delta = (v) => (Math.abs(v) < 0.005 ? '<span class="nil">0,00</span>' : `${v > 0 ? '+' : '−'}${nf.format(Math.abs(v))}`);

  function reverse() {
    const out = $('#rev-out');
    const tipo = $('#rev-tipo').value;
    const v = parseImporto($('#rev-importo').value);
    if (!$('#ore').validity.valid) { $('#ore').reportValidity(); return; }
    if (!S.calcs.length) { out.innerHTML = '<div class="msg msg--err">Per questa data non ci sono importi: scegli prima una data coperta dai dati.</div>'; return; }
    if (!(v > 0)) { out.innerHTML = '<div class="msg msg--err">Scrivi un importo mensile, ad esempio 1163,78.</div>'; return; }
    if (tipo === 'tfr' && S.d < TFR_DAL) { out.innerHTML = '<div class="msg msg--err">Per questa data cerca sull’imponibile TFS.</div>'; return; }
    let best = null, diff = Infinity;
    S.calcs.forEach((c) => { const d = Math.abs(c[tipo] - v); if (d < diff) { diff = d; best = c; } });
    S.hit = best.f;
    renderCalcolo();
    const lbl = tipo === 'tfs' ? 'imponibile TFS' : 'imponibile TFR';
    out.innerHTML = diff <= 0.01
      ? `<div class="msg msg--ok">L'importo corrisponde alla fascia <strong>${esc(fasciaLabel(best.d))}</strong> (${lbl} ${nf.format(best[tipo])} €). La fascia è evidenziata nei risultati.</div>`
      : `<div class="msg msg--warn">Nessuna corrispondenza esatta. La fascia più vicina è <strong>${esc(fasciaLabel(best.d))}</strong>: ${lbl} ${nf.format(best[tipo])} €, differenza ${nf.format(diff)} €.</div>`;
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

  // Giorni in trentesimi (mese di 30 giorni): fino a fine mese si conta fino al 30, anche a febbraio o nei mesi di 31.
  // Es. 15–31 gennaio = 16, 15–28 febbraio = 16, 1–10 marzo = 10.
  function giorni30(start, end) {
    const [y, m, d] = end.split('-').map(Number);
    const fineMese = d === new Date(Date.UTC(y, m, 0)).getUTCDate();
    const s = Math.min(Number(start.slice(8)), 30);
    const e = fineMese ? 30 : Math.min(d, 30);
    return Math.max(0, e - s + 1);
  }

  function tfrRows({ q, dal, al, ore, anni, accessori, usePrev }) {
    const rows = [];
    for (let month = monthStart(dal); month <= al;) {
      const [year, number] = month.split('-').map(Number);
      const last = isoDay(Date.UTC(year, number, 0));
      const from = laterDate(dal, month);
      const to = earlierDate(al, last);
      const meseIntero = from === month && to === last;
      const calDays = serviceDays(from, to);
      // Frazioni in trentesimi sul mese di 30 giorni; per il mese intero l'importo mensile spetta per intero.
      // Se cambia la tariffa in un mese intero, si ripartisce per giorni di calendario.
      const monthDays = meseIntero ? 30 : giorni30(from, to);
      const divisor = meseIntero ? calDays : 30;

      for (let start = from; start <= to;) {
        const periodo = (usePrev && findPrev(q.id, start)) || findPeriod(q.id, start);
        const fascia = periodo && tfrFascia(periodo, anni);
        if (!fascia) return null;
        const end = earlierDate(to, periodo.al || to);
        const calSeg = serviceDays(start, end);
        const days = meseIntero ? calSeg : giorni30(start, end);
        const c = calc(fascia, {
          date: start, ratio: ore / fullTimeHours(q, start),
          ggLav: days, ggMese: divisor, tfrAccessori: accessori,
        });
        const quota = days / divisor;
        const split = meseIntero && calSeg < calDays;
        rows.push({
          start, end, month, monthDays, meseIntero, fascia: fascia.d, pdal: periodo.dal,
          // Giorni in trentesimi: 30 per il mese intero (ripartiti per calendario se il mese è diviso).
          days: split ? Math.round(30 * calSeg / calDays) : meseIntero ? 30 : days,
          // Ogni importo è arrotondato al centesimo come appare in tabella.
          teorica: cent(c.tfrTeorica),
          valutabile: cent(c.tfrValutabile),
          tfs: cent(c.tfs * quota),
          tfr: cent(c.tfr * quota),
          ulteriore: accessori ? cent(c.tfrUlteriore * quota) : 0,
          // Voce unica PassWeb del tratto (annua / 12, in trentesimi) e rateo mensile di 13ª.
          pens: cent(c.passWeb / 12 * quota),
          rateo13: cent(c.hImp / 12),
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
      complessivo: sum('tfr') + sum('ulteriore'),
      teorica: null, valutabile: sum('valutabile'), tfs: sum('tfs'), tfr: sum('tfr'), ulteriore: sum('ulteriore'),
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
  function tfrError({ q, dal, al, ore, oreMax, anni, start = tfrStart(q) }) {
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
      ...(showUlt
        ? [['Imponibile TFR complessivo', money(tot.complessivo), true], ['Imponibile TFR (80%)', money(tot.tfr)], ['Ulteriore imponibile TFR (100%)', money(tot.ulteriore)]]
        : [['Imponibile TFR (80%)', money(tot.tfr), true]]),
      ['Imponibile TFS', money(tot.tfs)],
      ['Retribuzione TFR valutabile', money(tot.valutabile)],
    ].map(([k, v, key]) => `<div${key ? ' class="key"' : ''}><dt>${k}</dt><dd>${v} €</dd></div>`);
    cards.push(`<div><dt>Servizio</dt><dd>${tot.days} giorni<small>in trentesimi, ${esc(mesi)}</small></dd></div>`);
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
        <td class="key tfr-ult">${money(r.tfr + r.ulteriore)}</td>
        <td class="tfr-80">${money(r.tfr)}</td>
        <td class="tfr-ult">${money(r.ulteriore)}</td>
        <td>${esc(fasciaLabel(r.fascia))}</td>
      </tr>`;
    }).join('');
    $('#tfr-table tfoot').innerHTML = `<tr>
        <th scope="row">Totale<small>${esc(mesi)}</small></th>
        <td>${tot.days}</td>
        <td><span class="nil" title="La teorica è un importo mensile: non si somma">—</span></td>
        <td>${money(tot.valutabile)}</td>
        <td class="key">${money(tot.tfs)}</td>
        <td class="key tfr-ult">${money(tot.complessivo)}</td>
        <td class="tfr-80">${money(tot.tfr)}</td>
        <td class="tfr-ult">${money(tot.ulteriore)}</td>
        <td></td>
      </tr>`;
    $('#tfr-output').hidden = false;

    const head = ['Dal', 'Al', 'Giorni (su 30)', 'Fascia', 'Retribuzione TFR teorica', 'Retribuzione TFR valutabile', 'Imponibile TFS', ...(showUlt ? ['Imponibile TFR complessivo'] : []), 'Imponibile TFR (80%)', ...(showUlt ? ['Ulteriore imponibile TFR (100%)'] : [])];
    const csvRow = (r) => [r.teorica ?? '', r.valutabile, r.tfs, ...(showUlt ? [r.tfr + r.ulteriore] : []), r.tfr, ...(showUlt ? [r.ulteriore] : [])].map((c) => csvNum(fromCent(c)));
    tfrCsv = {
      name: `stanizzi_tfr_${q.id}_${dal}_${al}.csv`,
      rows: [head,
        ...rows.map((r) => [fdate(r.start), fdate(r.end), r.days, fasciaLabel(r.fascia), ...csvRow(r)]),
        ['Totale', mesi, tot.days, '', ...csvRow(tot)]],
    };
    $('#csv-tfr').disabled = false;

    const status = $('#tfr-status');
    status.className = hasShortMonth ? 'msg msg--warn tfr-note' : 'tfr-note';
    status.textContent = hasShortMonth
      ? '* Mese con meno di 15 giorni di servizio nell’intervallo. La frazione da sola non raggiunge la soglia per l’accantonamento TFR.'
      : '';
  }


  // ---------- Periodo PassWeb ----------
  const REGIMI = { tfs: 'TFS', tfr: 'TFR', optante: 'Optante (TFS e TFR)' };
  let pwCsv = null;
  const copyVal = (c) => csvFormat.format(fromCent(c)); // 1234,56: senza punto delle migliaia, come si scrive in PassWeb

  function setPwLimits(resetOre = false) {
    const q = qById($('#pw-q').value);
    const regime = $('#pw-regime').value;
    const start = regime === 'tfs' ? D.periodi[seriesId(q.id)][0].dal : tfrStart(q);
    ['#pw-dal', '#pw-al'].forEach((sel) => {
      const input = $(sel);
      if (input.min !== start && document.activeElement !== input) input.min = start;
    });
    const ore = $('#pw-ore');
    const oreMax = fullTimeHours(q, start);
    if (resetOre) ore.value = oreMax;
    if (ore.max !== String(oreMax)) ore.max = oreMax;
    $('#pw-ore-note').textContent = `Tempo pieno di ${oreMax} ore.`;
    $('#pw-accessori-field').hidden = regime === 'tfs';
    const dal = $('#pw-dal').value, al = $('#pw-al').value;
    $('#pw-prev-field').hidden = !(completeDate(dal) && completeDate(al) && overlaps2025(dal, al));
  }

  function resetPw(message, isError = false) {
    ['#pw-facts', '#pw-output', '#pw-miglio'].forEach((sel) => { $(sel).hidden = true; });
    $('#csv-pw').disabled = true;
    pwCsv = null;
    const status = $('#pw-status');
    status.className = isError ? 'msg msg--err tfr-note' : 'tfr-note';
    status.textContent = message;
  }

  // Tratti da inserire in PassWeb: si spezza a ogni cambio di tabella e a fine anno.
  function pwSegments(rows) {
    const segs = [];
    rows.forEach((r) => {
      const key = `${r.pdal}|${r.start.slice(0, 4)}|${r.fascia}`;
      let s = segs[segs.length - 1];
      if (!s || s.key !== key) {
        s = { key, start: r.start, fascia: r.fascia, teorica: r.teorica, days: 0, pens: 0, tfs: 0, tfr: 0, ulteriore: 0, valutabile: 0 };
        segs.push(s);
      }
      s.end = r.end;
      ['days', 'pens', 'tfs', 'tfr', 'ulteriore', 'valutabile'].forEach((k) => { s[k] += r[k]; });
    });
    return segs;
  }

  // Ultimo miglio TFR: casi della circolare INPS 185/2021 per il primo e l'ultimo mese.
  function ultimoMiglio(rows, dal, al) {
    const months = [...new Set(rows.map((r) => r.month))];
    const info = (m) => {
      const rs = rows.filter((r) => r.month === m);
      return { month: m, intero: rs[0].meseIntero, giorni: rs[0].monthDays, rateo: rs[0].rateo13, valutabile: rs.reduce((t, r) => t + r.valutabile, 0) };
    };
    const first = info(months[0]);
    const last = info(months[months.length - 1]);
    const mm = (m) => `${m.slice(5, 7)}/${m.slice(0, 4)}`;
    const money = (c) => `<strong>${nf.format(fromCent(c))} €</strong>${copyBtn(c, 'Copia importo')}`;
    const modalita = (g) => g > 15
      ? 'Rateo corrisposto: <strong>sì</strong>, in misura <strong>intera</strong>: la 13ª matura un dodicesimo per ogni mese o frazione superiore a 15 giorni.'
      : 'Rateo corrisposto: probabilmente <strong>sì</strong>, in misura <strong>intera</strong>. Con esattamente 15 giorni le guide non concordano (alcune chiedono più di 15 giorni): se puoi, verifica sul cedolino.';
    const items = [];
    if (first.intero && last.intero) {
      items.push('<p><strong>Inizio e fine a mese intero.</strong> L’Ultimo miglio TFR non chiede dati retributivi sulla 13ª.</p>');
    }
    if (!first.intero) {
      items.push(first.giorni >= 15
        ? `<p><strong>Primo mese incompleto (${mm(first.month)}, ${first.giorni} giorni su 30).</strong> Valore mensile del rateo di 13ª: ${money(first.rateo)}. ${modalita(first.giorni)}</p>`
        : `<p><strong>Primo mese incompleto (${mm(first.month)}, ${first.giorni} giorni su 30).</strong> Meno di 15 giorni: il mese non è utile per il TFR e non matura il rateo di 13ª.</p>`);
    }
    if (!last.intero && last.month !== first.month) {
      if (last.giorni >= 15) {
        items.push(`<p><strong>Ultimo mese incompleto (${mm(last.month)}, ${last.giorni} giorni su 30).</strong> Valore mensile del rateo di 13ª: ${money(last.rateo)}. ${modalita(last.giorni)}</p>`);
      } else {
        const year = last.month.slice(0, 4);
        const prev = months.filter((m) => m.startsWith(year) && m < last.month).map(info).filter((x) => x.intero || x.giorni >= 15);
        const somma = prev.reduce((t, x) => t + x.rateo, 0);
        items.push(`<p><strong>Cessazione tra il 1° e il 14 (${mm(last.month)}, ${last.giorni} giorni su 30).</strong> Il mese di cessazione non è utile per il TFR. Nel campo «Tredicesima ed emolumenti valutabili arretrati per cassa» va la somma dei ratei di 13ª dei mesi precedenti dell’anno (${prev.length} ${prev.length === 1 ? 'mese' : 'mesi'}): ${money(somma)}, più gli eventuali arretrati pagati per cassa nel mese di cessazione, da aggiungere a mano. Non va inclusa la retribuzione del mese non utile.</p>`);
      }
    }
    items.push(`<p><strong>Se il primo mese risulta a zero</strong> perché lo stipendio è stato pagato nel mese successivo, nel campo «Importo retribuzione valutabile del primo mese di servizio» va quanto spettava per ${mm(first.month)}: ${money(first.valutabile)}. Le decorrenze giuridica ed economica restano quelle del servizio, non quella del pagamento.</p>`);
    return items.join('');
  }

  function copyBtn(c, label) {
    return ` <button type="button" class="copy" data-copy="${copyVal(c)}" aria-label="${esc(label)}: ${copyVal(c)}" title="Copia ${copyVal(c)}">Copia</button>`;
  }

  function renderPw(event) {
    event.preventDefault();
    const q = qById($('#pw-q').value);
    const regime = $('#pw-regime').value;
    const dal = $('#pw-dal').value, al = $('#pw-al').value;
    const ore = $('#pw-ore').valueAsNumber;
    const anni = $('#pw-anz').valueAsNumber;
    const start = regime === 'tfs' ? D.periodi[seriesId(q.id)][0].dal : tfrStart(q);
    const oreMax = fullTimeHours(q, start);
    ['#pw-dal', '#pw-al', '#pw-ore', '#pw-anz'].forEach((sel) => $(sel).removeAttribute('aria-invalid'));
    // stessi controlli della scheda TFR; per il solo TFS il periodo può partire dal 1990
    const error = tfrError({ q, dal, al, ore, oreMax, anni, start });
    if (error) {
      $(error[0].replace('#tfr-', '#pw-')).setAttribute('aria-invalid', 'true');
      resetPw(error[1] + (regime !== 'tfs' && dal && dal < TFR_DAL ? ' Per i periodi precedenti scegli il regime TFS.' : ''), true);
      return;
    }
    const accessori = regime !== 'tfs' && $('#pw-accessori').checked;
    const in2025 = overlaps2025(dal, al);
    const usePrev = in2025 && $('#pw-prev').checked;
    const rows = tfrRows({ q, dal, al, ore, anni, accessori, usePrev });
    if (!rows) { resetPw('Per questa qualifica e fascia mancano dati in una parte del periodo indicato.', true); return; }
    const segs = pwSegments(rows);
    const tfr = regime !== 'tfs';
    const cols = [
      ['pens', 'Voce unica PassWeb (retribuzione)'],
      ['tfs', 'Imponibile TFS', regime !== 'tfr'],
      ['tfr', 'Imponibile TFR (80%)', tfr],
      ['ulteriore', 'Ulteriore imponibile TFR (100%)', tfr && accessori && segs.some((x) => x.ulteriore > 0)],
      ['teorica', 'Retribuzione teorica tabellare TFR (mensile)', tfr],
      ['valutabile', 'Retribuzione valutabile TFR', tfr],
    ].filter((c) => c[2] !== false);
    // Optante: nell'imponibile TFS e TFR va lo stesso valore (circ. INPS 185/2021).
    const val = (s, k) => (regime === 'optante' && k === 'tfs' ? s.tfr : s[k]);

    const facts = [['Qualifica', q.nome], ['Regime', REGIMI[regime]], ['Periodo', `${fdate(dal)} – ${fdate(al)}`], ['Ore settimanali', `${ore} su ${oreMax}`], ['Anzianità', `${anni} ${anni === 1 ? 'anno' : 'anni'}`]];
    if (in2025) facts.push(['Tabella 2025', usePrev ? 'Prima del rinnovo' : 'CCNL 2025–27']);
    $('#pw-facts').innerHTML = facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');
    $('#pw-facts').hidden = false;

    $('#pw-table thead').innerHTML = `<tr><th scope="col">Tratto</th><th scope="col">Giorni<br>(su 30)</th>${cols.map(([, l]) => `<th scope="col">${l} (€)</th>`).join('')}<th scope="col">Fascia</th></tr>`;
    $('#pw-table tbody').innerHTML = segs.map((s) => `<tr>
        <th scope="row"><span>${fdate(s.start)}</span><span class="tfr-period-end"> – ${fdate(s.end)}</span></th>
        <td>${s.days}</td>
        ${cols.map(([k, l]) => `<td class="pw-cell">${nf.format(fromCent(val(s, k)))}${copyBtn(val(s, k), `${l}, ${fdate(s.start)}–${fdate(s.end)}`)}</td>`).join('')}
        <td>${esc(fasciaLabel(s.fascia))}</td>
      </tr>`).join('');
    $('#pw-output').hidden = false;

    if (tfr) { $('#pw-miglio-body').innerHTML = ultimoMiglio(rows, dal, al); $('#pw-miglio').hidden = false; }
    else $('#pw-miglio').hidden = true;

    pwCsv = {
      name: `stanizzi_passweb_${q.id}_${regime}_${dal}_${al}.csv`,
      rows: [['Dal', 'Al', 'Giorni (su 30)', 'Fascia', ...cols.map(([, l]) => l)],
        ...segs.map((s) => [fdate(s.start), fdate(s.end), s.days, fasciaLabel(s.fascia), ...cols.map(([k]) => csvNum(fromCent(val(s, k))))])],
    };
    $('#csv-pw').disabled = false;
    const status = $('#pw-status');
    status.className = 'tfr-note';
    status.textContent = segs.length > 1 ? `${segs.length} tratti: il periodo cambia tabella o anno. Inserisci un tratto per riga.` : '';
  }


  // ---------- Riliquidazioni ----------
  // Trienni contrattuali: per la pensione contano anche gli scaglioni successivi alla cessazione
  // compresi nel triennio; per il TFS solo gli importi in vigore alla data di cessazione.
  const TRIENNI = [
    { nome: 'CCNL 2022-2024', dal: '2022-01-01', al: '2024-12-31' },
    { nome: 'CCNL 2025-2027', dal: '2025-01-01', al: '2027-12-31' },
  ];
  let riliCsv = null;

  function riliAmounts(q, periodo, anni, ore) {
    const fascia = tfrFascia(periodo, anni);
    if (!fascia) return null;
    const ratio = ore / fullTimeHours(q, periodo.dal);
    let fissa = 0, iis = 0, mag = 0;
    Object.entries(fascia.v).forEach(([k, imp]) => {
      const voce = D.voci[k];
      if (voce.fissa) { fissa += imp; if (k === 'e') iis += imp; }
      if (voce.mag18) mag += imp;
    });
    const r = (x) => cent(x * ratio);
    return { fascia: fascia.d, fissa: r(fissa), iis: r(iis), mag: r(mag), tfsMese: cent(fissa * ratio / 12 * 0.8) };
  }

  function setRiliLimits(resetOre = false) {
    const q = qById($('#rili-q').value);
    const ore = $('#rili-ore');
    const oreMax = fullTimeHours(q, '2022-01-01');
    if (resetOre) ore.value = oreMax;
    if (ore.max !== String(oreMax)) ore.max = oreMax;
    $('#rili-ore-note').textContent = `Tempo pieno di ${oreMax} ore.`;
  }

  function resetRili(message, isError = false) {
    ['#rili-facts', '#rili-output'].forEach((sel) => { $(sel).hidden = true; });
    $('#csv-rili').disabled = true;
    riliCsv = null;
    const status = $('#rili-status');
    status.className = isError ? 'msg msg--err tfr-note' : 'tfr-note';
    status.textContent = message;
  }

  function renderRili(event) {
    event.preventDefault();
    const q = qById($('#rili-q').value);
    const cess = $('#rili-cess').value;
    const ore = $('#rili-ore').valueAsNumber;
    const anni = $('#rili-anz').valueAsNumber;
    const oreMax = fullTimeHours(q, '2022-01-01');
    ['#rili-cess', '#rili-ore', '#rili-anz'].forEach((sel) => $(sel).removeAttribute('aria-invalid'));
    const fail = (sel, msg) => { $(sel).setAttribute('aria-invalid', 'true'); resetRili(msg, true); };
    if (!completeDate(cess)) return fail('#rili-cess', 'Completa la data di cessazione: giorno, mese e anno di quattro cifre.');
    const triennio = TRIENNI.find((t) => t.dal <= cess && cess <= t.al);
    if (!triennio) return fail('#rili-cess', 'La pagina copre le cessazioni dal 01/01/2022 al 31/12/2027 (CCNL 2022-2024 e 2025-2027).');
    if (!Number.isInteger(ore) || ore < 1 || ore > oreMax) return fail('#rili-ore', `Ore settimanali non valide: scrivi un numero intero da 1 a ${oreMax}.`);
    if (!Number.isInteger(anni) || anni < 0 || anni > 60) return fail('#rili-anz', 'Anzianità stipendiale non valida: scrivi gli anni compiuti alla cessazione, da 0 a 60.');

    const serie = D.periodi[seriesId(q.id)];
    const atCess = findPeriod(q.id, cess);
    const base = atCess && riliAmounts(q, atCess, anni, ore);
    if (!base) return resetRili(`Per ${q.nome} non ci sono importi alla data di cessazione.`, true);
    // Scaglioni successivi del triennio: solo quando cambia almeno uno dei tre importi.
    const scaglioni = [];
    let prev = base;
    serie.filter((p) => p.dal > cess && p.dal <= triennio.al).forEach((p) => {
      const a = riliAmounts(q, p, anni, ore);
      if (!a) return;
      if (a.fissa !== prev.fissa || a.iis !== prev.iis || a.mag !== prev.mag) scaglioni.push({ dal: p.dal, ...a });
      prev = a;
    });

    const money = (c, label) => `${nf.format(fromCent(c))}${copyBtn(c, label)}`;
    const moneyEur = (c, label) => `${nf.format(fromCent(c))} €${copyBtn(c, label)}`;
    const facts = [['Qualifica', q.nome], ['Cessazione', fdate(cess)], ['Contratto', triennio.nome], ['Ore settimanali', `${ore} su ${oreMax}`], ['Fascia', fasciaLabel(base.fascia)]];
    $('#rili-facts').innerHTML = facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');
    $('#rili-facts').hidden = false;

    $('#rili-pens').innerHTML = `<dl>
      <div><dt>Scaglione in vigore</dt><dd>${esc(periodText(atCess))}</dd></div>
      <div class="key"><dt>Retribuzione fissa e continuativa</dt><dd>${moneyEur(base.fissa, 'Retribuzione fissa e continuativa')}</dd></div>
      <div class="key"><dt>di cui indennità integrativa speciale</dt><dd>${moneyEur(base.iis, 'IIS')}</dd></div>
      <div class="key"><dt>Retribuzioni maggiorabili del 18%</dt><dd>${moneyEur(base.mag, 'Maggiorabili 18%')}</dd></div>
    </dl>`;
    $('#rili-aumenti tbody').innerHTML = scaglioni.length
      ? scaglioni.map((s) => `<tr><th scope="row">${fdate(s.dal)}${copyBtn(0, '')}</th>
          <td class="pw-cell">${money(s.fissa, `Fissa e continuativa dal ${fdate(s.dal)}`)}</td>
          <td class="pw-cell">${money(s.iis, `IIS dal ${fdate(s.dal)}`)}</td>
          <td class="pw-cell">${money(s.mag, `Maggiorabili 18% dal ${fdate(s.dal)}`)}</td></tr>`).join('')
      : `<tr><td colspan="4">Nessun aumento successivo alla cessazione nel ${triennio.nome}.</td></tr>`;
    // la data si copia nel formato gg/mm/aaaa
    $('#rili-aumenti tbody').querySelectorAll('th button.copy').forEach((b, i) => {
      const d = fdate(scaglioni[i].dal);
      b.dataset.copy = d; b.title = `Copia ${d}`; b.setAttribute('aria-label', `Copia la data ${d}`);
    });
    $('#rili-tfs').innerHTML = `<dl>
      <div class="key"><dt>Retribuzione annua utile TFS alla cessazione</dt><dd>${moneyEur(base.fissa, 'Retribuzione annua utile TFS')}</dd></div>
      <div><dt>Imponibile TFS mensile (80%)</dt><dd>${moneyEur(base.tfsMese, 'Imponibile TFS mensile')}</dd></div>
    </dl>`;
    $('#rili-output').hidden = false;

    riliCsv = {
      name: `stanizzi_riliquidazione_${q.id}_${cess}.csv`,
      rows: [['Sezione', 'Data', 'Retribuzione fissa e continuativa', 'di cui IIS', 'Maggiorabili 18%', 'Retribuzione annua utile TFS'],
        ['Dati retributivi alla cessazione', fdate(cess), ...[base.fissa, base.iis, base.mag, base.fissa].map((c) => csvNum(fromCent(c)))],
        ...scaglioni.map((s) => ['Aumento contrattuale', fdate(s.dal), ...[s.fissa, s.iis, s.mag].map((c) => csvNum(fromCent(c))), ''])],
    };
    $('#csv-rili').disabled = false;
    const status = $('#rili-status');
    status.className = 'tfr-note';
    status.textContent = '';
  }

  // ---------- tabella unica ----------
  const MONTHLY_ONLY = ['tfs', 'tfr', 'tfr-tot', 'tfr-ulteriore'];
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
      case 'tfr-tot': return c.tfrComplessivo;
      case 'tfr-ulteriore': return c.tfrUlteriore;
    }
    return 0;
  }
  const VOCE_FIX = { ciarpd: ['i', 'p'], stip: ['a', 'e'], a: ['a'], fisse: ['a'], passweb: ['a'], tfs: ['a'], tfr: ['a'], 'tfr-tot': ['a', 'i'], 'tfr-ulteriore': ['i'] };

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
        h += `<tr class="era${first ? ' first' : ''}"><th>Periodo</th>${p.fasce.map((f) => `<th class="fx">${esc(fasciaLabel(f.d))}</th>`).join('')}</tr>`;
        csv.push(['Periodo', 'Dal', 'Al', 'Tipo', ...p.fasce.map((f) => fasciaLabel(f.d))]);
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
        h += `<td${cls ? ` class="${cls}"${nota(title)}` : ''}><span class="v">${v ? nf.format(v) : '<span class="nil">—</span>'}</span>${dl}</td>`;
        crow.push(csvNum(v));
      });
      h += '</tr>';
      csv.push(crow);
    });
    h += '</tbody>';
    $('#u-table').innerHTML = h;
    S.ucsv = { name: `stanizzi_tabella_${q}_${voce}.csv`, rows: csv };
    writeHash();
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
      <p>Il CCNL 2025-2027 è stato sottoscritto in via definitiva il 1° luglio 2026 e conferma l'ipotesi del 1° aprile 2026. Gli aumenti tabellari decorrono dal 1° gennaio 2025, 2026 e 2027; CIA, RPD e indennità di direzione parte fissa del DSGA aumentano dal 1° gennaio 2027. Le posizioni economiche ATA restano agli importi in vigore (700 € per i collaboratori, 800 € per i collaboratori dei servizi, 1.300 e 2.000 € per gli assistenti).</p>
      <p>Per il CCNL 2025-2027 il collaboratore scolastico dei servizi segue l’area degli operatori, l’assistente tecnico (con cuoco, infermiere e guardarobiere) l’area degli assistenti e il DSGA l’area dei funzionari ed elevata qualificazione della tabella A2; il tabellare è al netto dell’IIS, come nelle altre qualifiche. Il coordinatore amministrativo e tecnico non ha una riga nelle tabelle del nuovo contratto, quindi i suoi dati si fermano al 2025; i direttivi e capi d’istituto si fermano al 2000, con il passaggio alla dirigenza.</p>

      <h2>Correzioni ai dati</h2>
      <p>Gli importi storici dei profili disponibili sono stati confrontati con il foglio Stanizzi del 1° aprile 2026. I tabellari, la RPD e il CIA dal 2024 al 2027 sono stati verificati con le tabelle A2, A3 e A5 dei rispettivi CCNL. Le correzioni già recepite compaiono sottolineate in rosso.</p>
      <div class="table-scroll"><table class="grid grid--plain"><thead><tr><th>Qualifica</th><th>Fasce</th><th>Dal</th><th>Voce</th><th>Prima</th><th>Corretto</th></tr></thead><tbody>${rows}</tbody></table></div>
      <h3>Fasce invertite per il collaboratore dei servizi con prima posizione economica (2006-2023)</h3>
      <p>Nel foglio originale, in ${(D.note_fonte?.fasce_invertite_2b || []).length} periodi tra il 2006 e il 2023, le fasce del collaboratore scolastico dei servizi con prima posizione economica sono in ordine inverso: alla fascia «0–8 anni» corrispondono gli importi dei «35 anni e oltre» e viceversa. La tredicesima riportata è coerente con gli importi spostati, quindi le righe sono state rimesse nell’ordine corretto senza cambiare alcun importo. Gli importi coincidono con quelli del collaboratore dei servizi senza posizione economica.</p>
      <p>Da febbraio a dicembre 2023 anche gli aumenti del tabellare e l’IVC erano in ordine inverso tra le fasce: sono stati allineati a quelli del collaboratore dei servizi senza posizione economica.</p>
      <h3>Indennità di direzione del DSGA (2000-2024)</h3>
      <p>La voce era registrata nell’archivio senza nome: ora è trattata come indennità di direzione, parte fissa. Nel foglio di partenza manca per la fascia «35 anni e oltre» fino al 2011, e non è stata aggiunta.</p>
      <h3>Tredicesima registrata nel 2010 e nel 2023</h3>
      <p>Da aprile a dicembre 2010 e da febbraio a dicembre 2023 la tredicesima registrata era ferma al periodo precedente: è stata ricalcolata sulle voci del periodo.</p>
      <h3>Classi oltre i 40 anni nella secondaria di II grado (1990-1995)</h3>
      <p>Nel foglio originale le ultime due classi del docente laureato di secondaria di II grado erano entrambe etichettate «40 e oltre». Gli importi seguono la stessa progressione biennale delle classi precedenti (circa 310 € annui di tabellare per classe), quindi sono state rinominate «40–41 anni» e «42 anni e oltre». Gli importi non sono stati modificati.</p>

      <h2>Da verificare nella fonte storica</h2>
      <ul>${D.anomalie.map((a) => `<li><strong>${esc(byQ(a.q))}</strong>: ${esc(a.nota)}</li>`).join('')}</ul>
      <p>Questi valori sono stati lasciati come nel file originale; nelle tabelle la cella della fascia è evidenziata in rosa.</p>

      <h2>Come sono calcolati i valori</h2>
      <ul>
        <li><strong>Voci fisse e continuative.</strong> Somma del tabellare, dell’IIS, delle posizioni economiche, dell’IVC e delle voci storiche fisse.</li>
        <li><strong>13ª teorica.</strong> Somma delle voci annue tredicesimabili divisa per 12, come nella scheda di calcolo Stanizzi. Se l’archivio riporta un importo diverso, lo vedi toccando o selezionando la cella.</li>
        <li><strong>Riliquidazioni.</strong> Per l’Ultimo miglio pensione i dati retributivi sono gli importi annui dello scaglione in cui cade la cessazione, già rideterminati dal contratto; negli aumenti contrattuali vanno, con la data di decorrenza giuridica, gli importi complessivi (non la sola differenza) degli scaglioni successivi dello stesso triennio. La retribuzione fissa e continuativa comprende tabellare, IIS, posizioni economiche, IVC ed elementi analoghi; le maggiorabili del 18% escludono l’IIS; CIA, RPD e indennità di direzione non sono comprese. Per il TFS conta solo l’importo in vigore alla cessazione.</li>
        <li><strong>Periodo PassWeb.</strong> Il periodo è diviso in tratti a ogni cambio di tabella e a fine anno; ogni importo è il totale del tratto in trentesimi, tranne la retribuzione teorica, che è sempre su base mensile anche quando la denuncia copre più mesi. Per gli optanti l’imponibile TFS e l’imponibile TFR coincidono e CIA, RPD o indennità di direzione vanno nell’ulteriore imponibile TFR (circolare INPS 185/2021).</li>
        <li><strong>Ultimo miglio TFR.</strong> Se il primo o l’ultimo mese è incompleto con almeno 15 giorni, si indica il valore mensile del rateo di 13ª; la 13ª matura un dodicesimo per ogni mese o frazione superiore a 15 giorni, quindi il rateo risulta intero (con esattamente 15 giorni le guide non concordano). Se la cessazione cade tra il 1° e il 14, il mese non è utile e si indica la somma dei ratei dei mesi precedenti dell’anno, più gli arretrati per cassa. Se il primo mese è stato pagato in ritardo, si indica la valutabile che spettava per quel mese.</li>
        <li><strong>Voce unica PassWeb.</strong> Voci fisse, maggiorazione del 18% sulle voci previste e tredicesima teorica, su base annua.</li>
        <li><strong>Imponibili mensili TFS e TFR.</strong> Per un mese ordinario, l’80% delle voci mensili comuni. Dal 1° gennaio 2006 il CIA, la RPD o, per il DSGA, l’indennità di direzione parte fissa, se spettanti, concorrono al 100% nel campo «Ulteriore imponibile TFR». L’imponibile TFR complessivo somma le due parti; nella denuncia restano in campi separati. I valori TFR sono consultabili dal 30 maggio 2000. Il regime applicabile dipende dal rapporto di lavoro.</li>
        <li><strong>Retribuzione TFR teorica e valutabile.</strong> La teorica è la retribuzione tabellare su base mensile: un dodicesimo di tabellare, IIS, posizione economica e IVC, più il CIA o la RPD dal 2006 se spettanti, rapportata all’orario, senza tredicesima, senza abbattimento all’80% e senza riduzioni per giorni o assenze. Va indicata su base mensile anche quando la denuncia copre più mesi. La valutabile stima le voci utili, compreso il CIA o la RPD dal 2006 se spettanti, in proporzione ai giorni retribuiti indicati. In ListaPosPA si usa quanto effettivamente corrisposto, con la tredicesima valorizzata nel mese di pagamento.</li>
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

  // ---------- popover note ----------
  function setupNote() {
    const pop = document.createElement('div');
    pop.id = 'nota-pop'; pop.className = 'nota-pop'; pop.hidden = true;
    pop.setAttribute('role', 'note');
    document.body.appendChild(pop);
    let cell = null;
    const place = () => {
      if (!cell) return;
      if (!cell.isConnected) { close(); return; }
      const r = cell.getBoundingClientRect();
      const w = pop.offsetWidth, h = pop.offsetHeight, gap = 6;
      const left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 8));
      const below = r.bottom + gap + h <= window.innerHeight || r.top - gap - h < 0;
      pop.style.left = left + 'px';
      pop.style.top = (below ? r.bottom + gap : r.top - gap - h) + 'px';
    };
    const open = (c) => {
      cell = c;
      pop.textContent = c.dataset.nota;
      pop.hidden = false;
      place();
    };
    function close(refocus) {
      if (!cell) return;
      const c = cell;
      cell = null;
      pop.hidden = true;
      if (refocus && c.isConnected) c.focus();
    }
    document.addEventListener('click', (e) => {
      const c = e.target.closest('[data-nota]');
      if (c) { if (c === cell) close(); else open(c); return; }
      if (!pop.contains(e.target)) close();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && cell) { close(true); return; }
      const c = e.target.closest && e.target.closest('[data-nota]');
      if (c && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        if (c === cell) close(); else open(c);
      }
    });
    document.addEventListener('focusin', (e) => { if (cell && e.target !== cell && !pop.contains(e.target)) close(); });
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
  }

  // ---------- init ----------
  function init() {
    readHash();
    setupNote();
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
    $('#pw-q').innerHTML = opts; $('#pw-q').value = S.q;
    setPwLimits(true);
    $('#pw-params').addEventListener('submit', renderPw);
    $('#pw-params').addEventListener('input', (e) => {
      setPwLimits(e.target.id === 'pw-q');
      e.target.removeAttribute('aria-invalid');
      resetPw('Seleziona Calcola per aggiornare i campi.');
    });
    $('#csv-pw').addEventListener('click', () => pwCsv && download(pwCsv.name, pwCsv.rows));
    $('#rili-q').innerHTML = opts; $('#rili-q').value = S.q;
    setRiliLimits(true);
    $('#rili-params').addEventListener('submit', renderRili);
    $('#rili-params').addEventListener('input', (e) => {
      setRiliLimits(e.target.id === 'rili-q');
      e.target.removeAttribute('aria-invalid');
      resetRili('Seleziona Calcola per aggiornare gli importi.');
    });
    $('#csv-rili').addEventListener('click', () => riliCsv && download(riliCsv.name, riliCsv.rows));
    document.addEventListener('click', async (e) => {
      const b = e.target.closest('button.copy');
      if (!b) return;
      try { await navigator.clipboard.writeText(b.dataset.copy); } catch {
        const t = document.createElement('textarea'); t.value = b.dataset.copy; document.body.appendChild(t); t.select();
        try { document.execCommand('copy'); } catch { /* niente */ } t.remove();
      }
      b.textContent = 'Copiato'; b.classList.add('ok');
      setTimeout(() => { b.textContent = 'Copia'; b.classList.remove('ok'); }, 1500);
    });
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
    for (let y = LAST_YEAR; y >= FIRST_YEAR; y--) years += `<option value="${y}"${y === U_FROM_DEFAULT ? ' selected' : ''}>${y}</option>`;
    $('#u-from').innerHTML = years;
    applyHash();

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
        const step = { ArrowRight: i + 1, ArrowLeft: i + VIEWS.length - 1, Home: 0, End: VIEWS.length - 1 }[e.key];
        if (step === undefined) return;
        e.preventDefault();
        const n = VIEWS[step % VIEWS.length];
        $('#tab-' + n).focus(); setView(n);
      });
    });

    window.addEventListener('hashchange', () => {
      readHash();
      $('#q').value = S.q; $('#u-q').value = S.q; $('#d').value = S.d; S.hit = null; setOre();
      applyHash();
      renderCalcolo(); setView(S.view);
    });

    // vista essenziale / completa del calcolo
    S.vista = store.get(VISTA_KEY) === 'completa' ? 'completa' : 'essenziale';
    document.querySelectorAll('input[name="vista"]').forEach((r) => {
      r.checked = r.value === S.vista;
      r.addEventListener('change', () => { S.vista = r.value; store.set(VISTA_KEY, r.value); renderCalcolo(); });
    });
    // al passaggio da mobile a schermo largo la tabella torna visibile: ricalcola l'altezza dell'intestazione
    const narrow = window.matchMedia('(max-width: 640px)');
    const onNarrow = () => { if (S.view === 'calcolo') renderCalcolo(); };
    if (narrow.addEventListener) narrow.addEventListener('change', onNarrow); else narrow.addListener(onNarrow);

    $('#jump-res').addEventListener('click', () => {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      $('#res-title').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      $('#res-title').focus({ preventScroll: true });
    });

    // tema chiaro / scuro / automatico (applicato prima nel <head> per evitare il lampo)
    const tema = store.get(TEMA_KEY);
    document.querySelectorAll('input[name="tema"]').forEach((r) => {
      r.checked = r.value === (tema === 'light' || tema === 'dark' ? tema : 'auto');
      r.addEventListener('change', () => {
        if (r.value === 'auto') { delete document.documentElement.dataset.theme; store.set(TEMA_KEY, null); }
        else { document.documentElement.dataset.theme = r.value; store.set(TEMA_KEY, r.value); }
      });
    });

    renderFonti();
    renderCalcolo();
    setView(S.view);
  }
  init();
})();
