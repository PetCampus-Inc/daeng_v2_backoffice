import { Module } from '@nestjs/common';
import { JavaApiModule } from '../java-api/java-api.module.js';
import { ServiceAdminController } from './service-admin.controller.js';
import { ServiceAdminService } from './service-admin.service.js';
import { KindergartenImportService } from './kindergarten-import.service.js';
import { ServiceMembersReader } from './members-reader.js';
import { ServiceOverviewReader } from './overview-reader.js';
import { ServiceSchoolsReader } from './schools-reader.js';
import { ServiceVerificationsReader } from './verifications-reader.js';

@Module({
  imports: [JavaApiModule],
  controllers: [ServiceAdminController],
  providers: [
    ServiceOverviewReader,
    ServiceMembersReader,
    ServiceSchoolsReader,
    ServiceVerificationsReader,
    ServiceAdminService,
    KindergartenImportService,
  ],
})
export class ServiceAdminModule {}
