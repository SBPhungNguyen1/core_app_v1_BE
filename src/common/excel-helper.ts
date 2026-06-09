import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import utc from 'dayjs/plugin/utc';
import {
  DATE_F_ISO,
  DATE_F_VN,
  DATETIME_F_ISO,
  DATETIME_F_VN,
} from './constants';
import exceljs from 'exceljs';
import { throwError } from './helpers';

dayjs.extend(customParseFormat);
dayjs.extend(utc);

type ExcelColumnType = 'string' | 'number' | 'date' | 'datetime';

const isObjectCellValue = (
  value: exceljs.CellValue,
): value is Exclude<
  exceljs.CellValue,
  null | undefined | number | string | boolean | Date
> => typeof value === 'object' && value !== null && !(value instanceof Date);

const normalizeExcelCellValue = (
  value: exceljs.CellValue,
): exceljs.CellValue => {
  if (!isObjectCellValue(value)) {
    return value;
  }

  if ('result' in value) {
    return normalizeExcelCellValue(value.result);
  }

  if ('richText' in value) {
    return value.richText.map((item) => item.text).join('');
  }

  if ('text' in value) {
    return value.text;
  }

  if ('error' in value) {
    return value.error;
  }

  return value;
};

const excelSerialDateToDayjs = (serialDate: number, date1904: boolean) => {
  const unixEpochSerialDate = date1904 ? 24107 : 25569;
  return dayjs.utc((serialDate - unixEpochSerialDate) * 86400 * 1000);
};

const convertExcelCellValue = (
  value: exceljs.CellValue,
  type: ExcelColumnType | undefined,
  colLetter: string,
  rowNumber: number,
  date1904: boolean,
) => {
  if (!type) {
    return value;
  }

  if (type === 'string') {
    // eslint-disable-next-line @typescript-eslint/no-base-to-string
    return typeof value === 'string' ? value : String(value);
  }

  if (type === 'number') {
    let numberValue =
      typeof value === 'number'
        ? value
        : typeof value === 'string'
          ? Number(value.replace(/,/g, ''))
          : Number.NaN;
    if (Number.isNaN(numberValue)) {
      numberValue = 0;
    }
    return numberValue;
  }

  const format = type === 'date' ? DATE_F_ISO : DATETIME_F_ISO;
  let dateValue =
    value instanceof Date
      ? dayjs(value)
      : typeof value === 'number'
        ? excelSerialDateToDayjs(value, date1904)
        : dayjs(
            typeof value === 'string' ? value : '',
            [DATE_F_ISO, DATETIME_F_ISO, DATE_F_VN, DATETIME_F_VN],
            true,
          );

  if (!dateValue.isValid()) {
    dateValue = dayjs(0);
  }

  return dateValue.format(format);
};

export const readDataFromExcelFile = async (
  filePath: string,
  options: {
    start_row: number;
    map_cols: Record<string, string>;
    require_cols: string[];
    col_types?: Record<string, ExcelColumnType>;
    skip_row_for_empty_cols?: string[];
    max_rows?: number;
  } = {
    start_row: 1,
    map_cols: {
      A: 'name',
      B: 'age',
      C: 'email',
    },
    require_cols: ['A', 'B', 'C'],
  },
): Promise<Record<string, any>[]> => {
  const workbook = new exceljs.Workbook();
  await workbook.xlsx.readFile(filePath);
  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    throwError('No worksheet found in import file');
  }
  const startRow = options.start_row;
  const requireCols = options.require_cols;
  const mapCols = options.map_cols;
  if (Object.keys(mapCols).length === 0) {
    throwError('No columns configured for import');
  }
  const colTypes = options.col_types ?? {};
  const date1904 = workbook.properties.date1904 === true;
  const totalRows = worksheet.rowCount;
  const maxRows = options.max_rows ?? 0;
  const rows: Record<string, any>[] = [];
  for (let i = startRow; i <= totalRows; i++) {
    const row = worksheet.getRow(i);
    const rowData: Record<string, any> = {};
    let hasData = false;
    let skipRowForEmptyCols = false;
    let missingCellCount = 0;
    const missingRequiredCols: string[] = [];
    for (const colLetter in mapCols) {
      const cell = row.getCell(colLetter);
      const colName = mapCols[colLetter];
      let cellValue = normalizeExcelCellValue(cell.value);
      if (cellValue && typeof cellValue === 'string') {
        cellValue = cellValue.trim();
      }
      if (cellValue === null || cellValue === undefined) {
        cellValue = '';
      }
      // Skip row if any of the columns configured in skip_row_for_empty_cols is empty, otherwise if the column is empty then count it and check if it's required or not
      if (
        options.skip_row_for_empty_cols?.includes(colLetter) &&
        cellValue === ''
      ) {
        skipRowForEmptyCols = true;
        break;
      }
      if (cellValue === '') {
        missingCellCount++;
        if (requireCols.includes(colLetter)) {
          missingRequiredCols.push(colLetter);
        }
        rowData[colName] = cellValue;
        continue;
      }
      // If cell value is not empty then convert it to the correct type based on col_types, if conversion fails then throw error with column letter and row number
      if (skipRowForEmptyCols) {
        break;
      }
      hasData = true;
      rowData[colName] = convertExcelCellValue(
        cellValue,
        colTypes[colLetter],
        colLetter,
        i,
        date1904,
      );
    }
    // Check if all required columns are missing, if yes then skip this row, if not then check which required columns are missing and throw error
    if (missingCellCount === Object.keys(mapCols).length) {
      continue;
    }
    if (missingRequiredCols.length > 0) {
      throwError(
        `Missing required columns ${missingRequiredCols.join(', ')} in row ${i}`,
      );
    }
    if (hasData) {
      rows.push(rowData);
    }
  }
  if (maxRows > 0 && totalRows - startRow + 1 > maxRows) {
    throwError(
      `The number of rows in the file exceeds the maximum allowed (${maxRows})`,
    );
  }
  return rows;
};

export const writeDataToExcelFile = async (
  filePath: string,
  titles: string[],
  data: string[][],
) => {
  const workbook = new exceljs.Workbook();
  const worksheet = workbook.addWorksheet('Sheet1');
  worksheet.addRow(titles);
  data.forEach((row) => {
    worksheet.addRow(row);
  });
  await workbook.xlsx.writeFile(filePath);
  return filePath;
};
