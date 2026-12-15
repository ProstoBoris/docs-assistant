import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { AuthUser } from '../auth/auth-user.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { DemoReadOnlyGuard } from '../demo/demo-read-only.guard.js';
import type { DocumentResponse } from './document.response.js';
import { DocumentsService, type IncomingFile } from './documents.service.js';
import { MAX_UPLOAD_BYTES } from './file-types.js';

// No @Public(): every route here requires a signed-in user.
@Controller('documents')
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser): Promise<DocumentResponse[]> {
    return this.documents.list(user);
  }

  // Expects multipart/form-data with the file in a field named "file".
  // Larger files are cut off while streaming in and answered with 413,
  // so an oversized upload never fills the server's memory.
  @Post()
  @UseGuards(DemoReadOnlyGuard)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
    }),
  )
  upload(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: IncomingFile | undefined,
  ): Promise<DocumentResponse> {
    if (!file) {
      throw new BadRequestException('Attach a file in the "file" field');
    }
    return this.documents.upload(user, file);
  }

  // Answers 202: the document is queued, and its status shows the outcome.
  @Post(':id/reindex')
  @UseGuards(DemoReadOnlyGuard)
  @HttpCode(202)
  reindex(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<DocumentResponse> {
    return this.documents.reindex(user, id);
  }

  @Delete(':id')
  @UseGuards(DemoReadOnlyGuard)
  @HttpCode(204)
  delete(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.documents.delete(user, id);
  }
}
