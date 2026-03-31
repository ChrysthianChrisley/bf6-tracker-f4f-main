import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { configService } from './config/config.service';
import { PlayerModule } from './modules/player/player.module';
import { PuppeteerModule } from './infrastructure/puppeteer/puppeteer.module';
import { SyncModule } from './modules/sync/sync.module';

@Module({
  imports: [
    ConfigModule.forRoot(),
    TypeOrmModule.forRoot(configService.getTypeOrmConfig()),
    ScheduleModule.forRoot(),
    PuppeteerModule,
    SyncModule,
    PlayerModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule { }
