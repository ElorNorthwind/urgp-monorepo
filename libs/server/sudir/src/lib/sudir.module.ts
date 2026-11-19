import { Module } from '@nestjs/common';
import { DatabaseModule } from '@urgp/server/database';
import { HttpModule } from '@nestjs/axios';
import { SudirController } from './sudir.controller';
import { SudirService } from './sudir.service';
import { AxiosLoggingInterceptor } from './helper/axiosLoggerInterceptor';
import { LegService } from './leg.service';

@Module({
  imports: [DatabaseModule, HttpModule],
  providers: [SudirService, LegService],
  controllers: [SudirController],
  exports: [SudirService],
})
export class SudirModule {}
