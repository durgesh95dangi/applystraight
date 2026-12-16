import { crc32, deflateRawSync, inflateRawSync } from "node:zlib";
import { decodeXML } from "entities";

// A small, dependency-free reader and writer for the .xlsx files used by
// "Add companies" templates. Reading supports what Excel, Google Sheets,
// Numbers and LibreOffice write for plain tables: shared strings, inline
// strings, numbers and booleans on the chosen sheet. Formulas are read as
// their cached value. Writing produces a styled workbook with a frozen header,
// column widths, optional dropdown lists and a second instructions sheet.

export class SpreadsheetError extends Error {
  constructor(message: string) {
    super(message);
  }
}

const maxEntries = 2000,
  maxEntryBytes = 20 * 1024 * 1024,
  maxTotalBytes = 40 * 1024 * 1024;

function unzip(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (
    let i = bytes.byteLength - 22;
    i >= Math.max(0, bytes.byteLength - 65557);
    i--
  )
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  if (end < 0) throw new SpreadsheetError("This is not an Excel (.xlsx) file.");
  const count = view.getUint16(end + 10, true),
    directory = view.getUint32(end + 16, true);
  if (count > maxEntries)
    throw new SpreadsheetError("The Excel file has too many parts.");
  const files = new Map<string, () => Uint8Array>();
  let offset = directory,
    total = 0;
  for (let n = 0; n < count; n++) {
    if (
      offset + 46 > bytes.byteLength ||
      view.getUint32(offset, true) !== 0x02014b50
    )
      throw new SpreadsheetError("The Excel file is damaged.");
    const method = view.getUint16(offset + 10, true),
      compressed = view.getUint32(offset + 20, true),
      size = view.getUint32(offset + 24, true),
      nameLength = view.getUint16(offset + 28, true),
      extraLength = view.getUint16(offset + 30, true),
      commentLength = view.getUint16(offset + 32, true),
      local = view.getUint32(offset + 42, true),
      name = new TextDecoder().decode(
        bytes.subarray(offset + 46, offset + 46 + nameLength),
      );
    offset += 46 + nameLength + extraLength + commentLength;
    if (size > maxEntryBytes || (total += size) > maxTotalBytes)
      throw new SpreadsheetError("The Excel file is too large once opened.");
    files.set(name, () => {
      if (
        local + 30 > bytes.byteLength ||
        view.getUint32(local, true) !== 0x04034b50
      )
        throw new SpreadsheetError("The Excel file is damaged.");
      const start =
          local +
          30 +
          view.getUint16(local + 26, true) +
          view.getUint16(local + 28, true),
        data = bytes.subarray(start, start + compressed);
      if (method === 0) return data;
      if (method !== 8)
        throw new SpreadsheetError("The Excel file uses unsupported packing.");
      try {
        return inflateRawSync(data, { maxOutputLength: maxEntryBytes });
      } catch {
        throw new SpreadsheetError("The Excel file is damaged.");
      }
    });
  }
  return files;
}

function text(files: Map<string, () => Uint8Array>, name: string) {
  const read = files.get(name);
  return read ? new TextDecoder().decode(read()) : null;
}

function attribute(tag: string, name: string) {
  const match = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
  return match ? decodeXML(match[1]) : null;
}

function textRuns(xml: string) {
  let value = "";
  for (const match of xml.matchAll(
    /<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g,
  ))
    value += decodeXML(match[1]);
  // Phonetic hints (<rPh>) are not part of the visible text.
  return value;
}

function columnIndex(reference: string) {
  const letters = /^[A-Z]+/.exec(reference)?.[0] ?? "";
  let index = 0;
  for (const letter of letters) index = index * 26 + letter.charCodeAt(0) - 64;
  return index - 1;
}

function resolvePart(base: string, target: string) {
  if (target.startsWith("/")) return target.slice(1);
  const parts = base.split("/").slice(0, -1);
  for (const piece of target.split("/")) {
    if (piece === "..") parts.pop();
    else if (piece !== ".") parts.push(piece);
  }
  return parts.join("/");
}

export type SheetTable = { sheet: string; sheets: string[]; rows: string[][] };

/** Reads the first sheet whose name passes `prefer`, else the first sheet. */
export function readXlsx(
  bytes: Uint8Array,
  prefer: (sheetName: string) => boolean = () => false,
  maxRows = 5000,
): SheetTable {
  const files = unzip(bytes),
    workbook = text(files, "xl/workbook.xml");
  if (!workbook)
    throw new SpreadsheetError("This is not an Excel (.xlsx) workbook.");
  const relations = new Map<string, string>();
  for (const match of (
    text(files, "xl/_rels/workbook.xml.rels") ?? ""
  ).matchAll(/<Relationship\b[^>]*>/g)) {
    const id = attribute(match[0], "Id"),
      target = attribute(match[0], "Target");
    if (id && target) relations.set(id, resolvePart("xl/workbook.xml", target));
  }
  const sheets = [...workbook.matchAll(/<(?:\w+:)?sheet\b[^>]*>/g)].map(
    (match) => ({
      name: attribute(match[0], "name") ?? "",
      part: relations.get(attribute(match[0], "r:id") ?? "") ?? "",
    }),
  );
  if (!sheets.length) throw new SpreadsheetError("The workbook has no sheets.");
  const chosen = sheets.find((sheet) => prefer(sheet.name)) ?? sheets[0],
    xml = text(files, chosen.part);
  if (xml === null) throw new SpreadsheetError("The sheet could not be read.");
  const shared = [
    ...(text(files, "xl/sharedStrings.xml") ?? "").matchAll(
      /<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g,
    ),
  ].map((match) =>
    textRuns(match[1].replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, "")),
  );
  const rows: string[][] = [];
  for (const row of xml.matchAll(
    /<(?:\w+:)?row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g,
  )) {
    const number = Number(attribute(row[0], "r")) || rows.length + 1;
    if (number > maxRows + 1)
      throw new SpreadsheetError(
        `The sheet has more than ${maxRows} rows. Split it into smaller files.`,
      );
    const values: string[] = [];
    let next = 0;
    for (const cell of (row[2] ?? "").matchAll(
      /<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g,
    )) {
      const reference = attribute(cell[0], "r"),
        index = reference ? columnIndex(reference) : next,
        type = attribute(cell[0], "t"),
        body = cell[2] ?? "",
        raw = /<(?:\w+:)?v>([\s\S]*?)<\/(?:\w+:)?v>/.exec(body)?.[1];
      next = index + 1;
      if (index < 0 || index > 200) continue;
      let value = "";
      if (type === "s") value = shared[Number(raw)] ?? "";
      else if (type === "inlineStr") value = textRuns(body);
      else if (type === "b") value = raw === "1" ? "TRUE" : "FALSE";
      else if (raw !== undefined) value = decodeXML(raw);
      values[index] = value.trim();
    }
    while (rows.length < number - 1) rows.push([]);
    rows.push(Array.from(values, (value) => value ?? ""));
  }
  return { sheet: chosen.name, sheets: sheets.map((s) => s.name), rows };
}

// ---------- writing ----------

function escape(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
}

function columnName(index: number) {
  let name = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26))
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}

export type SheetSpec = {
  name: string;
  /** First row is the header. */
  rows: string[][];
  widths: number[];
  /** Column index → allowed values, offered as a dropdown on data rows. */
  lists?: Record<number, string[]>;
  /** Header cells drawn in the "required" style. */
  required?: number[];
  wrap?: boolean;
};

function sheetXml(spec: SheetSpec) {
  const cells = spec.rows
    .map((row, r) => {
      const content = row
        .map((value, c) => {
          const style =
            r === 0 ? (spec.required?.includes(c) ? 2 : 1) : spec.wrap ? 3 : 0;
          return value === ""
            ? style
              ? `<c r="${columnName(c)}${r + 1}" s="${style}"/>`
              : ""
            : `<c r="${columnName(c)}${r + 1}" t="inlineStr"${style ? ` s="${style}"` : ""}><is><t xml:space="preserve">${escape(value)}</t></is></c>`;
        })
        .join("");
      return `<row r="${r + 1}">${content}</row>`;
    })
    .join("");
  const lists = Object.entries(spec.lists ?? {})
    .map(
      ([column, values]) =>
        `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="Not allowed" error="Pick one of: ${escape(values.join(", "))}" sqref="${columnName(Number(column))}2:${columnName(Number(column))}1000"><formula1>"${escape(values.join(","))}"</formula1></dataValidation>`,
    )
    .join("");
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<sheetFormatPr defaultRowHeight="18"/>` +
    `<cols>${spec.widths.map((width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`).join("")}</cols>` +
    `<sheetData>${cells}</sheetData>` +
    (lists
      ? `<dataValidations count="${Object.keys(spec.lists ?? {}).length}">${lists}</dataValidations>`
      : "") +
    `</worksheet>`
  );
}

const styles =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
  `<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>` +
  `<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEEF0F3"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F2937"/></patternFill></fill></fills>` +
  `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
  `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
  `<cellXfs count="4">` +
  `<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>` +
  `<xf numFmtId="49" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"/>` +
  `<xf numFmtId="49" fontId="2" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"/>` +
  `<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1" applyNumberFormat="1"><alignment wrapText="1" vertical="top"/></xf>` +
  `</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

function zip(entries: [string, string][]) {
  const encoder = new TextEncoder(),
    locals: Uint8Array[] = [],
    centrals: Uint8Array[] = [];
  let offset = 0;
  for (const [name, content] of entries) {
    const data = encoder.encode(content),
      packed = deflateRawSync(data),
      nameBytes = encoder.encode(name),
      checksum = crc32(data),
      local = new Uint8Array(30 + nameBytes.length),
      lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 8, true);
    lv.setUint16(12, 0x5d8f, true); // 15 Dec 2026 (DOS date), fixed so output is stable
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, packed.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    const central = new Uint8Array(46 + nameBytes.length),
      cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 8, true);
    cv.setUint16(14, 0x5d8f, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, packed.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    locals.push(local, packed);
    centrals.push(central);
    offset += local.length + packed.length;
  }
  const size = centrals.reduce((sum, part) => sum + part.length, 0),
    end = new Uint8Array(22),
    ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, size, true);
  ev.setUint32(16, offset, true);
  const parts = [...locals, ...centrals, end],
    out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

export function writeXlsx(sheets: SheetSpec[]) {
  const ns = "http://schemas.openxmlformats.org";
  return zip([
    [
      "[Content_Types].xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="${ns}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`,
    ],
    [
      "_rels/.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ],
    [
      "xl/workbook.xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${ns}/spreadsheetml/2006/main" xmlns:r="${ns}/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${sheets.map((sheet, i) => `<sheet name="${escape(sheet.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
    ],
    [
      "xl/_rels/workbook.xml.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${ns}/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${ns}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="${ns}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    ],
    ["xl/styles.xml", styles],
    ...sheets.map(
      (sheet, i) =>
        [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(sheet)] as [
          string,
          string,
        ],
    ),
  ]);
}
