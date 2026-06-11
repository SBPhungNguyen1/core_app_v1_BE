import { BadRequestException } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import ms from 'ms';
import { ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4lib } from 'uuid';
import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import utc from 'dayjs/plugin/utc';
import { DATE_F_VN } from './constants';

dayjs.extend(customParseFormat);
dayjs.extend(utc);

export const throwError = (message: string): never => {
  throw new BadRequestException(message);
};

export const isEnabledEnvValue = (value: unknown): boolean => {
  if (value === true) {
    return true;
  }
  if (typeof value !== 'string') {
    return false;
  }
  const normalized = value.trim().toLowerCase();
  return normalized === 'true' || normalized === '1';
};

export const hashPassword = async (password: string): Promise<string> => {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
};

export const comparePassword = async (
  password: string,
  hashedPassword: string,
): Promise<boolean> => {
  return bcrypt.compare(password, hashedPassword);
};

export const parseExpiresIn = (expiresIn: string): number => {
  const msValue = ms(expiresIn as ms.StringValue);
  if (typeof msValue === 'undefined') {
    throwError(`Invalid expiresIn value: ${expiresIn}`);
  }
  return msValue;
};

export const getPagination = async <T extends ObjectLiteral>(
  builder: SelectQueryBuilder<T>,
  page: number,
  limit: number,
  orderBy: string = 'id',
  order: 'ASC' | 'DESC' = 'DESC',
) => {
  if (limit === -1) {
    const items = await builder.orderBy(orderBy, order).getMany();
    return { items, total: items.length };
  } else {
    const skip = (page - 1) * limit;
    builder.orderBy(orderBy, order).skip(skip).take(limit);
    const [items, total] = await builder.getManyAndCount();
    return { items, total };
  }
};

export const getBaseDirectory = (): string => {
  return process.cwd();
};

export const getUploadDirectory = (subPath: string = ''): string => {
  const uploadDir = path.join(getBaseDirectory(), 'uploads', subPath);
  createDirectoryIfNotExists(uploadDir);
  return uploadDir;
};

export const createDirectoryIfNotExists = (dir: string) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
};

export const fileExists = (filePath: string): boolean => {
  return fs.existsSync(filePath);
};

export const deleteFileIfExists = (filePath: string) => {
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
};

export const moveFile = (source: string, destination: string) => {
  fs.renameSync(source, destination);
};

export const copyFile = (source: string, destination: string) => {
  fs.copyFileSync(source, destination);
};

export const getFileSizeInMB = (filePath: string): number => {
  const stats = fs.statSync(filePath);
  return stats.size / (1024 * 1024);
};

export const getUploadTempDirectory = (): string => {
  const tempDir = path.join(getBaseDirectory(), 'uploads', 'temp');
  createDirectoryIfNotExists(tempDir);
  return tempDir;
};

export const saveBufferFileToTempDirectory = (
  buffer: Buffer,
  originalName: string,
): string => {
  const tempDir = getUploadTempDirectory();
  const filename = uuidv4() + path.extname(originalName);
  const filePath = path.join(tempDir, filename);
  fs.writeFileSync(filePath, buffer);
  return filePath;
};

export const uuidv4 = (): string => {
  return uuidv4lib();
};

export const isValidEmail = (email: string): boolean => {
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  return emailRegex.test(email);
};

export const randomStr = (
  length: number = 10,
  type: 'alphanumeric' | 'numeric' | 'alphabetic' = 'alphanumeric',
): string => {
  let chars = '';
  if (type === 'alphanumeric') {
    chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  } else if (type === 'numeric') {
    chars = '0123456789';
  } else if (type === 'alphabetic') {
    chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  }
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};

export const dateNow = (): dayjs.Dayjs => {
  return dayjs();
};

export const isValidDate = (
  dateStr: string,
  format: string = DATE_F_VN,
): boolean => {
  return dayjs(dateStr, format, true).isValid();
};

export const strToDate = (
  dateStr: string,
  format: string = DATE_F_VN,
): dayjs.Dayjs | null => {
  const date = dayjs(dateStr, format, true);
  return date.isValid() ? date : null;
};

export const dayjsFromDate = (date: Date): dayjs.Dayjs => {
  return dayjs(date);
};

export const parseDateRange = (
  dateRangeStr: string,
  options: { format: string; separator: string } = {
    format: DATE_F_VN,
    separator: ' - ',
  },
): { start: dayjs.Dayjs; end: dayjs.Dayjs } | null => {
  const format = options?.format || DATE_F_VN;
  const separator = options?.separator || ' - ';
  const [startStr, endStr] = dateRangeStr.split(separator);
  const start = dayjs(startStr, format, true);
  const end = dayjs(endStr, format, true);
  if (start.isValid() && end.isValid()) {
    return { start, end };
  }
  return null;
};
