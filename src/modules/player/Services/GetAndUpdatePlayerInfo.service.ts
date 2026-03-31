import { Repository } from "typeorm";
import { InjectRepository } from "@nestjs/typeorm";
import { Injectable, Logger } from "@nestjs/common";
import { configService } from "src/config/config.service";
import { ArchivedReason, PlayerInfo } from "src/database/Typeorm/entities/player.entity";
import { ThrottleError } from "src/infrastructure/errors/ThrottleError";
import { GetPlayerInfoUseCase, PlayerInfoResult } from "./GetPlayerInfo.service";
import { rand, runWithConcurrency, sleep } from "src/infrastructure/helpers/helpers.functions";


@Injectable()
export class GetAndUpdatePlayerInfoUseCase {
    private readonly logger = new Logger(GetAndUpdatePlayerInfoUseCase.name, { timestamp: true });

    private readonly ARCHIVE_ON_FAIL: boolean;
    private readonly CONCURRENCY: number;
    private readonly BASE_DELAY_MS: number;
    private readonly JITTER_MS: number;


    constructor(
        @InjectRepository(PlayerInfo)
        private readonly repo: Repository<PlayerInfo>,
        private readonly getPlayerInfoUseCase: GetPlayerInfoUseCase,
    ) {
        const conf = configService.getPlayerRefreshConfig();
        this.ARCHIVE_ON_FAIL = conf.archiveOnFail;
        this.CONCURRENCY = conf.concurrency;
        this.BASE_DELAY_MS = conf.baseDelayMs;
        this.JITTER_MS = conf.jitterMs;
    }

    async handleOne({ playerId }): Promise<PlayerInfoResult> {

        const result = await this.getPlayerInfoUseCase.handle({ playerId })


        if (!result.ok) {
            const tag = result.reason === ArchivedReason.NOT_FOUND ? 'NotFound' :
                result.reason === ArchivedReason.PRIVATE ? 'Private' : 'Error';
            this.logger.warn(`[${tag}] ${result.playerId} (${result.code ?? 'N/A'}) - ${result.message ?? ''}`);

            const setField = {
                updatedAt: () => 'CURRENT_TIMESTAMP',
            }

            if (this.ARCHIVE_ON_FAIL && (result.reason === ArchivedReason.NOT_FOUND || result.reason === ArchivedReason.PRIVATE)) {
                setField['isArchived'] = true;
                setField['archivedReason'] = result.reason
            }

            await this.repo.createQueryBuilder()
                .update(PlayerInfo)
                .set(setField)
                .where('id = :id', { id: result.playerId })
                .execute();

            return result;
        }

        await this.repo.upsert(
            [{
                id: result.playerId.toString(),
                playerName: result.playerName,
                kd: result.kd,
                kills: result.kills,
                assists: result.assists,
                revives: result.revives,
                playedHours: result.playedHours,
                matches: result.matches,
                level: result.level,
            }],
            ['id'],
        );
        return result;

    }

    async handle(ids: string[]): Promise<PlayerInfoResult[]> {
        const tasks = ids.map((playerId, i) => async () => {
            await sleep(this.BASE_DELAY_MS * i + rand(0, this.JITTER_MS));
            try {
                return await this.handleOne({ playerId });
            } catch (e: any) {
                if (e instanceof ThrottleError) throw e;
                this.logger.error(`Falha no player ${playerId}: ${e?.message || e}`);
                return { ok: false as const, reason: ArchivedReason.UNKNOWN, playerId, message: String(e?.message ?? e) };
            }
        });

        return runWithConcurrency(tasks, this.CONCURRENCY);
    }
}