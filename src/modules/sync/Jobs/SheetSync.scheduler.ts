import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { configService } from 'src/config/config.service';
import { SyncDatabaseWithSheetUseCase } from '../Services/SyncDatabaseWithSheet.service';
import { sleep } from 'src/infrastructure/helpers/helpers.functions';

@Injectable()
export class SyncDatabaseWithSheetScheduler implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(SyncDatabaseWithSheetScheduler.name, { timestamp: true });

    private stop = false;
    private isRunning = false;

    private readonly PLAYER_REFRESH_INTERVAL_MS: number;

    constructor(
        private readonly service: SyncDatabaseWithSheetUseCase,
    ) {
        const conf = configService.getPlayerRefreshConfig();

        this.PLAYER_REFRESH_INTERVAL_MS = conf.playerRefreshIntervalMs;

        console.table({ playerRefreshIntervalMs: this.PLAYER_REFRESH_INTERVAL_MS });
    }

    async onModuleInit() {
        this.logger.log('SyncDatabaseWithSheetScheduler iniciado');
        this.loop();
    }

    async onModuleDestroy() {
        this.stop = true;
        this.logger.warn('SyncDatabaseWithSheetScheduler parado');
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
            this.logger.log(`Ciclo finalizado em ${duration}s, aguardando próximo ciclo (${this.PLAYER_REFRESH_INTERVAL_MS / 1000 / 60} min)...`);

            await sleep(this.PLAYER_REFRESH_INTERVAL_MS);
        }
    }

    private async run() {
        try {
            const { sheetId } = configService.getGoogleSheetAuth();
            const tab = 'IDs';

            if (!sheetId || !tab) {
                this.logger.warn('GOOGLE_SHEETS_ID ou GOOGLE_SHEETS_TAB não definidos; ciclo ignorado.');
                return;
            }

            this.logger.log('Iniciando sincronização da planilha com o banco...');
            const res = await this.service.handle({
                sheetId,
                tabTitle: tab,
                dryRun: false,
            });

            this.logger.log(
                `Sincronização concluída: inserted=${res.totals.insert} | deleted=${res.totals.delete} | sheet=${res.totals.sheet} | db=${res.totals.db}`,
            );
        } catch (err) {
            this.logger.error(
                `Falha ao sincronizar planilha -> banco: ${(err as Error).message}`,
                (err as Error).stack,
            );
        }
    }
}
