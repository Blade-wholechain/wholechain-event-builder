function getTableCells(line: string): string[] {
  return line
    .split("|")
    .map((cell) => cell.trim())
    .filter((cell) => cell.length > 0);
}

function isTableRow(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("```")) {
    return false;
  }
  return getTableCells(trimmed).length >= 3;
}

function isSeparatorRow(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.startsWith("|")) {
    return false;
  }

  const cells = trimmed
    .split("|")
    .slice(1, -1)
    .map((cell) => cell.trim());

  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function normalizeTableRow(line: string): string {
  let trimmed = line.trim();
  if (!trimmed.startsWith("|")) {
    trimmed = `| ${trimmed}`;
  }
  if (!trimmed.endsWith("|")) {
    trimmed = `${trimmed} |`;
  }

  const cells = trimmed
    .split("|")
    .slice(1, -1)
    .map((cell) => cell.trim());

  return `| ${cells.join(" | ")} |`;
}

function splitMergedHeaderAndSeparator(line: string): string[] {
  const match = line.trim().match(/^(\|.+\|)\s+(\|[\s\-:|]+\|)$/);
  if (match) {
    return [normalizeTableRow(match[1]), normalizeTableRow(match[2])];
  }
  return [normalizeTableRow(line)];
}

function buildSeparator(columnCount: number): string {
  return `| ${Array(columnCount).fill("---").join(" | ")} |`;
}

function processTableBlock(rows: string[]): string[] {
  const expandedRows = rows.flatMap(splitMergedHeaderAndSeparator);
  const contentRows = expandedRows.filter((row) => !isSeparatorRow(row));

  if (contentRows.length === 0) {
    return expandedRows;
  }

  const header = contentRows[0];
  const body = contentRows.slice(1);
  const columnCount = header.split("|").slice(1, -1).length;

  if (columnCount === 0) {
    return expandedRows;
  }

  const hasSeparator = expandedRows.some(isSeparatorRow);
  if (hasSeparator) {
    return expandedRows.map(normalizeTableRow);
  }

  return [header, buildSeparator(columnCount), ...body];
}

/**
 * Fixes common Claude markdown table issues so remark-gfm can render them:
 * - Header and separator merged on one line
 * - Missing separator row after header
 * - Inconsistent pipe spacing
 */
export function normalizeMarkdownTables(content: string): string {
  const lines = content.split("\n");
  const output: string[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];

    if (!isTableRow(line)) {
      output.push(line);
      index += 1;
      continue;
    }

    const block: string[] = [];
    while (index < lines.length && isTableRow(lines[index])) {
      block.push(lines[index]);
      index += 1;
    }

    output.push(...processTableBlock(block));
  }

  return output.join("\n");
}
