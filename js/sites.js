/* MEW Shift — جهة العمل ونظام الدورة
   محطة الشعيبة: مجموعات A–E كما هي. أي محطة ثانية: الموظف يكتب اسمها ويختار نظام دورته بنفسه.
   المجموعة 'X' تعني دورة مخصصة محفوظة في S.settings.cycle = { seq, anchor, times }.
   يُحمّل قبل app.js. */
'use strict';

const SHIFT_DEFAULTS = JSON.parse(JSON.stringify(RULES.shifts));
const CY_CODES = ['M', 'A', 'N', 'D', 'L', 'F', 'O'];
/* محطات الكهرباء والماء في الكويت (الشعيبة لها مجموعات A–E، والباقي يختار نظام دورته) */
const SITES = ['shuaiba', 'shuwaikh', 'doha_e', 'doha_w', 'zour_s', 'zour_n', 'sabiya'];
function siteLabel(v) { return SITES.includes(v) ? t('site_' + v) : (v || t('otherSite')); }

/* أوقات الشفتات: الافتراضية، ثم أوقات الموظف إذا كانت دورته مخصصة */
function applyTimes() {
  /* لو فيه سجل، النظام الحالي هو اللي يغطي اليوم (يتحدث تلقائياً لما يجي تاريخ النقل) */
  const h = S.settings.groupHist;
  if (h && h.length) {
    const cur = sysAt(todayISO());
    S.settings.group = cur.g;
    if (cur.g === 'X') { S.settings.cycle = cur.cyc; S.settings.site = cur.site || ''; } else { delete S.settings.cycle; S.settings.site = ''; }
  }
  Object.keys(SHIFT_DEFAULTS).forEach(k => { RULES.shifts[k] = Object.assign({}, SHIFT_DEFAULTS[k]); });
  const c = S.settings.group === 'X' && S.settings.cycle;
  if (c && c.times) Object.entries(c.times).forEach(([k, v]) => { if (RULES.shifts[k] && v && v.length === 2) RULES.shifts[k] = { start: v[0], end: v[1] }; });
}
function isCustom() { return group() === 'X'; }
function siteName() { return isCustom() ? siteLabel(S.settings.site) : t('station'); }
/* حرف المجموعة للعرض (في المحطات الثانية ما يأثر على الجدول، الجدول من «شنو شفتك اليوم») */
function groupLetter() { return isCustom() ? ((S.settings.cycle && S.settings.cycle.letter) || '') : group(); }

/* ---------- محرر الجهة والدورة (يُستخدم في الترحيب والإعدادات) ---------- */
let cy = null;
function cyPresetOf(seq) {
  const k = Object.keys(CYCLE_PRESETS).find(p => CYCLE_PRESETS[p].seq.join() === seq.join());
  return k || 'custom';
}
function cyInit(useEntry) {
  const e = useEntry || { g: S.settings.group, cyc: S.settings.cycle, site: S.settings.site };
  const td = todayISO();
  if (e.g === 'X' && e.cyc) {
    const n = e.cyc.seq.length, pos = (((diffDays(td, e.cyc.anchor)) % n) + n) % n;
    const known = SITES.includes(e.site);
    cy = { site: known ? e.site : 'other', name: known ? '' : (e.site || ''), g: null, letter: e.cyc.letter || null, seq: e.cyc.seq.slice(), preset: cyPresetOf(e.cyc.seq), more: cyPresetOf(e.cyc.seq) !== 'p32' || !!(e.cyc.times && JSON.stringify(e.cyc.times) !== JSON.stringify({ M: [SHIFT_DEFAULTS.M.start, SHIFT_DEFAULTS.M.end], A: [SHIFT_DEFAULTS.A.start, SHIFT_DEFAULTS.A.end], N: [SHIFT_DEFAULTS.N.start, SHIFT_DEFAULTS.N.end] })), pos, times: JSON.parse(JSON.stringify(e.cyc.times || {})) };
  } else cy = { site: 'shuaiba', name: '', g: e.g || null, letter: null, seq: CYCLE_PRESETS.p32.seq.slice(), preset: 'p32', more: false, pos: null, times: {} };
}
function cyTimeOf(code) {
  const v = cy.times[code];
  return v ? { start: v[0], end: v[1] } : SHIFT_DEFAULTS[code];
}
function cyValid() {
  if (cy.site === 'shuaiba') return !!cy.g;
  return (cy.site !== 'other' || !!cy.name.trim()) && !!cy.letter && cy.seq.some(s => s !== 'O') && cy.pos != null && cy.pos < cy.seq.length;
}
function cyResult(refDate) {
  if (cy.site === 'shuaiba') return { g: cy.g, cyc: null, site: '' };
  const times = {};
  [...new Set(cy.seq.filter(s => s !== 'O'))].forEach(k => { const x = cyTimeOf(k); times[k] = [x.start, x.end]; });
  return { g: 'X', cyc: { letter: cy.letter, seq: cy.seq.slice(), anchor: addDays(refDate || todayISO(), -cy.pos), times }, site: cy.site === 'other' ? cy.name.trim().slice(0, 40) : cy.site };
}
function cyShiftAt(i) { return cy.seq[((i % cy.seq.length) + cy.seq.length) % cy.seq.length]; }
function cyLabel(i) {
  const s = cy.seq[i], same = cy.seq.filter(x => x === s).length;
  if (same < 2) return shiftName(s);
  return `${shiftName(s)} ${cy.seq.slice(0, i + 1).filter(x => x === s).length}`;
}
const hmOf = m => { const x = ((m % 1440) + 1440) % 1440; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };

function cycleEditor() {
  const td = todayISO();
  let html = `<div class="cy-sites">${[...SITES, 'other'].map(k => `<button type="button" class="cy-site${cy.site === k ? ' on' : ''}" data-act="cySite" data-v="${k}" aria-pressed="${cy.site === k}">${k === 'other' ? t('otherSite') : t('site_' + k)}</button>`).join('')}</div>`;
  if (cy.site === 'shuaiba') {
    const pv = cy.g ? `<div class="ob-preview"><span>${t('today')}: <b>${shiftName(shiftOf(cy.g, td))}</b></span><span>${t('tomorrow')}: <b>${shiftName(shiftOf(cy.g, addDays(td, 1)))}</b></span></div>` : '';
    return html + `<span class="muted sm">${t('obGroupHint')}</span>
      <div class="grid5">${['A', 'B', 'C', 'D', 'E'].map(g => `<button type="button" class="seg-big ob-group${cy.g === g ? ' on' : ''}" data-act="cyGroup" data-v="${g}" aria-pressed="${cy.g === g}">${g}</button>`).join('')}</div>${pv}`;
  }
  const presets = ['p32', 'p22', 'p44', 'p12', 'custom'].map(p => `<button type="button" class="cy-preset${cy.preset === p ? ' on' : ''}" data-act="cyPreset" data-v="${p}">
      <b>${t('cy_' + p)}</b><span class="muted sm">${t('cy_' + p + '_d')}</span></button>`).join('');
  const builder = cy.preset === 'custom' ? `<div class="cy-builder stack sm-gap">
      <span class="muted sm">${t('cyBuildHint')}</span>
      <div class="cy-seq">${cy.seq.length ? cy.seq.map(s => `<span class="cy-chip s-${s}">${shiftName(s)}</span>`).join('') : `<span class="muted sm">${t('cyEmpty')}</span>`}</div>
      <div class="cy-add">${CY_CODES.map(c => `<button type="button" class="cy-chip s-${c}" data-act="cyAdd" data-v="${c}">+ ${shiftName(c)}</button>`).join('')}
        <button type="button" class="cy-chip cy-del" data-act="cyDel" aria-label="${t('delete')}">⌫</button></div>
    </div>` : '';
  const inSheet = cyHost === 'sheet', d0 = inSheet ? t('cyMoveDay') : t('today'), d1 = inSheet ? t('cyDayAfter') : t('tomorrow');
  const posPick = cy.seq.length ? `<b>${inSheet ? t('cyMoveDayQ') : t('cyTodayQ')}</b>
    <div class="cy-pos">${cy.seq.map((s, i) => `<button type="button" class="cy-chip s-${s}${cy.pos === i ? ' on' : ''}" data-act="cyPos" data-v="${i}">${cyLabel(i)}</button>`).join('')}</div>
    ${cy.pos != null && cy.pos < cy.seq.length ? `<div class="ob-preview"><span>${d0}: <b>${shiftName(cyShiftAt(cy.pos))}</b></span><span>${d1}: <b>${shiftName(cyShiftAt(cy.pos + 1))}</b></span></div>` : ''}` : '';
  const codes = [...new Set(cy.seq.filter(s => s !== 'O'))];
  const times = codes.length ? `<details class="cy-times"><summary>${t('cyTimes')}</summary>
    ${codes.map(c => { const x = cyTimeOf(c); return `<div class="row-between cy-time"><span class="cy-chip s-${c}">${shiftName(c)}</span>
      <span class="cy-time-in"><input type="time" class="time" data-act="cyTime" data-code="${c}" data-k="0" value="${hmOf(x.start)}"> → <input type="time" class="time" data-act="cyTime" data-code="${c}" data-k="1" value="${hmOf(x.end)}"></span></div>`; }).join('')}
    <span class="muted sm">${t('cyTimesHint')}</span></details>` : '';
  const letters = `<b>${t('obGroupQ')}</b><div class="grid5">${['A', 'B', 'C', 'D', 'E'].map(g => `<button type="button" class="seg-big ob-group${cy.letter === g ? ' on' : ''}" data-act="cyLetter" data-v="${g}" aria-pressed="${cy.letter === g}">${g}</button>`).join('')}</div>`;
  const nameIn0 = cy.site === 'other' ? `<label class="stack sm-gap"><b>${t('siteName')}</b><input type="text" class="text-in" data-act="cyName" value="${esc(cy.name)}" maxlength="40" placeholder="${t('siteNamePh')}"></label>` : '';
  const nameIn = nameIn0 + letters;
  /* الأغلب 3 دوام + 2 راحة: سؤال واحد بس، وباقي الأنظمة تحت "نظامي مختلف؟" */
  if (!cy.more) return html + `${nameIn}${posPick}<button type="button" class="link center" data-act="cyMore" data-v="1">${t('cyMore')}</button>`;
  return html + `${nameIn}
    <b>${t('cySystem')}</b><div class="cy-presets">${presets}</div>${builder}${posPick}${times}
    <button type="button" class="link center" data-act="cyMore" data-v="0">${t('cyLess')}</button>`;
}

function cyRefresh() { if (cyHost === 'sheet') sysChangeSheet(); else render(); }
let cyHost = 'ob';
FEATURE_ACTIONS.cySite = v => { cy.site = v; cyRefresh(); };
FEATURE_ACTIONS.cyLetter = v => { cy.letter = v; cyRefresh(); };
FEATURE_ACTIONS.cyMore = v => {
  cy.more = v === '1';
  if (!cy.more) { cy.preset = 'p32'; cy.seq = CYCLE_PRESETS.p32.seq.slice(); cy.times = {}; cy.pos = null; }
  cyRefresh();
};
FEATURE_ACTIONS.cyGroup = v => { cy.g = v; cyRefresh(); };
FEATURE_ACTIONS.cyPreset = v => {
  cy.preset = v; cy.pos = null;
  cy.seq = v === 'custom' ? [] : CYCLE_PRESETS[v].seq.slice();
  cyRefresh();
};
FEATURE_ACTIONS.cyAdd = v => { if (cy.seq.length < 28) { cy.seq.push(v); cy.pos = null; } cyRefresh(); };
FEATURE_ACTIONS.cyDel = () => { cy.seq.pop(); cy.pos = null; cyRefresh(); };
FEATURE_ACTIONS.cyPos = v => { cy.pos = Number(v); cyRefresh(); };
document.addEventListener('input', ev => {
  const el = ev.target;
  if (!el.dataset || !cy) return;
  if (el.dataset.act === 'cyName') {
    cy.name = el.value;
    document.querySelectorAll('[data-cy-next]').forEach(b => { b.disabled = !cyValid(); });
  }
});
document.addEventListener('change', ev => {
  const el = ev.target;
  if (!el.dataset || !cy || el.dataset.act !== 'cyTime') return;
  const code = el.dataset.code, k = Number(el.dataset.k), v = parseHM(el.value);
  if (v == null) return;
  const cur = cyTimeOf(code), arr = [cur.start, cur.end];
  arr[k] = v;
  const start = ((arr[0] % 1440) + 1440) % 1440;
  let end = ((arr[1] % 1440) + 1440) % 1440;
  if (end <= start) end += 1440; // ينتهي اليوم التالي (وإذا نفس الوقت = 24 ساعة)
  cy.times[code] = [start, end];
});

/* تطبيق النتيجة كنظام حالي (بدون سجل) */
function cyApplyNow() {
  const r = cyResult();
  S.settings.group = r.g;
  if (r.g === 'X') { S.settings.cycle = r.cyc; S.settings.site = r.site; } else { delete S.settings.cycle; S.settings.site = ''; }
  applyTimes();
}

/* ---------- تغيير الجهة أو النظام من الإعدادات (ينحفظ في السجل) ---------- */
let sysFrom = null;
function sysChangeSheet() {
  cyHost = 'sheet';
  const from = (document.querySelector('form[data-form="sysChange"] input[name=from]') || {}).value || sysFrom || todayISO();
  openSheet(`<h2>🔁 ${t('sysChange')}</h2>
    <p class="muted sm">${t('sysChangeHint')}</p>
    <div class="stack">${cycleEditor()}</div>
    <form class="stack" data-form="sysChange">
      <label class="row-between">${t('moveDate')}<input type="date" name="from" class="time" value="${from}" required></label>
      <button type="submit" class="btn primary" data-cy-next${cyValid() ? '' : ' disabled'}>${t('save')}</button>
    </form>`);
}
FEATURE_ACTIONS.sysChange = () => { cyInit(); sysFrom = todayISO(); sysChangeSheet(); };
FEATURE_SUBMIT.sysChange = (f, fd) => {
  const from = String(fd.get('from') || ''); if (!from || !cyValid()) return;
  const r = cyResult(from);
  /* الدورة المخصصة تبقى بنفس ترتيبها؛ تاريخ المرجع محسوب من اختيار "شفتك اليوم" */
  let h = (S.settings.groupHist || []).slice();
  if (!h.length) h = [{ from: '0000-01-01', g: S.settings.group || r.g, cyc: S.settings.cycle || null, site: S.settings.site || '' }];
  h = h.filter(e => e.from !== from);
  h.push({ from, g: r.g, cyc: r.cyc, site: r.site });
  h.sort((a, b) => a.from < b.from ? -1 : 1);
  h = h.filter((e, i) => i === 0 || !sameSys(e, h[i - 1]));
  S.settings.groupHist = h.length > 1 ? h : [];
  const cur = sysAt(todayISO());
  S.settings.group = cur.g;
  if (cur.g === 'X') { S.settings.cycle = cur.cyc; S.settings.site = cur.site || ''; } else { delete S.settings.cycle; S.settings.site = ''; }
  applyTimes(); save(); closeSheet(); cyHost = 'ob'; render(); toast(t('groupSaved'));
};
function sameSys(a, b) { return a.g === b.g && JSON.stringify(a.cyc || null) === JSON.stringify(b.cyc || null); }
