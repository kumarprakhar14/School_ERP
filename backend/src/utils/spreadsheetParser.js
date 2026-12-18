import { Readable } from 'stream';
import ExcelJS from 'exceljs';
import { BadRequestError } from '../errors/index.js';

const MAX_SPREADSHEET_ROWS = 5000;

const unwrapCellValue = (val) => {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) return val;
  if (typeof val === 'object') {
    if (Array.isArray(val.richText)) {
      return val.richText.map((part) => part?.text ?? '').join('');
    }
    if ('result' in val) {
      return unwrapCellValue(val.result);
    }
    if ('text' in val && val.text !== undefined) {
      return String(val.text);
    }
    if ('error' in val) {
      return '';
    }
  }
  return val;
};

const isZipBuffer = (buffer) =>
  Buffer.isBuffer(buffer) && buffer.length >= 2 && buffer[0] === 0x50 && buffer[1] === 0x4b;

/**
 * Parses an uploaded .xlsx or .csv buffer into an array of row objects
 * keyed by the first (header) row, using empty string for missing cells.
 */
export const parseSpreadsheet = async (buffer, fileName = '') => {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return [];
  }

  const workbook = new ExcelJS.Workbook();
  const lowerName = String(fileName || '').toLowerCase();
  const useXlsx = lowerName.endsWith('.xlsx') || isZipBuffer(buffer);

  try {
    if (useXlsx) {
      await workbook.xlsx.load(buffer);
    } else {
      await workbook.csv.read(Readable.from(buffer));
    }
  } catch {
    throw new BadRequestError('Invalid or corrupted spreadsheet file. Please upload a valid .xlsx or .csv file.');
  }

  const worksheet = workbook.worksheets[0];
  if (!worksheet || worksheet.rowCount === 0) {
    return [];
  }

  const headerRow = worksheet.getRow(1);
  const headers = [];
  headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    const rawHeader = unwrapCellValue(cell.value);
    headers[colNumber] = String(rawHeader ?? '').trim();
  });

  if (headers.every((h) => !h)) {
    return [];
  }

  const rows = [];
  const rowCount = worksheet.rowCount;
  if (rowCount - 1 > MAX_SPREADSHEET_ROWS) {
    throw new BadRequestError(`Spreadsheet exceeds maximum allowed ${MAX_SPREADSHEET_ROWS} rows.`);
  }

  for (let r = 2; r <= rowCount; r++) {
    const row = worksheet.getRow(r);
    const obj = {};
    let hasAnyValue = false;

    for (let col = 1; col < headers.length; col++) {
      const header = headers[col];
      if (!header) continue;
      const value = unwrapCellValue(row.getCell(col).value);
      if (value !== '' && value !== null && value !== undefined) {
        hasAnyValue = true;
      }
      obj[header] = value === null || value === undefined ? '' : value;
    }

    if (hasAnyValue) {
      rows.push(obj);
    }
  }

  return rows;
};
