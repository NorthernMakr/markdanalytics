// Load an SDR (this repo's JSON, or an Excel workbook) into one list of rules.
import fs from 'node:fs';
import path from 'node:path';
import { parseCheckText, expandRow, normaliseStatus, splitNames } from './rules.mjs';
import { importDep, INSTALL_HINT } from './deps.mjs';

export function loadSdrJson(obj, lang = 'en') {
  const rows = (obj.variables || []).map((v, i) => ({
    names: splitNames(v.adobe),
    status: v.status,
    name: pick(v.name, lang),
    dl: v.dl,
    example: v.example,
    expiry: v.expiry,
    setOn: pick(v.setOn, lang),
    check: v.check || null,
    sheetRow: i + 1,
  }));
  return finish(rows, { format: 'json', version: obj.version, updated: obj.updated });
}

const pick = (o, lang) => (o && typeof o === 'object' ? o[lang] || o.en || '' : o || '');

// Header names we recognise, lower-case; first match wins. Extra columns are ignored.
const HEADERS = {
  variable: ['variable', 'variable id', 'variable name', 'slot', 'adobe', 'adobe variable', 'eVar/prop'],
  name: ['name', 'friendly name', 'variable label', 'description', 'label'],
  dl: ['data layer source', 'data layer', 'source', 'data layer key', 'data layer element', 'dl'],
  example: ['example', 'example value', 'sample', 'sample value'],
  expiry: ['expiry', 'expires', 'expiration'],
  setOn: ['set on', 'send on', 'sent on', 'trigger', 'when'],
  ga4: ['ga4', 'ga4 equivalent', 'ga4 parameter'],
  status: ['status', 'state'],
  check: ['check rule', 'check', 'check rules', 'qa rule'],
};

export async function loadSdrXlsx(file, sheetName = 'SDR') {
  const mod = await importDep('read-excel-file/node', 'read-excel-file was not found, so an .xlsx SDR cannot be read. ' + INSTALL_HINT);
  const readSheet = mod.readSheet;
  let rows;
  try { rows = await readSheet(file, sheetName); }
  catch (e) {
    throw new Error(`Could not read sheet "${sheetName}" from ${file}: ${e.message}. Use --sheet <name> to pick the sheet that holds the SDR.`);
  }
  return fromTable(rows, { format: 'xlsx', sheet: sheetName });
}

export function fromTable(rows, meta = {}) {
  if (!rows.length) throw new Error('The SDR sheet is empty.');
  const norm = (s) => String(s ?? '').trim().toLowerCase();
  const head = rows[0].map(norm);
  const col = {};
  for (const [key, names] of Object.entries(HEADERS)) {
    const i = head.findIndex((h) => names.map((n) => n.toLowerCase()).includes(h));
    if (i >= 0) col[key] = i;
  }
  if (col.variable === undefined) throw new Error(`No "Variable" column found. Header row was: ${rows[0].join(' | ')}`);
  if (col.status === undefined) meta.noStatusColumn = true;
  const get = (r, k) => (col[k] === undefined || r[col[k]] === null || r[col[k]] === undefined ? '' : String(r[col[k]]));
  const out = [];
  rows.slice(1).forEach((r, i) => {
    const names = splitNames(get(r, 'variable'));
    if (!names.length) return;
    out.push({
      names, status: get(r, 'status'), name: get(r, 'name'), dl: get(r, 'dl'), example: get(r, 'example'),
      expiry: get(r, 'expiry'), setOn: get(r, 'setOn'),
      check: get(r, 'check') ? parseCheckText(get(r, 'check')) : null,
      sheetRow: i + 2,
    });
  });
  return finish(out, meta);
}

function finish(rows, meta) {
  const rules = rows.flatMap(expandRow);
  return { meta, rules, rowCount: rows.length };
}

export async function loadSdr(file, opts = {}) {
  const ext = path.extname(file).toLowerCase();
  if (ext === '.json') return loadSdrJson(JSON.parse(fs.readFileSync(file, 'utf8')), opts.lang || 'en');
  if (ext === '.xlsx') return loadSdrXlsx(file, opts.sheet || 'SDR');
  throw new Error(`Unsupported SDR file type "${ext}". Use .json (this repo's format) or .xlsx. Other layouts: ask the sdr-auditor agent to convert them first (see AGENT.md).`);
}
export { normaliseStatus };
