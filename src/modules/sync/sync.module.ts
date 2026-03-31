import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SyncController } from './sync.controller';
import { PlayerInfo } from 'src/database/Typeorm/entities/player.entity';
import { SyncDatabaseWithSheetScheduler } from './Jobs/SheetSync.scheduler';
import { SyncDatabaseWithSheetUseCase } from './Services/SyncDatabaseWithSheet.service';
;

@Module({
    imports: [
        TypeOrmModule.forFeature([PlayerInfo]),
    ],
    providers: [SyncDatabaseWithSheetUseCase, SyncDatabaseWithSheetScheduler],
    controllers: [SyncController],
})
export class SyncModule { }