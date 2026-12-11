import { readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const STORE_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), 'handover.json');
const CATEGORIES = [
  'verifiedFacts',
  'outdatedOrFalseClaims',
  'workcellChanges',
  'codeMap',
  'nextActions',
];

export const BLACK_BOX_STATUS = {
  implemented: true,
  message: 'Persistent handover is stored in candidate/black-box/handover.json.',
};

async function readStore() {
  return JSON.parse(await readFile(STORE_PATH, 'utf8'));
}

async function writeStore(store) {
  const temporaryPath = `${STORE_PATH}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(store, null, 2)}\n`, 'utf8');
  await rename(temporaryPath, STORE_PATH);
}

function flattenEntries(store) {
  return CATEGORIES.flatMap((category) =>
    (store[category] ?? []).map((entry) => ({ ...entry, category })),
  );
}

export async function saveEntry(entry) {
  if (
    !entry ||
    typeof entry !== 'object' ||
    !CATEGORIES.includes(entry.category) ||
    typeof entry.id !== 'string' ||
    typeof entry.summary !== 'string'
  ) {
    return {
      ok: false,
      code: 'INVALID_ENTRY',
      message: 'Entry requires a valid category, string id, and string summary.',
    };
  }

  const store = await readStore();
  const entries = store[entry.category] ?? [];
  const existingIndex = entries.findIndex((item) => item.id === entry.id);
  if (existingIndex < 0) entries.push(entry);
  else entries[existingIndex] = entry;
  store[entry.category] = entries;
  await writeStore(store);

  return { ok: true, entry: { ...entry, category: entry.category } };
}

export async function listEntries(options = {}) {
  const store = await readStore();
  const entries = flattenEntries(store);
  const filtered = options.category
    ? entries.filter((entry) => entry.category === options.category)
    : entries;
  return { ok: true, entries: filtered };
}

export async function queryEntries(query = {}) {
  const store = await readStore();
  const entries = flattenEntries(store);
  const text = typeof query === 'string' ? query : query.text ?? query.query ?? '';
  const terms = text.toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = entries.filter((entry) => {
    if (query.category && entry.category !== query.category) return false;
    if (query.file && !JSON.stringify(entry).toLowerCase().includes(query.file.toLowerCase())) return false;
    if (query.scenario && !JSON.stringify(entry).toLowerCase().includes(query.scenario.toLowerCase())) return false;
    const searchable = JSON.stringify(entry).toLowerCase();
    return terms.every((term) => searchable.includes(term));
  });
  return { ok: true, entries: filtered };
}

export async function exportHandover() {
  const store = await readStore();
  const sections = [
    ['Verified facts', store.verifiedFacts],
    ['Outdated or false claims', store.outdatedOrFalseClaims],
    ['Workcell changes', store.workcellChanges],
    ['Code map', store.codeMap],
    ['Next actions', store.nextActions],
  ];
  const summary = [
    `# ${store.title}`,
    '',
    `Last reviewed: ${store.lastReviewed}`,
    '',
    ...sections.flatMap(([heading, entries]) => [
      `## ${heading}`,
      ...(entries ?? []).flatMap((entry) => [
        `- **${entry.id}: ${entry.summary}**`,
        ...(entry.details ? [`  ${entry.details}`] : []),
        ...(entry.citations?.length ? [`  Sources: ${entry.citations.join('; ')}`] : []),
      ]),
      '',
    ]),
  ].join('\n');

  return { ok: true, summary };
}
