export type ExcelCellValue = string | number | boolean | null | undefined;

export interface ExcelColumn {
  header: string;
  align?: "left" | "center" | "right";
  type?: "text" | "number" | "currency";
  minWidth?: number;
  maxWidth?: number;
}

export interface ExportStyledExcelOptions {
  filename: string;
  sheetName: string;
  title: string;
  subtitle?: string;
  columns: ExcelColumn[];
  rows: ExcelCellValue[][];
  summaryRow?: ExcelCellValue[];
  statusColumnIndexes?: number[];
}

function sanitizeSheetName(name: string): string {
  const cleaned = name.replace(/[:\\/?*\[\]]/g, " ").trim();
  return (cleaned || "Sheet1").slice(0, 31);
}

function getStatusColors(
  raw: string
): { bg: string; fg: string } | null {
  const v = raw.trim().toLowerCase();
  if (!v || v === "-") return null;
  if (
    v.includes("dupe") ||
    v.includes("duplicate") ||
    v.includes("mismatch") ||
    v.includes("reject") ||
    v.includes("unreadable") ||
    v.includes("flag") ||
    v === "hidden" ||
    v === "no"
  ) {
    return { bg: "FFFEE2E2", fg: "FF991B1B" };
  }
  if (
    v.includes("rto") ||
    v.includes("cancel") ||
    v.includes("refund_pending")
  ) {
    return { bg: "FFFFEDD5", fg: "FF9A3412" };
  }
  if (
    v.includes("pending") ||
    v.includes("appeal") ||
    v.includes("review") ||
    v.includes("transit") ||
    v.includes("dispatch") ||
    v.includes("low")
  ) {
    return { bg: "FFFEF3C7", fg: "FF92400E" };
  }
  if (
    v === "ok" ||
    v.includes("match") ||
    v.includes("confirm") ||
    v.includes("paid") ||
    v.includes("refunded") ||
    v.includes("deliver") ||
    v.includes("complet") ||
    v.includes("active") ||
    v === "live" ||
    v === "yes"
  ) {
    return { bg: "FFDCFCE7", fg: "FF166534" };
  }
  return null;
}

function estimateColumnChars(
  columns: ExcelColumn[],
  rows: ExcelCellValue[][],
  summaryRow?: ExcelCellValue[]
): number[] {
  return columns.map((col, idx) => {
    const minChars = Math.max(10, Math.round((col.minWidth ?? 78) / 6.5));
    const maxChars = Math.min(44, Math.round((col.maxWidth ?? 250) / 6.5));
    let longest = col.header.length * 1.15;

    for (const r of rows) {
      const text = String(r[idx] ?? "");
      for (const line of text.split(/\r?\n/)) {
        const len = col.type === "currency" ? line.length + 4 : line.length;
        if (len > longest) longest = len;
      }
    }
    if (summaryRow) {
      const sText = String(summaryRow[idx] ?? "");
      const len = col.type === "currency" ? sText.length + 5 : sText.length + 2;
      if (len > longest) longest = len;
    }

    return Math.max(minChars, Math.min(maxChars, Math.ceil(longest + 3)));
  });
}

function estimateRowHeight(
  row: ExcelCellValue[],
  colChars: number[],
  minHeight = 22
): number {
  let maxLines = 1;
  for (let i = 0; i < colChars.length; i++) {
    const text = String(row[i] ?? "");
    if (!text) continue;
    const charsPerLine = Math.max(8, colChars[i] - 2);
    let lines = 0;
    for (const part of text.split(/\r?\n/)) {
      lines += Math.max(1, Math.ceil(part.length / charsPerLine));
    }
    if (lines > maxLines) maxLines = lines;
  }
  return Math.max(minHeight, maxLines * 14.5 + 8);
}

const THIN_BORDER = { style: "thin" as const, color: { argb: "FFD6CEDC" } };

async function generateAndDownloadXlsx({
  filename,
  sheetName,
  title,
  subtitle,
  columns,
  rows,
  summaryRow,
  statusColumnIndexes = [],
}: ExportStyledExcelOptions): Promise<void> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "LENKA STORES";
  wb.created = new Date();

  const safeSheet = sanitizeSheetName(sheetName);
  const colCount = Math.max(1, columns.length);
  const colChars = estimateColumnChars(columns, rows, summaryRow);
  const statusSet = new Set(statusColumnIndexes);
  const headerRowNum = subtitle ? 3 : 2;

  const ws = wb.addWorksheet(safeSheet, {
    views: [{ state: "frozen", ySplit: headerRowNum, showGridLines: true }],
    pageSetup: {
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: {
        left: 0.3,
        right: 0.3,
        top: 0.4,
        bottom: 0.4,
        header: 0.2,
        footer: 0.2,
      },
    },
  });

  // Set auto-fitted column widths
  ws.columns = colChars.map((w) => ({ width: w }));

  // Row 1: Title Banner
  ws.mergeCells(1, 1, 1, colCount);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = title;
  titleCell.font = {
    name: "Calibri",
    size: 13,
    bold: true,
    color: { argb: "FFFFFFFF" },
  };
  titleCell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF1A0A24" },
  };
  titleCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  titleCell.border = {
    top: { style: "thin", color: { argb: "FF1A0A24" } },
    left: { style: "thin", color: { argb: "FF1A0A24" } },
    right: { style: "thin", color: { argb: "FF1A0A24" } },
    bottom: { style: "thin", color: { argb: "FF1A0A24" } },
  };
  ws.getRow(1).height = 30;

  // Row 2: Subtitle Metadata
  if (subtitle) {
    ws.mergeCells(2, 1, 2, colCount);
    const subCell = ws.getCell(2, 1);
    subCell.value = subtitle;
    subCell.font = {
      name: "Calibri",
      size: 9,
      color: { argb: "FF4A3A57" },
    };
    subCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFF3EDF7" },
    };
    subCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    subCell.border = {
      top: THIN_BORDER,
      left: THIN_BORDER,
      right: THIN_BORDER,
      bottom: { style: "thin", color: { argb: "FF472847" } },
    };
    ws.getRow(2).height = 20;
  }

  // Header Row
  const headerRow = ws.getRow(headerRowNum);
  headerRow.height = 28;
  columns.forEach((col, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = col.header;
    cell.font = {
      name: "Calibri",
      size: 10,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF2B0B3D" },
    };
    cell.alignment = {
      vertical: "middle",
      horizontal: col.align ?? "left",
      wrapText: true,
    };
    cell.border = {
      top: { style: "thin", color: { argb: "FF472847" } },
      left: { style: "thin", color: { argb: "FF472847" } },
      right: { style: "thin", color: { argb: "FF472847" } },
      bottom: { style: "medium", color: { argb: "FFF5B731" } },
    };
  });

  // Data Rows
  rows.forEach((rowData, rIdx) => {
    const rowNum = headerRowNum + 1 + rIdx;
    const row = ws.getRow(rowNum);
    row.height = estimateRowHeight(rowData, colChars);
    const zebraBg = rIdx % 2 === 0 ? "FFFFFFFF" : "FFF8F6FA";

    columns.forEach((col, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      const raw = rowData[cIdx];
      const asText = String(raw ?? "").trim();

      const isNumeric =
        (col.type === "currency" || col.type === "number") &&
        raw !== null &&
        raw !== undefined &&
        raw !== "" &&
        Number.isFinite(Number(raw));

      if (isNumeric) {
        cell.value = Number(raw);
        cell.numFmt = col.type === "currency" ? '"₹"#,##0' : "#,##0";
        cell.font = {
          name: "Calibri",
          size: 10,
          bold: col.type === "currency",
          color: { argb: "FF111827" },
        };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: zebraBg },
        };
        cell.alignment = {
          vertical: "middle",
          horizontal: "right",
          wrapText: true,
        };
      } else {
        const badge = statusSet.has(cIdx) ? getStatusColors(asText) : null;
        cell.value =
          raw === null || raw === undefined || raw === "" ? "-" : String(raw);
        cell.font = {
          name: "Calibri",
          size: 10,
          bold: Boolean(badge),
          color: { argb: badge ? badge.fg : "FF1F2937" },
        };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: badge ? badge.bg : zebraBg },
        };
        cell.alignment = {
          vertical: "middle",
          horizontal: badge ? "center" : col.align ?? "left",
          wrapText: true,
        };
      }

      cell.border = {
        top: THIN_BORDER,
        bottom: THIN_BORDER,
        left: THIN_BORDER,
        right: THIN_BORDER,
      };
    });
  });

  // Optional Summary / Total Row
  if (summaryRow) {
    const sumRowNum = headerRowNum + 1 + rows.length;
    const sumRow = ws.getRow(sumRowNum);
    sumRow.height = 26;

    columns.forEach((col, cIdx) => {
      const cell = sumRow.getCell(cIdx + 1);
      const raw = summaryRow[cIdx];
      const isCur =
        col.type === "currency" &&
        raw !== null &&
        raw !== undefined &&
        raw !== "" &&
        Number.isFinite(Number(raw));

      if (isCur) {
        cell.value = Number(raw);
        cell.numFmt = '"₹"#,##0';
      } else {
        cell.value = raw === null || raw === undefined ? "" : String(raw);
      }

      cell.font = {
        name: "Calibri",
        size: 10,
        bold: true,
        color: { argb: "FF1A0A24" },
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFEFE9F5" },
      };
      cell.alignment = {
        vertical: "middle",
        horizontal: isCur ? "right" : col.align ?? "left",
        wrapText: true,
      };
      cell.border = {
        top: { style: "medium", color: { argb: "FF2B0B3D" } },
        bottom: { style: "medium", color: { argb: "FF2B0B3D" } },
        left: THIN_BORDER,
        right: THIN_BORDER,
      };
    });
  }

  // AutoFilter on header row
  ws.autoFilter = {
    from: { row: headerRowNum, column: 1 },
    to: { row: headerRowNum, column: colCount },
  };

  const buffer = await wb.xlsx.writeBuffer();
  const cleanName = filename.replace(/\.(csv|xls|xlsx)$/i, "") + ".xlsx";
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = cleanName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportStyledExcel(options: ExportStyledExcelOptions): void {
  void generateAndDownloadXlsx(options);
}
