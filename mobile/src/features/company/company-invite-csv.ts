export type ParsedCompanyInviteCsv = {
  emails: string[];
  invalidEmails: string[];
};

export function parseCompanyInviteCsv(raw: string): ParsedCompanyInviteCsv {
  const rows = raw
    .split(/\r?\n/)
    .map((row) => row.trim())
    .filter(Boolean);
  if (rows.length === 0) {
    return {
      emails: [],
      invalidEmails: [],
    };
  }

  const headerCells = parseCsvRow(rows[0]).map((cell) =>
    cell.trim().toLowerCase(),
  );
  const emailColumnIndex = headerCells.indexOf("email");
  const dataRows = emailColumnIndex >= 0 ? rows.slice(1) : rows;

  const emails: string[] = [];
  const invalidEmails: string[] = [];

  for (const row of dataRows) {
    const cells = parseCsvRow(row);
    const email =
      emailColumnIndex >= 0
        ? (cells[emailColumnIndex] ?? "").trim().toLowerCase()
        : (cells[0] ?? "").trim().toLowerCase();
    if (!email) {
      continue;
    }
    if (!isValidEmailAddress(email)) {
      invalidEmails.push(email);
      continue;
    }
    emails.push(email);
  }

  return {
    emails: [...new Set(emails)],
    invalidEmails: [...new Set(invalidEmails)],
  };
}

function parseCsvRow(row: string) {
  const cells: string[] = [];
  let current = "";
  let insideQuotes = false;

  for (let index = 0; index < row.length; index += 1) {
    const character = row[index];
    const nextCharacter = row[index + 1];

    if (character === '"') {
      if (insideQuotes && nextCharacter === '"') {
        current += '"';
        index += 1;
        continue;
      }
      insideQuotes = !insideQuotes;
      continue;
    }

    if (character === "," && !insideQuotes) {
      cells.push(current);
      current = "";
      continue;
    }

    current += character;
  }

  cells.push(current);
  return cells;
}

function isValidEmailAddress(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
