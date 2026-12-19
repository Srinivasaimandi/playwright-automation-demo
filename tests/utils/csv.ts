import type { NewUserData } from '../data/users.ts';

/**
 * Parses CSV text into records keyed by the header row. Handles quoted cells, doubled quotes and
 * CRLF line endings, which the app's export uses.
 */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  const [header = [], ...records] = rows;
  return records.map((cells) => Object.fromEntries(header.map((name, i) => [name, cells[i]])));
}

/** The header row of the app's CSV export. */
export const exportColumns = [
  'id',
  'name',
  'email',
  'username',
  'role',
  'country',
  'status',
  'skills',
  'dateOfBirth',
  'experience',
  'bio',
] as const;

/** Builds an import file with the four required columns, one row per user. */
export function buildImportCsv(users: readonly NewUserData[]): string {
  const lines = ['name,email,username,password'];
  for (const user of users) {
    lines.push([user.name, user.email, user.username, user.password].join(','));
  }
  return `${lines.join('\n')}\n`;
}
