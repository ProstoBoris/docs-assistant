import { Module } from '@nestjs/common';
import { DocumentsModule } from '../documents/documents.module.js';
import { DemoService } from './demo.service.js';

@Module({
  imports: [DocumentsModule],
  providers: [DemoService],
})
export class DemoModule {}
