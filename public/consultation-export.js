const headers = ["Fecha", "N.º pesada", "Empresa", "Turno", "Persona", "Cédula", "Libras netas"];

export async function downloadConsultation(format, report) {
  const { from, to, creator, generated, rows, summary, grouping, person, weighing = "Todas las pesadas" } = report;
  const filename = `pesadas-${from}-${to}`;
  const metadata = [
    ["Generado por", creator],
    ["Fecha y hora (Ecuador)", generated],
    ["Desde", from],
    ["Hasta", to],
    ["Pesada", weighing],
    ["Persona", person || "Todas"],
    ["Agrupación", grouping]
  ];
  const summaryHeaders = ["Periodo", "Persona", "Cédula", "Pesajes", "Libras netas"];
  if (format === "xlsx") {
    const { utils, writeFileXLSX } = await import("https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs");
    const book = utils.book_new();
    const detail = utils.aoa_to_sheet([headers, ...rows]);
    detail["!cols"] = [13, 12, 22, 12, 30, 17, 15].map((wch) => ({ wch }));
    const totals = utils.aoa_to_sheet([summaryHeaders, ...summary]);
    totals["!cols"] = [27, 30, 17, 12, 15].map((wch) => ({ wch }));
    const info = utils.aoa_to_sheet(metadata);
    info["!cols"] = [{ wch: 25 }, { wch: 48 }];
    utils.book_append_sheet(book, totals, "Totales");
    utils.book_append_sheet(book, detail, "Pesajes");
    utils.book_append_sheet(book, info, "Datos del informe");
    writeFileXLSX(book, filename + ".xlsx");
    return;
  }
  const [{ jsPDF }, { autoTable }, logo] = await Promise.all([
    import("https://esm.sh/jspdf@4.2.1"),
    import("https://esm.sh/jspdf-autotable@5.0.7"),
    loadLogo()
  ]);
  const pdf = new jsPDF({ orientation: "landscape" });
  pdf.setProperties({ title: "Fabimar · Reporte de pesadas", author: creator });
  const numericText = new Intl.NumberFormat("es-EC", { maximumFractionDigits: 2 });
  const displayRows = (items) => items.map((row) => [...row.slice(0, -1), numericText.format(row.at(-1))]);
  const pageHeader = () => {
    pdf.addImage(logo, "PNG", 14, 8, 21, 21);
    pdf.setTextColor(27, 45, 72);
    pdf.setFontSize(17);
    pdf.text("Fabimar · Reporte de pesadas", 40, 15);
    pdf.setFontSize(9);
    pdf.text(`${from} a ${to}  |  ${grouping}  |  ${weighing}`, 40, 21);
    pdf.text(`Generado por ${creator} · ${generated} (Ecuador)`, 40, 26);
  };
  const options = { margin: { top: 34 }, headStyles: { fillColor: [27, 45, 72] }, styles: { fontSize: 9 } };
  autoTable(pdf, { ...options, head: [summaryHeaders], body: displayRows(summary) });
  pdf.addPage();
  autoTable(pdf, { ...options, head: [headers], body: displayRows(rows) });
  for (let page = 1; page <= pdf.getNumberOfPages(); page += 1) {
    pdf.setPage(page);
    pageHeader();
  }
  pdf.save(filename + ".pdf");
}

async function loadLogo() {
  const image = new Image();
  image.src = "/assets/fabimar-logo.webp";
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 192;
  canvas.height = 192;
  canvas.getContext("2d").drawImage(image, 0, 0, 192, 192);
  return canvas.toDataURL("image/png");
}

export async function downloadPayments(format, report, money, pounds) {
  const { rows, totals, rate, date, selection, creator } = report;
  const filename = `pagos-fabimar-${date}`;
  const columns = ["PERSONA", "ID", "LIBRAS NETAS", "TARIFA", "A PAGAR"];
  const entries = rows.map(({ name, id, weight, due }) => [name, id, weight, rate, due]);
  const allRows = [...entries, ["Total", "", totals[0], rate, totals[1]]];
  const generated = new Date().toLocaleString("es-EC", { timeZone: "America/Guayaquil" });
  if (format === "xlsx") {
    const { utils, writeFileXLSX } = await import("https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs");
    const workbook = utils.book_new();
    const data = allRows.map(([name, id, weight, ...amounts]) => [name, id, weight, ...amounts.map((cents) => cents == null ? null : cents / 100)]);
    const sheet = utils.aoa_to_sheet([columns, ...data]);
    sheet["!cols"] = [32, 28, 16, 16, 18].map((wch) => ({ wch }));
    for (let row = 1; row <= data.length; row += 1) {
      for (let column = 3; column <= 4; column += 1) {
        const cell = sheet[utils.encode_cell({ r: row, c: column })];
        if (cell) cell.z = '"$ " #,##0.00';
      }
    }
    utils.book_append_sheet(workbook, sheet, "Pagos");
    writeFileXLSX(workbook, filename + ".xlsx");
    return;
  }
  const [{ jsPDF }, { autoTable }, logo] = await Promise.all([
    import("https://esm.sh/jspdf@4.2.1"),
    import("https://esm.sh/jspdf-autotable@5.0.7"),
    loadLogo()
  ]);
  const pdf = new jsPDF({ orientation: "landscape" });
  pdf.setProperties({ title: "Fabimar · Pagos de la jornada", author: creator });
  autoTable(pdf, {
    margin: { top: 36 },
    head: [columns],
    body: allRows.map(([name, id, weight, rowRate, due]) => [name, id, pounds(weight), money(rowRate), money(due)]),
    headStyles: { fillColor: [27, 45, 72] },
    didDrawPage() {
      pdf.addImage(logo, "PNG", 14, 8, 21, 21);
      pdf.setFontSize(16);
      pdf.text("Fabimar · Pagos de la jornada", 40, 15);
      pdf.setFontSize(9);
      pdf.text(`${date} | ${selection} | ${money(rate)} por libra`, 40, 22);
      pdf.text(`Generado por ${creator} · ${generated} (Ecuador)`, 40, 28);
    }
  });
  pdf.save(filename + ".pdf");
}

export async function downloadWeighingSessionsPdf({ from, to, sessions, entriesBySession, creator, dateLabel }) {
  if (!sessions.length) return;
  const [{ jsPDF }, { autoTable }, logo] = await Promise.all([
    import("https://esm.sh/jspdf@4.2.1"),
    import("https://esm.sh/jspdf-autotable@5.0.7"),
    loadLogo()
  ]);
  const pdf = new jsPDF({ orientation: "landscape" });
  const generated = new Date().toLocaleString("es-EC", { timeZone: "America/Guayaquil" });
  const numeric = new Intl.NumberFormat("es-EC", { maximumFractionDigits: 2 });
  const sessionNumber = (session) => String(session.numero || 0).padStart(4, "0");
  const statusName = (session) => session.status === "closed" ? "Cerrada" : session.status === "void" ? "Anulada" : "Abierta";
  const summarize = (session) => {
    const entries = entriesBySession.get(session.id) || [];
    const people = new Map();
    for (const entry of entries) {
      const id = entry.employeeId || entry.cedula || `${entry.nombres || ""} ${entry.apellidos || ""}`;
      const row = people.get(id) || {
        name: [entry.nombres, entry.apellidos].filter(Boolean).join(" ").trim() || "Sin nombre",
        cedula: entry.cedula || "—", count: 0, crates: 0, gross: 0, tare: 0, net: 0
      };
      row.count += 1;
      row.crates += Number(entry.crateCount) || 0;
      row.gross += Number(entry.grossLb) || 0;
      row.tare += Number(entry.tareLb) || 0;
      row.net += Number(entry.netLb) || 0;
      people.set(id, row);
    }
    const rows = [...people.values()].sort((a, b) => a.name.localeCompare(b.name, "es"));
    return { entries, rows, net: rows.reduce((sum, row) => sum + row.net, 0) };
  };
  const summaries = new Map(sessions.map((session) => [session.id, summarize(session)]));
  const drawHeader = (section) => {
    pdf.addImage(logo, "PNG", 14, 8, 19, 19);
    pdf.setTextColor(27, 45, 72);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(16);
    pdf.text("Fabimar · Reporte de pesadas", 39, 15);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.text(section, 39, 21);
    pdf.text(`Período: ${dateLabel(from)} a ${dateLabel(to)} · Generado por ${creator} · ${generated} (Ecuador)`, 39, 27);
  };
  const common = { margin: { top: 34, left: 12, right: 12 }, headStyles: { fillColor: [27, 45, 72] }, styles: { fontSize: 8, cellPadding: 2.3 }, theme: "grid" };
  const overview = sessions.map((session) => {
    const data = summaries.get(session.id);
    return [
      `N.º ${sessionNumber(session)}`, dateLabel(session.fecha), session.companyName || session.companyId || "—",
      session.turno || "—", statusName(session), String(data.rows.length), String(data.entries.length), numeric.format(data.net)
    ];
  });
  if (sessions.length > 1) {
    autoTable(pdf, {
      ...common,
      head: [["PESADA", "FECHA", "EMPRESA", "TURNO", "ESTADO", "PERSONAS", "PESAJES", "LIBRAS NETAS"]],
      body: overview,
      columnStyles: { 0: { cellWidth: 24 }, 1: { cellWidth: 24 }, 2: { cellWidth: 38 }, 3: { cellWidth: 22 }, 4: { cellWidth: 22 }, 5: { cellWidth: 20 }, 6: { cellWidth: 18 }, 7: { cellWidth: 27 } },
      didDrawPage: () => drawHeader("Resumen del período seleccionado")
    });
  }
  for (const [index, session] of sessions.entries()) {
    if (index > 0 || sessions.length > 1) pdf.addPage();
    const data = summaries.get(session.id);
    const section = `Pesada N.º ${sessionNumber(session)} · ${dateLabel(session.fecha)} · ${session.companyName || session.companyId || "Empresa"} · Turno ${session.turno || "—"} · ${statusName(session)}`;
    const rows = data.rows.map((row) => [row.name, row.cedula, row.count, row.crates, numeric.format(row.gross), numeric.format(row.tare), numeric.format(row.net)]);
    if (!rows.length) rows.push([{ content: "Esta pesada todavía no tiene pesajes registrados.", colSpan: 7, styles: { halign: "center", textColor: [100, 110, 120] } }]);
    autoTable(pdf, {
      ...common,
      head: [["PERSONA", "CÉDULA", "PESAJES", "GAVETAS", "BRUTO (lb)", "TARA (lb)", "NETO (lb)"]],
      body: rows,
      columnStyles: { 0: { cellWidth: 58 }, 1: { cellWidth: 34 }, 2: { cellWidth: 20 }, 3: { cellWidth: 20 }, 4: { cellWidth: 28 }, 5: { cellWidth: 26 }, 6: { cellWidth: 28 } },
      didDrawPage: () => drawHeader(section)
    });
  }
  const period = from === to ? from : `${from}-${to}`;
  const filename = sessions.length === 1
    ? `pesada-fabimar-${sessionNumber(sessions[0])}-${sessions[0].fecha}`
    : `pesadas-fabimar-${period}`;
  pdf.setProperties({ title: "Fabimar · Reporte de pesadas", author: creator, subject: `${dateLabel(from)} a ${dateLabel(to)}` });
  pdf.save(filename + ".pdf");
}

export async function downloadCredential({ id, name, qr }) {
  const [{ jsPDF }, logo] = await Promise.all([
    import("https://esm.sh/jspdf@4.2.1"),
    loadLogo()
  ]);
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const width = 85.6;
  const height = 54;
  const x = (pdf.internal.pageSize.getWidth() - width) / 2;
  const y = 32;
  pdf.setProperties({ title: "Fabimar · Credencial del personal" });

  pdf.setFillColor(249, 246, 238);
  pdf.rect(x, y, width, height, "F");
  pdf.setFillColor(27, 45, 72);
  pdf.rect(x, y, width, 14, "F");
  pdf.setFillColor(198, 162, 97);
  pdf.rect(x, y + 14, width, 0.8, "F");
  pdf.addImage(logo, "PNG", x + 4, y + 2, 10, 10);
  pdf.setFont("helvetica", "bold");
  pdf.setTextColor(255, 255, 255);
  pdf.setFontSize(12);
  pdf.text("FABIMAR", x + 16, y + 6);
  pdf.setTextColor(242, 217, 164);
  pdf.setFontSize(6.8);
  pdf.text("CREDENCIAL DE PERSONAL", x + 16, y + 10.4);

  pdf.setTextColor(27, 45, 72);
  let size = 12.5;
  pdf.setFontSize(size);
  let lines = pdf.splitTextToSize(name, 43);
  while (lines.length > 5 && size > 7) {
    size -= 0.5;
    pdf.setFontSize(size);
    lines = pdf.splitTextToSize(name, 43);
  }
  pdf.text(lines, x + 4, y + 21, { lineHeightFactor: 1.08 });
  pdf.setFontSize(6);
  pdf.text("ID DE PERSONAL", x + 4, y + 46);
  pdf.setFont("courier", "normal");
  pdf.setFontSize(7);
  pdf.text(id, x + 4, y + 50);

  const side = 32;
  const grid = qr.getModuleCount();
  const unit = side / (grid + 8);
  const qrX = x + width - side - 4;
  const qrY = y + 18;
  pdf.setFillColor(255, 255, 255);
  pdf.rect(qrX, qrY, side, side, "F");
  pdf.setFillColor(0, 0, 0);
  for (let row = 0; row < grid; row += 1) {
    for (let column = 0; column < grid; column += 1) {
      if (qr.isDark(row, column)) pdf.rect(qrX + (column + 4) * unit, qrY + (row + 4) * unit, unit, unit, "F");
    }
  }

  pdf.setDrawColor(130);
  pdf.setLineWidth(0.18);
  for (const [cornerX, dirX] of [[x, -1], [x + width, 1]]) {
    for (const [cornerY, dirY] of [[y, -1], [y + height, 1]]) {
      pdf.line(cornerX + dirX, cornerY, cornerX + 4 * dirX, cornerY);
      pdf.line(cornerX, cornerY + dirY, cornerX, cornerY + 4 * dirY);
    }
  }
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(75);
  pdf.text("Imprime al 100 % (tamaño real) y recorta por las marcas.", x + width / 2, y + height + 12, { align: "center" });
  pdf.save(`credencial-fabimar-${id}.pdf`);
}

