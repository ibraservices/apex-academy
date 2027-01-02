/**
 * Lightweight, zero-dependency CSV/Excel export helper with UTF-8 BOM for Arabic text.
 */

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';

  // Keep numeric values (including negative numbers) untouched
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }

  let str = String(value);

  // Neutralize potential spreadsheet formula injection on string values
  if (FORMULA_PREFIX_RE.test(str)) {
    str = "'" + str;
  }

  // RFC 4180 escaping for commas, quotes, or newlines
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }

  return str;
}

export function exportToCsv(
  filename: string,
  headers: string[],
  rows: (string | number | null | undefined)[][]
): void {
  const dateSuffix = new Date().toISOString().split('T')[0];
  const baseName = filename.replace(/\.csv$/i, '').trim() || 'export';
  const finalFilename = `${baseName}_${dateSuffix}.csv`;

  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(','))
  ];

  // Prepend UTF-8 BOM so Microsoft Excel on Windows opens Arabic text cleanly
  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = finalFilename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  URL.revokeObjectURL(url);
}
