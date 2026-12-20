/* Liest die Excel-Datei (Spalten: A Datum, B Text, C Einnahme, D-E Einnahme-Kategorie, F Ausgaben, G-K Ausgaben-Kategorie) */
(function (root) {
  const DEFAULT_CATS = [
    { key: 'e1', type: 'in', name: 'Einkommen + Elterngeld', color: '#1F8A5B' },
    { key: 'e2', type: 'in', name: 'Sonstiges', color: '#6FB58F' },
    { key: 'a1', type: 'out', name: 'Miete + Verpflegung + Medien + Lebenserhaltung', color: '#3B6EA5' },
    { key: 'a2', type: 'out', name: 'Investitionen', color: '#7A5BA8' },
    { key: 'a3', type: 'out', name: 'Fortgehen, Essen, Alkohol & Zigaretten', color: '#C2512D' },
    { key: 'a4', type: 'out', name: 'Urlaub & Ausflüge', color: '#D49A2A' },
    { key: 'a5', type: 'out', name: 'Sonstiges', color: '#8A948F' }
  ];
  const p = n => String(n).padStart(2, '0');
  function toISO(v) {
    if (v == null || v === '') return null;
    if (v instanceof Date) return v.getFullYear() + '-' + p(v.getMonth() + 1) + '-' + p(v.getDate());
    if (typeof v === 'number') return new Date(Math.floor(v - 25569) * 86400000).toISOString().slice(0, 10);
    const m = String(v).trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/);
    if (!m) return null;
    let y = +m[3]; if (y < 100) y += 2000;
    return y + '-' + p(m[2]) + '-' + p(m[1]);
  }
  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? Math.round(v * 100) / 100 : 0;
    if (typeof v === 'string' && v.trim() !== '') { const n = +v.replace(',', '.'); return isFinite(n) ? Math.round(n * 100) / 100 : 0; }
    return 0;
  }
  const has = v => v != null && v !== '';
  function parseWorkbook(XLSX, wb) {
    const entries = [], sheets = {};
    wb.SheetNames.forEach(name => {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null });
      let n = 0;
      rows.slice(1).forEach(r => {
        const date = toISO(r[0]); if (!date) return;
        const text = String(r[1] == null ? '' : r[1]).trim();
        const c = num(r[2]), f = num(r[5]);
        if (c) { entries.push({ date, text, type: 'in', amount: c, cat: has(r[3]) ? 'e1' : 'e2' }); n++; }
        if (f) {
          let i = 6; while (i < 11 && !has(r[i])) i++;
          entries.push({ date, text, type: 'out', amount: f, cat: 'a' + (i < 11 ? i - 5 : 5) }); n++;
        }
      });
      if (n) sheets[name] = n;
    });
    return { entries, sheets };
  }
  const api = { DEFAULT_CATS, parseWorkbook, toISO };
  if (typeof module !== 'undefined') module.exports = api; else root.EAX = api;
})(this);
