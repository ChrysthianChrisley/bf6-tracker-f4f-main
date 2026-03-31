import { Controller, Get, Query } from '@nestjs/common';
import { SyncDatabaseWithSheetUseCase } from './Services/SyncDatabaseWithSheet.service';

@Controller('sync')
export class SyncController {
    constructor(private readonly service: SyncDatabaseWithSheetUseCase) { }

    @Get('by-sheet')
    async run(
        @Query('sheetId') sheetId: string,
        @Query('tab') tab: string,
        @Query('apply') apply = 'false',
    ) {
        const dryRun = apply !== 'true';
        return this.service.handle({
            sheetId,
            tabTitle: tab,
            dryRun,
        });
    }
}