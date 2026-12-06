function toCsvBuffer(headers, rows) {
  const escapeCell = (value) => {
    if (value === null || value === undefined) return '""';
    let text = String(value);
    // Prevent spreadsheet formula execution for untrusted text cells.
    if (typeof value !== 'number' && /^[=+@\-\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  };

  const lines = [headers.map(escapeCell).join(','), ...rows.map((row) => row.map(escapeCell).join(','))];
  return Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(lines.join('\r\n'), 'utf8')]);
}

module.exports = { toCsvBuffer };
