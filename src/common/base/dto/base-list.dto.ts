import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsString } from 'class-validator';
import { IsIn, IsInt, Min } from 'src/common/validations';

export class BaseListDto {
  @ApiProperty({ description: 'Page number', example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiProperty({
    description: 'Number of items per page (-1 unlimited)',
    example: 10,
  })
  @Type(() => Number)
  @IsInt()
  @Min(-1)
  limit: number = 10;

  @ApiProperty({ description: 'Sorting field', example: 'created_at' })
  @IsString()
  sort_by: string = 'created_at';

  @ApiProperty({
    description: 'Sorting order. ASC for ascending, DESC for descending',
    example: 'DESC',
  })
  @IsString()
  @IsIn(['ASC', 'DESC'])
  sort_order: 'ASC' | 'DESC' = 'DESC';
}
