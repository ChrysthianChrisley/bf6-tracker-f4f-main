import { PlayerInfoResult } from "./Services/GetPlayerInfo.service";
import { Controller, Get, Logger, Param, Query } from "@nestjs/common";
import { GetAndUpdatePlayerInfoUseCase } from "./Services/GetAndUpdatePlayerInfo.service";

@Controller('/player')
export class PlayerController {
    private readonly logger = new Logger(PlayerController.name, { timestamp: true });

    constructor(
        private readonly getAndUpdatePlayerInfoUseCase: GetAndUpdatePlayerInfoUseCase,
    ) { }

    @Get(':ids')
    async getAndUpdate(
        @Param('ids') idsParam: string,
        @Query('ids') idsQuery?: string
    ): Promise<PlayerInfoResult[]> {
        const ids = this.normalizeIds(idsQuery ?? idsParam);
        if (ids.length === 0) {
            this.logger.warn('Nenhum ID válido informado.');
            return [];
        }
        return this.getAndUpdatePlayerInfoUseCase.handle(ids);
    }


    @Get()
    async getByQuery(@Query('ids') idsQuery?: string): Promise<PlayerInfoResult[]> {
        const ids = this.normalizeIds(idsQuery ?? '');
        if (ids.length === 0) {
            this.logger.warn('Nenhum ID válido informado na query.');
            return [];
        }
        return this.getAndUpdatePlayerInfoUseCase.handle(ids);
    }

    private normalizeIds(raw: string): string[] {
        const parts = raw
            .split(/[,;\s]+/)
            .map((s) => s.trim())
            .filter(Boolean);

        const onlyDigits = parts.filter((s) => /^\d+$/.test(s));

        const seen = new Set<string>();
        return onlyDigits.filter((s) => (seen.has(s) ? false : (seen.add(s), true)));
    }
}


