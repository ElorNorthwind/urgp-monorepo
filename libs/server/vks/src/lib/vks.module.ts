import { Module } from '@nestjs/common';
import { DatabaseModule } from '@urgp/server/database';

import { VksController } from './vks.controller';

import { HttpModule } from '@nestjs/axios';
import { VksService } from './vks.service';
import * as https from 'https'; // Import https module
import { DgiAnalyticsModule } from '@urgp/server/dgi-analytics';
import { SudirModule } from '@urgp/server/sudir';
import { DatalenseService } from './datalense.service';

@Module({
  imports: [
    DatabaseModule,
    DgiAnalyticsModule,
    HttpModule.register({
      httpsAgent: new https.Agent({
        rejectUnauthorized: false,
        keepAlive: true,
      }),
    }),
    SudirModule,
  ],
  providers: [VksService, DatalenseService],
  controllers: [VksController],
  exports: [VksService],
})
export class VksModule {}
