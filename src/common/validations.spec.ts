import { validate } from 'class-validator';
import { DATE_F_VN } from './constants';
import { IsDateFormat } from './validations';

class DateFormatDto {
  @IsDateFormat(DATE_F_VN)
  date!: string;
}

describe('IsDateFormat', () => {
  const validateDate = async (date: string) => {
    const dto = new DateFormatDto();
    dto.date = date;

    return validate(dto);
  };

  it('accepts dates that match the provided format', async () => {
    await expect(validateDate('05/06/2026')).resolves.toHaveLength(0);
  });

  it('rejects dates that do not match the provided format strictly', async () => {
    await expect(validateDate('2026-06-05')).resolves.toHaveLength(1);
  });

  it('rejects invalid calendar dates', async () => {
    await expect(validateDate('31/02/2026')).resolves.toHaveLength(1);
  });
});
