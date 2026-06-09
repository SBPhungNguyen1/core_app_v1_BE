import {
  Controller,
  FileTypeValidator,
  MaxFileSizeValidator,
  ParseFilePipe,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import 'multer';
import * as fs from 'fs';
import * as path from 'path';
import {
  createDirectoryIfNotExists,
  getBaseDirectory,
  uuidv4,
} from 'src/common/helpers';

const getUploadTempDirectory = () => {
  const tempDir = path.join(getBaseDirectory(), 'uploads', 'temp');
  createDirectoryIfNotExists(tempDir);
  return tempDir;
};

@Controller('upload')
@ApiTags('Upload')
@ApiBearerAuth()
export class UploadController {
  @Post('image')
  @UseInterceptors(FileInterceptor('file_upload'))
  @ApiOperation({ summary: 'Upload image' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file_upload'],
      properties: {
        file_upload: {
          type: 'string',
          format: 'binary',
          description: 'PNG, JPG, or JPEG image up to 2MB',
        },
      },
    },
  })
  uploadImage(
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: 2 * 1024 * 1024 }), // 2MB
          new FileTypeValidator({ fileType: /^image\/(png|jpeg|jpg)$/ }),
        ],
      }),
    )
    file: Express.Multer.File,
  ) {
    // Upload file to temp folder then return file info to client, client will call another API to move file from temp to final folder after processing
    const tempDir = getUploadTempDirectory();
    const filename = uuidv4() + path.extname(file.originalname);
    const filePath = path.join(tempDir, filename);

    fs.writeFileSync(filePath, file.buffer);

    return {
      filename,
      type: file.mimetype,
      size: file.size,
      url: `/uploads/temp/${filename}`,
    };
  }

  @Post('file')
  @UseInterceptors(FileInterceptor('file_upload'))
  @ApiOperation({ summary: 'Upload file' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file_upload'],
      properties: {
        file_upload: {
          type: 'string',
          format: 'binary',
          description: 'File up to 5MB',
        },
      },
    },
  })
  uploadFile(
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: 5 * 1024 * 1024 }), // 5MB
        ],
      }),
    )
    file: Express.Multer.File,
  ) {
    // Upload file to temp folder then return file info to client, client will call another API to move file from temp to final folder after processing
    const tempDir = getUploadTempDirectory();
    const filename = uuidv4() + path.extname(file.originalname);
    const filePath = path.join(tempDir, filename);

    fs.writeFileSync(filePath, file.buffer);

    return {
      filename,
      type: file.mimetype,
      size: file.size,
      url: `/uploads/temp/${filename}`,
    };
  }
}
