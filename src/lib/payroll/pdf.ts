import type { PayrollReport } from "./report";

const width = 842;
const height = 595;
const margin = 31;
const tableWidth = width - margin * 2;
const number = new Intl.NumberFormat("id-ID");
const dateFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "full", timeZone: "UTC" });

function literal(value: string): string {
  return [...value.normalize("NFC")].map((letter) => {
    const code = letter.charCodeAt(0);
    if (code >= 32 && code <= 126) return /[()\\]/.test(letter) ? `\\${letter}` : letter;
    if (code >= 160 && code <= 255) return `\\${code.toString(8)}`;
    return letter.normalize("NFKD").replace(/[^a-zA-Z0-9]/g, "") || "?";
  }).join("");
}

function text(value: string, x: number, y: number, size = 9, bold = false): string {
  return `BT /${bold ? "F2" : "F1"} ${size} Tf 0.1 0.16 0.24 rg 1 0 0 1 ${x} ${y} Tm (${literal(value)}) Tj ET\n`;
}

function background(x: number, y: number, w: number, h: number, color: string): string {
  return `${color} rg ${x} ${y} ${w} ${h} re f\n`;
}

function fullDate(date: string): string {
  return dateFormat.format(new Date(date));
}

function hours(seconds: number): string {
  const minutes = Math.floor(seconds / 60) % 60;
  const remainingSeconds = seconds % 60;
  return [
    `${Math.floor(seconds / 3600)} jam`,
    minutes ? `${minutes} mnt` : "",
    remainingSeconds ? `${remainingSeconds} dtk` : "",
  ].filter(Boolean).join(" ");
}

function fit(value: string, columns: number): string[] {
  const letters = [...value];
  const lines: string[] = [];
  for (let i = 0; i < letters.length; i += columns) {
    lines.push(letters.slice(i, i + columns).join(""));
  }
  return lines.length ? lines : [""];
}

export function renderPayrollPdf(report: PayrollReport): Uint8Array {
  const pages: string[] = [];
  const finish = (content: string) => {
    pages.push(content + text(`Halaman ${pages.length + 1}`, width - 95, 23, 8));
  };
  const pageTitle = (title: string) =>
    background(margin, 512, tableWidth, 50, "0.9 0.94 0.97") +
    text(title, margin + 12, 540, 16, true) +
    text(`Periode ${fullDate(report.startDate)}${report.startDate === report.endDate ? "" : ` s.d. ${fullDate(report.endDate)}`}`, margin + 12, 522);
  const total = (value: bigint | number) => `Rp ${number.format(value)}`;
  const summaryColumns = [
    { label: "Tanggal", x: margin },
    { label: "Jadwal kerja", x: margin + 176 },
    { label: "Istirahat", x: margin + 286 },
    { label: "Tarif Tukang", x: margin + 520 },
    { label: "Tarif Buruh", x: margin + 650 },
  ];
  const summaryTop = 466;
  const summaryBottom = 48;
  const summaryHeader = (continued: boolean) =>
    pageTitle(continued ? "Payroll - jadwal dan tarif (lanjutan)" : "Payroll - jadwal dan tarif") +
    background(margin, summaryTop, tableWidth, 26, "0.86 0.92 0.95") +
    summaryColumns.map(({ label, x }) => text(label, x + 8, summaryTop + 10, 9, true)).join("");
  let summary = summaryHeader(false);
  let summaryY = summaryTop;
  for (const [index, day] of report.days.entries()) {
    const { rule } = day;
    const breaks = rule?.breaks ?? [];
    const pauseLines: string[] = [];
    for (let offset = 0; offset < breaks.length; offset += 3) {
      pauseLines.push(breaks.slice(offset, offset + 3)
        .map(({ startTime, endTime }) => `${startTime}-${endTime}`).join(", "));
    }
    if (!pauseLines.length) pauseLines.push("-");
    const values = [
      fullDate(day.date),
      rule ? `${rule.startTime}-${rule.endTime}` : "Libur",
      "",
      rule ? total(rule.wages.tukang) : "-",
      rule ? total(rule.wages.buruh) : "-",
    ];
    for (let offset = 0; offset < pauseLines.length;) {
      if (summaryY - 28 < summaryBottom) {
        finish(summary);
        summary = summaryHeader(true);
        summaryY = summaryTop;
      }
      const lineCount = Math.min(pauseLines.length - offset, 1 + Math.floor((summaryY - summaryBottom - 28) / 12));
      const rowHeight = 28 + (lineCount - 1) * 12;
      const rowBottom = summaryY - rowHeight;
      if (index % 2 === 0) summary += background(margin, rowBottom, tableWidth, rowHeight, "0.96 0.98 0.99");
      summary += background(margin, rowBottom, tableWidth, 0.5, "0.82 0.87 0.91");
      for (const [column, { x }] of summaryColumns.entries()) {
        if (column > 0) summary += background(x, rowBottom, 0.5, rowHeight, "0.82 0.87 0.91");
        if (column === 2) {
          pauseLines.slice(offset, offset + lineCount).forEach((line, lineIndex) => {
            summary += text(line, x + 8, summaryY - 17 - lineIndex * 12);
          });
        } else {
          summary += text(values[column], x + 8, summaryY - 17, 9, column === 0);
        }
      }
      summaryY = rowBottom;
      offset += lineCount;
    }
  }
  finish(summary);

  const nameWidth = 126;
  const totalWidth = 89;
  const dateWidth = (tableWidth - nameWidth - totalWidth) / report.days.length;
  const dateStart = margin + nameWidth;
  const totalStart = width - margin - totalWidth;
  const cellText = (value: string, x: number, y: number, cellWidth: number, size = 8, bold = false) =>
    text(value, x + 6, y, Math.min(size, (cellWidth - 12) / (value.length * 0.6)), bold);
  const pay = (time: number, wage: bigint, x: number, y: number, cellWidth: number) => {
    return cellText(hours(time), x, y, cellWidth, 8, true) +
      cellText(total(wage), x, y - 11, cellWidth);
  };
  for (const section of report.sections) {
    const title = section.type === "builder" ? "Tukang" : "Buruh";
    const header = (continued: boolean) => {
      let content = pageTitle(`${title}${continued ? " (lanjutan)" : ""}`);
      content += text("Jam masuk dan keluar mengikuti waktu lokal absensi. Durasi yang dibayar dan upah dicetak di bawahnya.", margin, 496, 8);
      content += background(margin, 445, tableWidth, 38, "0.86 0.92 0.95");
      content += cellText("Pekerja", margin, 466, nameWidth, 9, true);
      for (const [index, day] of report.days.entries()) {
        const x = dateStart + index * dateWidth;
        const [weekday, date] = fullDate(day.date).split(", ");
        content += cellText(`${weekday},`, x, 472, dateWidth, 8, true);
        content += cellText(date, x, 462, dateWidth, 8, true);
        if (!day.rule) content += cellText("Libur", x, 451, dateWidth, 7);
      }
      return content + cellText("Total periode", totalStart, 466, totalWidth, 9, true);
    };
    let content = header(false);
    let y = 433;
    if (!section.workers.length) content += text("Tidak ada data.", margin + 4, y);
    for (const [index, worker] of section.workers.entries()) {
      const lines = fit(worker.name, 23);
      const rowHeight = Math.max(54, lines.length * 10 + 8);
      if (y - rowHeight < 47) {
        finish(content);
        content = header(true);
        y = 433;
      }
      const rowBottom = y + 12 - rowHeight;
      if (index % 2 === 0) content += background(margin, rowBottom, tableWidth, rowHeight, "0.96 0.98 0.99");
      content += background(totalStart, rowBottom, totalWidth, rowHeight, "0.90 0.94 0.97");
      lines.forEach((line, lineIndex) => { content += cellText(line, margin, y - lineIndex * 10, nameWidth, 8, true); });
      for (const [dayIndex, day] of report.days.entries()) {
        const entry = worker.days[day.date];
        const x = dateStart + dayIndex * dateWidth;
        content += background(x, rowBottom, 0.5, rowHeight, "0.82 0.87 0.91");
        if (entry?.clockIn && entry.clockOut) {
          content += cellText(`Masuk ${entry.clockIn}`, x, y, dateWidth);
          content += cellText(`Keluar ${entry.clockOut}`, x, y - 11, dateWidth);
        } else {
          const status = !day.rule ? "Libur" : entry ? "Absen" : "-";
          content += cellText(status, x, y, dateWidth);
        }
        if (entry) content += pay(entry.payableSeconds, entry.wageRupiah, x, y - 22, dateWidth);
      }
      content += pay(worker.totalPayableSeconds, worker.totalWageRupiah, totalStart, y, totalWidth);
      y -= rowHeight;
    }
    const lastY = y - 12;
    content += text(`Subtotal ${title} | ${hours(section.totalPayableSeconds)} | ${total(section.totalWageRupiah)}`, margin, lastY, 10, true);
    finish(content);
  }

  // Streams contain only ASCII commands and escaped glyphs, so string lengths
  // equal their encoded byte counts as required by the PDF cross-reference table.
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(" ")}] >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>",
  ];
  for (const [index, page] of pages.entries()) {
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + index * 2} 0 R >>`,
      `<< /Length ${page.length} >>\nstream\n${page}endstream`,
    );
  }
  let source = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (const [index, object] of objects.entries()) {
    offsets.push(source.length);
    source += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const crossReference = source.length;
  source += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  source += offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  source += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${crossReference}\n%%EOF\n`;
  return new TextEncoder().encode(source);
}
