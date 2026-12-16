import type { ReportTransaction } from "@/app/admin/reports/page";

const headers = [
  "Date",
  "Time",
  "Table",
  "Payment Method",
  "Amount Due",
  "Amount Tendered",
  "Change Given",
  "Order Reference",
  "Recorded By",
];

const methodLabels: Record<ReportTransaction["method"], string> = {
  cash: "Cash",
  card: "Card",
  gcash: "GCash",
};

const currencyFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

type ExportLine = {
  values: (number | string)[];
  display: string[];
};

function getLocalDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error("A transaction has an invalid recorded date.");
  }

  const pad = (part: number) => String(part).padStart(2, "0");
  const year = date.getFullYear();
  const month = date.getMonth();
  const day = date.getDate();
  const hour = date.getHours();
  const minute = date.getMinutes();
  const second = date.getSeconds();
  const excelDate =
    (Date.UTC(year, month, day) - Date.UTC(1899, 11, 30)) / 86_400_000;
  const excelTime = (hour * 3600 + minute * 60 + second) / 86_400;

  return {
    dateValue: excelDate,
    timeValue: excelTime,
    dateText: `${year}-${pad(month + 1)}-${pad(day)}`,
    timeText: `${pad(hour)}:${pad(minute)}:${pad(second)}`,
  };
}

function getTableLabel(value: string) {
  return /^table\s+/i.test(value) ? value : `Table ${value}`;
}

function prepareLines(transactions: ReportTransaction[]): ExportLine[] {
  return transactions.map((transaction) => {
    const time = getLocalDateTime(transaction.recorded_at);
    const amounts = [
      transaction.amount_due_snapshot,
      transaction.amount_received,
      transaction.change_given,
    ];

    if (!amounts.every(Number.isFinite)) {
      throw new Error("A transaction contains an invalid amount.");
    }

    const table = getTableLabel(transaction.table_number);
    const method = methodLabels[transaction.method];
    const orderReference = transaction.order_reference || "Unavailable";

    return {
      values: [
        time.dateValue,
        time.timeValue,
        table,
        method,
        ...amounts,
        orderReference,
        transaction.recorded_by_name,
      ],
      display: [
        time.dateText,
        time.timeText,
        table,
        method,
        ...amounts.map((amount) => currencyFormatter.format(amount)),
        orderReference,
        transaction.recorded_by_name,
      ],
    };
  });
}

function sumInCents(
  transactions: ReportTransaction[],
  field: "amount_due_snapshot" | "amount_received" | "change_given",
) {
  return (
    transactions.reduce(
      (total, transaction) =>
        total + Math.round(transaction[field] * 100),
      0,
    ) / 100
  );
}

export function getTransactionExportFilename(extension: "xlsx" | "csv") {
  const now = new Date();
  const date = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");

  return `restaurant-transactions-${date}.${extension}`;
}

export async function createTransactionsWorkbook(
  transactions: ReportTransaction[],
): Promise<Blob> {
  const { Workbook } = await import("exceljs");
  const workbook = new Workbook();
  workbook.creator = "Restaurant Management";
  workbook.subject = "Daily Restaurant Transactions Report";
  workbook.created = new Date();
  workbook.calcProperties.fullCalcOnLoad = true;

  const worksheet = workbook.addWorksheet("Transactions", {
    properties: { defaultRowHeight: 22 },
  });
  const forest = "FF1B3B2B";
  const sage = "FFF6F8F6";
  const slate = "FF64748B";
  const rowBorder = {
    style: "thin" as const,
    color: { argb: "FFE2E8F0" },
  };
  const preparedLines = prepareLines(transactions);

  worksheet.mergeCells("A1:I1");
  worksheet.getCell("A1").value = "DAILY RESTAURANT TRANSACTIONS REPORT";
  worksheet.getCell("A1").font = {
    name: "Segoe UI",
    size: 14,
    bold: true,
    color: { argb: forest },
  };
  worksheet.getCell("A1").alignment = { vertical: "middle" };
  worksheet.getRow(1).height = 28;

  worksheet.mergeCells("A2:I2");
  worksheet.getCell("A2").value =
    `Generated on: ${new Date().toLocaleString("en-PH")} | Currency: PHP (₱)`;
  worksheet.getCell("A2").font = {
    name: "Segoe UI",
    size: 9,
    italic: true,
    color: { argb: slate },
  };
  worksheet.getCell("A2").alignment = { vertical: "middle" };
  worksheet.getRow(2).height = 20;
  worksheet.getRow(3).height = 10;

  const headerRow = worksheet.getRow(4);
  headers.forEach((header, index) => {
    const cell = headerRow.getCell(index + 1);
    cell.value = header;
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: forest },
    };
    cell.font = {
      name: "Segoe UI",
      size: 10,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.alignment = {
      horizontal: index >= 4 && index <= 6 ? "right" : "left",
      vertical: "middle",
    };
  });
  headerRow.height = 26;
  worksheet.autoFilter = { from: "A4", to: "I4" };
  worksheet.views = [{ state: "frozen", ySplit: 4, topLeftCell: "A5" }];

  preparedLines.forEach((line, index) => {
    const row = worksheet.addRow(line.values);
    row.height = 22;
    row.eachCell({ includeEmpty: true }, (cell, columnNumber) => {
      cell.font = { name: "Segoe UI", size: 10, color: { argb: "FF1F2937" } };
      cell.alignment = {
        horizontal: columnNumber >= 5 && columnNumber <= 7 ? "right" : "left",
        vertical: "middle",
      };
      cell.border = { bottom: rowBorder };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: index % 2 === 1 ? sage : "FFFFFFFF" },
      };
    });
    row.getCell(1).numFmt = "yyyy-mm-dd";
    row.getCell(2).numFmt = "hh:mm:ss";
    for (let columnNumber = 5; columnNumber <= 7; columnNumber += 1) {
      row.getCell(columnNumber).numFmt = "₱#,##0.00";
    }
  });

  const lastDataRow = Math.max(5, 4 + preparedLines.length);
  worksheet.getRow(lastDataRow + 1).height = 10;
  const totalRow = worksheet.getRow(lastDataRow + 2);
  totalRow.height = 24;
  totalRow.getCell(1).value = "TOTAL";
  totalRow.getCell(2).value = {
    formula: `COUNTA(H5:H${lastDataRow})&" Orders"`,
    result: `${transactions.length} Orders`,
  };
  for (const [columnNumber, field] of [
    [5, "amount_due_snapshot"],
    [6, "amount_received"],
    [7, "change_given"],
  ] as const) {
    totalRow.getCell(columnNumber).value = {
      formula: `SUM(${String.fromCharCode(64 + columnNumber)}5:${String.fromCharCode(64 + columnNumber)}${lastDataRow})`,
      result: sumInCents(transactions, field),
    };
    totalRow.getCell(columnNumber).numFmt = "₱#,##0.00";
  }
  for (let columnNumber = 1; columnNumber <= headers.length; columnNumber += 1) {
    const cell = totalRow.getCell(columnNumber);
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFECFDF5" },
    };
    cell.font = {
      name: "Segoe UI",
      size: 10,
      bold: true,
      color: { argb: forest },
    };
    cell.alignment = {
      horizontal: columnNumber >= 5 && columnNumber <= 7 ? "right" : "left",
      vertical: "middle",
    };
    cell.border = {
      top: { style: "thin", color: { argb: forest } },
      bottom: { style: "double", color: { argb: forest } },
    };
  }

  const footerForWidths = [
    "TOTAL",
    `${transactions.length} Orders`,
    "",
    "",
    currencyFormatter.format(sumInCents(transactions, "amount_due_snapshot")),
    currencyFormatter.format(sumInCents(transactions, "amount_received")),
    currencyFormatter.format(sumInCents(transactions, "change_given")),
    "",
    "",
  ];
  headers.forEach((header, index) => {
    const maxLength = preparedLines.reduce(
      (length, line) => Math.max(length, line.display[index].length),
      Math.max(header.length, footerForWidths[index].length),
    );
    worksheet.getColumn(index + 1).width = maxLength + 6;
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const bytes = new Uint8Array(buffer);
  return new Blob([bytes], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

function escapeCsvCell(value: string | number) {
  const text = String(value);
  const safeText =
    typeof value === "string" && /^[\t\r ]*[=+\-@]/.test(text)
      ? `'${text}`
      : text;

  return `"${safeText.replace(/"/g, '""')}"`;
}

export function createTransactionsCsv(transactions: ReportTransaction[]) {
  const preparedLines = prepareLines(transactions);
  const rows: (string | number)[][] = [
    headers,
    ...preparedLines.map((line, index) => [
      ...line.display.slice(0, 4),
      transactions[index].amount_due_snapshot.toFixed(2),
      transactions[index].amount_received.toFixed(2),
      transactions[index].change_given.toFixed(2),
      line.display[7],
      line.display[8],
    ]),
    [
      "TOTAL",
      `${transactions.length} Orders`,
      "",
      "",
      sumInCents(transactions, "amount_due_snapshot").toFixed(2),
      sumInCents(transactions, "amount_received").toFixed(2),
      sumInCents(transactions, "change_given").toFixed(2),
      "",
      "",
    ],
  ];

  const csv = rows
    .map((row) => row.map(escapeCsvCell).join(","))
    .join("\r\n");

  return `\uFEFF${csv}`;
}
