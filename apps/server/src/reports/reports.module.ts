import { Module } from '@nestjs/common';
import { INQUIRY_IMAGE_BASE_URL, readInquiryImageBaseUrl } from '../inquiries/inquiries.config.js';
import { JavaApiModule } from '../java-api/java-api.module.js';
import { ReportReader } from './report-reader.js';
import { ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';

@Module({
  imports: [JavaApiModule],
  controllers: [ReportsController],
  providers: [
    { provide: INQUIRY_IMAGE_BASE_URL, useFactory: () => readInquiryImageBaseUrl(process.env.INQUIRY_IMAGE_BASE_URL) },
    ReportReader,
    ReportsService,
  ],
})
export class ReportsModule {}
