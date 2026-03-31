import { LessThan, Repository } from "typeorm";
import { InjectRepository } from "@nestjs/typeorm";
import { configService } from "src/config/config.service";
import { sleep } from "src/infrastructure/helpers/helpers.functions";
import { ArchivedReason, PlayerInfo } from "src/database/Typeorm/entities/player.entity";
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { GetAndUpdatePlayerInfoUseCase } from "../Services/GetAndUpdatePlayerInfo.service";


@Injectable()
export class PlayerRefreshScheduler implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(PlayerRefreshScheduler.name, { timestamp: true });

    private readonly BATCH_SIZE: number;
    private readonly MAX_BACKOFF_MS: number;
    private readonly PLAYER_REFRESH_INTERVAL_MS: number;

    private stop = false;
    private backoffUntil = 0;
    private isRunning = false;

    constructor(
        @InjectRepository(PlayerInfo)
        private readonly repo: Repository<PlayerInfo>,
        private readonly getAndUpdatePlayerInfoUseCase: GetAndUpdatePlayerInfoUseCase,
    ) {
        const conf = configService.getPlayerRefreshConfig();

        this.BATCH_SIZE = conf.batchSize;
        this.MAX_BACKOFF_MS = conf.maxBackoffMs;
        this.PLAYER_REFRESH_INTERVAL_MS = conf.playerRefreshIntervalMs;

        console.table(conf);
    }


    async onModuleInit() {
        this.logger.log('Player Refresh Scheduler iniciado');
        this.loop();
    }

    async onModuleDestroy() {
        this.stop = true;
        this.logger.warn('Player Refresh Scheduler parado');
    }


    private async loop() {
        while (!this.stop) {
            const start = Date.now();
            try {
                if (!this.isRunning) {
                    this.isRunning = true;
                    await this.run();
                }
            } catch (err) {
                this.logger.error('Erro no ciclo principal:', err);
            } finally {
                this.isRunning = false;
            }

            const duration = Math.round((Date.now() - start) / 1000);
            this.logger.log(`Ciclo finalizado em ${duration}s, aguardando 5 minutos...`);

            await sleep(this.PLAYER_REFRESH_INTERVAL_MS);
        }
    }

    async run() {
        const now = Date.now();
        if (now < this.backoffUntil) {
            const waitMs = this.backoffUntil - now;
            this.logger.warn(`Em backoff por ${waitMs}ms devido a 429 anterior`);
            await sleep(waitMs);
            return;
        }

        try {
            const fiveHoursAgo = new Date(Date.now() - 5 * 60 * 60 * 1000);


            const players = await this.repo.find({
                select: ['id'],
                where: [{ isArchived: false }, { isArchived: true, archivedReason: ArchivedReason.PRIVATE, updatedAt: LessThan(fiveHoursAgo) }],
                order: { updatedAt: 'ASC' as any },
                take: this.BATCH_SIZE,
            });

            if (!players.length) {
                this.logger.log('Nenhum player pendente de atualização');
                return;
            }

            this.logger.log(`Atualizando ${players.length} players...`);

            const ids = players.map((p) => p.id.toString());

            await this.getAndUpdatePlayerInfoUseCase.handle(ids);

            this.logger.log('Ciclo de atualização concluído');
        } catch (err: any) {
            if (err.status === 429) {
                const pause = Math.min(err.retryAfterMs ?? 10_000, this.MAX_BACKOFF_MS);
                this.backoffUntil = Date.now() + pause;
                this.logger.warn(`429 detectado → backoff global por ${pause}ms`);
            } else {
                this.logger.error(`Erro no ciclo: ${err?.message || err}`);
            }
        }

    }
}
