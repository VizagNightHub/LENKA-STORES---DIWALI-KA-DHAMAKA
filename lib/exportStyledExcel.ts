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

function escapeXml(value: string): string {
  return value
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function sanitizeSheetName(name: string): string {
  const cleaned = name.replace(/[:\\/?*\[\]]/g, " ").trim();
  return (cleaned || "Sheet1").slice(0, 31);
}

function getStatusStyleSuffix(raw: string): "Ok" | "Warn" | "Bad" | "Rto" | null {
  const v = raw.trim().toLowerCase();
  if (!v || v === "-") return null;
  if (
    v.includes("dupe") ||
    v.includes("duplicate") ||
    v.includes("mismatch") ||
    v.includes("reject") ||
    v.includes("unreadable") ||
    v.includes("flag")
  ) {
    return "Bad";
  }
  if (v.includes("rto") || v.includes("cancel") || v.includes("refund_pending")) {
    return "Rto";
  }
  if (
    v.includes("pending") ||
    v.includes("appeal") ||
    v.includes("review") ||
    v.includes("transit") ||
    v.includes("dispatch") ||
    v.includes("low")
  ) {
    return "Warn";
  }
  if (
    v === "ok" ||
    v.includes("match") ||
    v.includes("confirm") ||
    v.includes("paid") ||
    v.includes("refunded") ||
    v.includes("deliver") ||
    v.includes("complet") ||
    v.includes("active")
  ) {
    return "Ok";
  }
  return null;
}

function estimateColumnWidths(
  columns: ExcelColumn[],
  rows: ExcelCellValue[][],
  summaryRow?: ExcelCellValue[]
): number[] {
  return columns.map((col, idx) => {
    const minW = col.minWidth ?? 78;
    const maxW = col.maxWidth ?? 250;
    let longest = col.header.length * 1.15;

    for (const r of rows) {
      const text = String(r[idx] ?? "");
      for (const line of text.split(/\r?\n/)) {
        const len = col.type === "currency" ? line.length + 3 : line.length;
        if (len > longest) longest = len;
      }
    }
    if (summaryRow) {
      const sText = String(summaryRow[idx] ?? "");
      const len = col.type === "currency" ? sText.length + 4 : sText.length + 1;
      if (len > longest) longest = len;
    }

    const pt = Math.round(longest * 6.8 + 20);
    return Math.max(minW, Math.min(maxW, pt));
  });
}

function estimateRowHeight(
  row: ExcelCellValue[],
  widthsPt: number[],
  minHeight = 23
): number {
  let maxLines = 1;
  for (let i = 0; i < widthsPt.length; i++) {
    const text = String(row[i] ?? "");
    if (!text) continue;
    const charsPerLine = Math.max(8, Math.floor((widthsPt[i] - 12) / 6.0));
    let lines = 0;
    for (const part of text.split(/\r?\n/)) {
      lines += Math.max(1, Math.ceil(part.length / charsPerLine));
    }
    if (lines > maxLines) maxLines = lines;
  }
  return Math.max(minHeight, maxLines * 14 + 10);
}

function alignCap(align?: "left" | "center" | "right"): string {
  if (align === "center") return "Center";
  if (align === "right") return "Right";
  return "Left";
}

export function exportStyledExcel({
  filename,
  sheetName,
  title,
  subtitle,
  columns,
  rows,
  summaryRow,
  statusColumnIndexes = [],
}: ExportStyledExcelOptions): void {
  const safeSheet = sanitizeSheetName(sheetName);
  const colCount = Math.max(1, columns.length);
  const widths = estimateColumnWidths(columns, rows, summaryRow);
  const statusSet = new Set(statusColumnIndexes);
  const mergeAcross = colCount - 1;
  const headerRowNum = subtitle ? 3 : 2;
  const lastRowNum = headerRowNum + rows.length + (summaryRow ? 1 : 0);

  const buildCellStyle = (
    id: string,
    bg: string,
    fg: string,
    bold: boolean,
    align: "Left" | "Center" | "Right",
    opts?: {
      size?: number;
      numFmt?: string;
      topBorder?: { weight: number; color: string };
      bottomBorder?: { weight: number; color: string };
      borderColor?: string;
    }
  ) => {
    const bColor = opts?.borderColor ?? "#D6CEDC";
    const topB = opts?.topBorder
      ? `<Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="${opts.topBorder.weight}" ss:Color="${opts.topBorder.color}"/>`
      : `<Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="${bColor}"/>`;
    const botB = opts?.bottomBorder
      ? `<Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="${opts.bottomBorder.weight}" ss:Color="${opts.bottomBorder.color}"/>`
      : `<Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="${bColor}"/>`;
    const fmt = opts?.numFmt
      ? `<NumberFormat ss:Format="${escapeXml(opts.numFmt)}"/>`
      : "";
    return `<Style ss:ID="${id}">
      <Alignment ss:Horizontal="${align}" ss:Vertical="Center" ss:WrapText="1"/>
      <Borders>
        ${topB}
        ${botB}
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="${bColor}"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="${bColor}"/>
      </Borders>
      <Font ss:FontName="Calibri" ss:Size="${opts?.size ?? 10}" ss:Color="${fg}"${bold ? ' ss:Bold="1"' : ""}/>
      <Interior ss:Color="${bg}" ss:Pattern="Solid"/>
      ${fmt}
    </Style>`;
  };

  const styles: string[] = [
    buildCellStyle("Title", "#1A0A24", "#FFFFFF", true, "Left", {
      size: 13,
      borderColor: "#1A0A24",
    }),
    buildCellStyle("Subtitle", "#F3EDF7", "#4A3A57", false, "Left", {
      size: 9,
      borderColor: "#D6CEDC",
      bottomBorder: { weight: 1, color: "#472847" },
    }),
    buildCellStyle("HeaderL", "#2B0B3D", "#FFFFFF", true, "Left", {
      size: 10,
      borderColor: "#472847",
      bottomBorder: { weight: 2, color: "#F5B731" },
    }),
    buildCellStyle("HeaderC", "#2B0B3D", "#FFFFFF", true, "Center", {
      size: 10,
      borderColor: "#472847",
      bottomBorder: { weight: 2, color: "#F5B731" },
    }),
    buildCellStyle("HeaderR", "#2B0B3D", "#FFFFFF", true, "Right", {
      size: 10,
      borderColor: "#472847",
      bottomBorder: { weight: 2, color: "#F5B731" },
    }),
  ];

  const rowTones: Array<[string, string]> = [
    ["Even", "#FFFFFF"],
    ["Odd", "#F8F6FA"],
  ];

  for (const [tone, bg] of rowTones) {
    styles.push(buildCellStyle(`${tone}TextL`, bg, "#1F2937", false, "Left"));
    styles.push(buildCellStyle(`${tone}TextC`, bg, "#1F2937", false, "Center"));
    styles.push(buildCellStyle(`${tone}TextR`, bg, "#1F2937", false, "Right"));
    styles.push(
      buildCellStyle(`${tone}NumR`, bg, "#111827", false, "Right", {
        numFmt: "#,##0",
      })
    );
    styles.push(
      buildCellStyle(`${tone}CurR`, bg, "#111827", true, "Right", {
        numFmt: "₹#,##0",
      })
    );
  }

  styles.push(
    buildCellStyle("StatusOk", "#DCFCE7", "#166534", true, "Center"),
    buildCellStyle("StatusWarn", "#FEF3C7", "#92400E", true, "Center"),
    buildCellStyle("StatusBad", "#FEE2E2", "#991B1B", true, "Center"),
    buildCellStyle("StatusRto", "#FFEDD5", "#9A3412", true, "Center"),
    buildCellStyle("TotalL", "#EFE9F5", "#1A0A24", true, "Left", {
      size: 10,
      topBorder: { weight: 2, color: "#2B0B3D" },
      bottomBorder: { weight: 2, color: "#2B0B3D" },
    }),
    buildCellStyle("TotalC", "#EFE9F5", "#1A0A24", true, "Center", {
      size: 10,
      topBorder: { weight: 2, color: "#2B0B3D" },
      bottomBorder: { weight: 2, color: "#2B0B3D" },
    }),
    buildCellStyle("TotalR", "#EFE9F5", "#1A0A24", true, "Right", {
      size: 10,
      topBorder: { weight: 2, color: "#2B0B3D" },
      bottomBorder: { weight: 2, color: "#2B0B3D" },
    }),
    buildCellStyle("TotalCurR", "#EFE9F5", "#1A0A24", true, "Right", {
      size: 10,
      numFmt: "₹#,##0",
      topBorder: { weight: 2, color: "#2B0B3D" },
      bottomBorder: { weight: 2, color: "#2B0B3D" },
    })
  );

  const colXml = widths
    .map((w) => `<Column ss:AutoFitWidth="0" ss:Width="${w}"/>`)
    .join("");

  const titleRowXml = `<Row ss:Height="30"><Cell ss:MergeAcross="${mergeAcross}" ss:StyleID="Title"><Data ss:Type="String">${escapeXml(
    title
  )}</Data></Cell></Row>`;

  const subtitleRowXml = subtitle
    ? `<Row ss:Height="20"><Cell ss:MergeAcross="${mergeAcross}" ss:StyleID="Subtitle"><Data ss:Type="String">${escapeXml(
        subtitle
      )}</Data></Cell></Row>`
    : "";

  const headerRowXml = `<Row ss:Height="28">${columns
    .map((c) => {
      const a = alignCap(c.align);
      const styleId = a === "Center" ? "HeaderC" : a === "Right" ? "HeaderR" : "HeaderL";
      return `<Cell ss:StyleID="${styleId}"><Data ss:Type="String">${escapeXml(
        c.header
      )}</Data></Cell>`;
    })
    .join("")}</Row>`;

  const dataRowsXml = rows
    .map((row, rIdx) => {
      const tone = rIdx % 2 === 0 ? "Even" : "Odd";
      const height = estimateRowHeight(row, widths);
      const cells = columns.map((col, cIdx) => {
        const raw = row[cIdx];
        const a = alignCap(col.align);
        const asText = String(raw ?? "").trim();

        if (
          (col.type === "currency" || col.type === "number") &&
          raw !== null &&
          raw !== undefined &&
          raw !== "" &&
          Number.isFinite(Number(raw))
        ) {
          const styleId =
            col.type === "currency" ? `${tone}CurR` : `${tone}NumR`;
          return `<Cell ss:StyleID="${styleId}"><Data ss:Type="Number">${Number(
            raw
          )}</Data></Cell>`;
        }

        if (statusSet.has(cIdx)) {
          const badge = getStatusStyleSuffix(asText);
          if (badge) {
            return `<Cell ss:StyleID="Status${badge}"><Data ss:Type="String">${escapeXml(
              asText || "-"
            )}</Data></Cell>`;
          }
        }

        const styleId =
          a === "Center"
            ? `${tone}TextC`
            : a === "Right"
              ? `${tone}TextR`
              : `${tone}TextL`;
        return `<Cell ss:StyleID="${styleId}"><Data ss:Type="String">${escapeXml(
          raw === null || raw === undefined || raw === "" ? "-" : String(raw)
        )}</Data></Cell>`;
      });
      return `<Row ss:Height="${height}">${cells.join("")}</Row>`;
    })
    .join("");

  const summaryRowXml = summaryRow
    ? `<Row ss:Height="26">${columns
        .map((col, cIdx) => {
          const raw = summaryRow[cIdx];
          if (
            col.type === "currency" &&
            raw !== null &&
            raw !== undefined &&
            raw !== "" &&
            Number.isFinite(Number(raw))
          ) {
            return `<Cell ss:StyleID="TotalCurR"><Data ss:Type="Number">${Number(
              raw
            )}</Data></Cell>`;
          }
          const a = alignCap(col.align);
          const styleId =
            a === "Center" ? "TotalC" : a === "Right" ? "TotalR" : "TotalL";
          const val = raw === null || raw === undefined ? "" : String(raw);
          return `<Cell ss:StyleID="${styleId}"><Data ss:Type="String">${escapeXml(
            val
          )}</Data></Cell>`;
        })
        .join("")}</Row>`
    : "";

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    ${styles.join("\n    ")}
  </Styles>
  <Worksheet ss:Name="${escapeXml(safeSheet)}">
    <Table ss:ExpandedColumnCount="${colCount}" ss:ExpandedRowCount="${lastRowNum}" x:FullColumns="1" x:FullRows="1">
      ${colXml}
      ${titleRowXml}
      ${subtitleRowXml}
      ${headerRowXml}
      ${dataRowsXml}
      ${summaryRowXml}
    </Table>
    <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">
      <PageSetup>
        <Layout x:Orientation="Landscape"/>
        <PageMargins x:Bottom="0.4" x:Left="0.3" x:Right="0.3" x:Top="0.4"/>
      </PageSetup>
      <FitToPage/>
      <Print>
        <FitWidth>1</FitWidth>
        <FitHeight>0</FitHeight>
      </Print>
      <Selected/>
      <FreezePanes/>
      <FrozenNoSplit/>
      <SplitHorizontal>${headerRowNum}</SplitHorizontal>
      <TopRowBottomPane>${headerRowNum}</TopRowBottomPane>
      <ActivePane>2</ActivePane>
      <DoNotDisplayGridlines>false</DoNotDisplayGridlines>
    </WorksheetOptions>
    <AutoFilter x:Range="R${headerRowNum}C1:R${headerRowNum}C${colCount}" xmlns="urn:schemas-microsoft-com:office:excel"/>
  </Worksheet>
</Workbook>`;

  const cleanName = filename.replace(/\.(csv|xls|xlsx)$/i, "") + ".xls";
  const blob = new Blob(["\uFEFF", xml], {
    type: "application/vnd.ms-excel;charset=utf-8;",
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
