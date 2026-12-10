#!/usr/bin/env node
// Rebuild draft-sdr.xlsx and draft-sdr.md from a draft-sdr.json that a person (or the plugin's assistant) has edited,
// for example after filling in the Name column. Usage: node draft-xlsx.mjs <draft-sdr.json> [out folder]
import fs from 'node:fs';
import path from 'node:path';
import { draftWorkbook, draftMarkdown } from './lib/draft-report.mjs';

const file = process.argv[2];
if (!file) { console.log('Usage: node draft-xlsx.mjs <draft-sdr.json> [out folder]'); process.exit(2); }
const d = JSON.parse(fs.readFileSync(file, 'utf8'));
if (!Array.isArray(d.variables) || !d.stats) { console.error('Error: this is not a draft SDR written by cli.mjs --draft.'); process.exit(2); }
const out = path.resolve(process.argv[3] || path.dirname(file));
fs.writeFileSync(path.join(out, 'draft-sdr.xlsx'), draftWorkbook(d));
fs.writeFileSync(path.join(out, 'draft-sdr.md'), draftMarkdown(d));
console.log(`Wrote draft-sdr.xlsx and draft-sdr.md to ${out}`);
