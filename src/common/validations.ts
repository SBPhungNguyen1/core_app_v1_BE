import {
  IsBoolean as ClassIsBoolean,
  IsEmail as ClassIsEmail,
  IsIn as ClassIsIn,
  IsInt as ClassIsInt,
  IsNotEmpty as ClassIsNotEmpty,
  IsNumber as ClassIsNumber,
  IsOptional as ClassIsOptional,
  IsString as ClassIsString,
  IsUUID as ClassIsUUID,
  MaxLength as ClassMaxLength,
  MinLength as ClassMinLength,
  Min as ClassMin,
  Max as ClassMax,
  IsArray as ClassIsArray,
  registerDecorator,
  IsEnum as ClassIsEnum,
  ValidateIf as ClassValidateIf,
} from 'class-validator';
import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import { i18nValidationMessage } from 'nestjs-i18n';
import type { ValidationArguments, ValidationOptions } from 'class-validator';

dayjs.extend(customParseFormat);

type I18nValidationKey =
  | 'validation.IS_BOOLEAN'
  | 'validation.IS_EMAIL'
  | 'validation.IS_IN'
  | 'validation.IS_INT'
  | 'validation.IS_NOT_EMPTY'
  | 'validation.IS_NUMBER'
  | 'validation.IS_STRING'
  | 'validation.IS_UUID'
  | 'validation.IS_DATE_FORMAT'
  | 'validation.MAX_LENGTH'
  | 'validation.MIN_LENGTH'
  | 'validation.MIN'
  | 'validation.MAX'
  | 'validation.IS_ARRAY'
  | 'validation.COMPARE_FIELD'
  | 'validation.IS_ENUM';

const withI18nMessage = (
  key: I18nValidationKey,
  validationOptions?: ValidationOptions,
): ValidationOptions => ({
  ...validationOptions,
  message: validationOptions?.message ?? i18nValidationMessage(key),
});

export const IsNotEmpty = (validationOptions?: ValidationOptions) =>
  ClassIsNotEmpty(
    withI18nMessage('validation.IS_NOT_EMPTY', validationOptions),
  );

export const IsString = (validationOptions?: ValidationOptions) =>
  ClassIsString(withI18nMessage('validation.IS_STRING', validationOptions));

export const MaxLength = (max: number, validationOptions?: ValidationOptions) =>
  ClassMaxLength(
    max,
    withI18nMessage('validation.MAX_LENGTH', validationOptions),
  );

export const MinLength = (min: number, validationOptions?: ValidationOptions) =>
  ClassMinLength(
    min,
    withI18nMessage('validation.MIN_LENGTH', validationOptions),
  );

export const IsEmail = (
  options?: Parameters<typeof ClassIsEmail>[0],
  validationOptions?: ValidationOptions,
) =>
  ClassIsEmail(
    options,
    withI18nMessage('validation.IS_EMAIL', validationOptions),
  );

export const IsUUID = (
  version?: Parameters<typeof ClassIsUUID>[0],
  validationOptions?: ValidationOptions,
) =>
  ClassIsUUID(
    version,
    withI18nMessage('validation.IS_UUID', validationOptions),
  );

export const IsInt = (validationOptions?: ValidationOptions) =>
  ClassIsInt(withI18nMessage('validation.IS_INT', validationOptions));

export const IsNumber = (
  options?: Parameters<typeof ClassIsNumber>[0],
  validationOptions?: ValidationOptions,
) =>
  ClassIsNumber(
    options,
    withI18nMessage('validation.IS_NUMBER', validationOptions),
  );

export const IsBoolean = (validationOptions?: ValidationOptions) =>
  ClassIsBoolean(withI18nMessage('validation.IS_BOOLEAN', validationOptions));

export const IsIn = (
  values: readonly unknown[],
  validationOptions?: ValidationOptions,
) => ClassIsIn(values, withI18nMessage('validation.IS_IN', validationOptions));

export const IsOptional = (validationOptions?: ValidationOptions) =>
  ClassIsOptional(validationOptions);

export const Min = (min: number, validationOptions?: ValidationOptions) =>
  ClassMin(min, withI18nMessage('validation.MIN', validationOptions));

export const Max = (max: number, validationOptions?: ValidationOptions) =>
  ClassMax(max, withI18nMessage('validation.MAX', validationOptions));

export const IsArray = (validationOptions?: ValidationOptions) =>
  ClassIsArray(withI18nMessage('validation.IS_ARRAY', validationOptions));

export const IsEnum = (entity: object, validationOptions?: ValidationOptions) =>
  ClassIsEnum(entity, withI18nMessage('validation.IS_ENUM', validationOptions));

export const ValidateIfNotEmpty = (
  key: string,
  validationOptions?: ValidationOptions,
) =>
  ClassValidateIf(
    (o: { [key: string]: string | undefined | null }) =>
      o[key] !== undefined && o[key] !== '' && o[key] !== null,
    withI18nMessage('validation.IS_NOT_EMPTY', validationOptions),
  );

export const IsDateFormat =
  (format: string, validationOptions?: ValidationOptions): PropertyDecorator =>
  (object, propertyName) => {
    registerDecorator({
      name: 'isDateFormat',
      target: object.constructor,
      propertyName: propertyName.toString(),
      constraints: [format],
      options: withI18nMessage('validation.IS_DATE_FORMAT', validationOptions),
      validator: {
        validate(value: unknown, args: ValidationArguments) {
          const [dateFormat] = args.constraints as [string];

          return (
            typeof value === 'string' &&
            dayjs(value, dateFormat, true).isValid()
          );
        },
      },
    });
  };

export const CompareField =
  (
    relatedPropertyName: string,
    validationOptions?: ValidationOptions,
  ): PropertyDecorator =>
  (object, propertyName) => {
    registerDecorator({
      name: 'compareField',
      target: object.constructor,
      propertyName: propertyName.toString(),
      constraints: [relatedPropertyName],
      options: withI18nMessage('validation.COMPARE_FIELD', validationOptions),
      validator: {
        validate(value: unknown, args: ValidationArguments) {
          const [relatedProperty] = args.constraints as [string];
          const relatedValue = (args.object as Record<string, unknown>)[
            relatedProperty
          ];

          return value === relatedValue;
        },
      },
    });
  };
