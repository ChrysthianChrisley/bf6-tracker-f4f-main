import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { PlayerInfo } from 'src/database/Typeorm/entities/player.entity';

require('dotenv').config()

class ConfigService {
    constructor(private env: { [k: string]: string | undefined }) { }

    private getValue(key: string, throwOnMissing = true) {
        const value = this.env[key];
        if (!value && throwOnMissing) {
            throw new Error(`[Config] - missing env.[${key}]`)
        }

        return value;
    }

    public ensureValues(keys: string[]) {
        keys.forEach(k => this.getValue(k))
        return this;
    }

    public getPort() {
        return this.getValue('PORT');
    }

    public isProduction() {
        const mode = this.getValue("MODE");
        return mode != 'DEV';
    }

    public getTypeOrmConfig(): TypeOrmModuleOptions {
        return {
            type: 'postgres',
            host: this.getValue('POSTGRES_HOST'),
            port: parseInt(this.getValue('POSTGRES_PORT') ?? '8080'),
            username: this.getValue('POSTGRES_USER'),
            password: this.getValue('POSTGRES_PASSWORD'),
            database: this.getValue('POSTGRES_DATABASE'),
            entities: [PlayerInfo],
            migrationsTableName: 'migration',
            migrations: ['src/migrations/*.ts'],
            ssl: this.isProduction() ? { rejectUnauthorized: false } : false,
            synchronize: true,
        };
    }

    public getPlayerRefreshConfig() {
        return {
            archiveOnFail: Boolean(this.getValue('ARCHIVE_ON_FAIL', false) ?? false),
            batchSize: parseInt(this.getValue('PLAYER_REFRESH_BATCH_SIZE', false) ?? '15'),
            concurrency: parseInt(this.getValue('PLAYER_REFRESH_CONCURRENCY', false) ?? '2'),
            baseDelayMs: parseInt(this.getValue('PLAYER_REFRESH_BASE_DELAY_MS', false) ?? '1200'),
            jitterMs: parseInt(this.getValue('PLAYER_REFRESH_JITTER_MS', false) ?? '400'),
            maxBackoffMs: parseInt(this.getValue('PLAYER_REFRESH_MAX_BACKOFF_MS', false) ?? '300000'),
            playerRefreshIntervalMs: parseInt(this.getValue('PLAYER_REFRESH_INTERVAL_MS', false) ?? '300000')
        };
    }

    public getGoogleSheetAuth(): {
        sheetId: string;
        clientEmail: string;
        privateKey: string;
    } {
        const sheetId = this.getValue('GOOGLE_SHEETS_ID') ?? '';
        const clientEmail = this.getValue('GOOGLE_CLIENT_EMAIL') ?? '';
        const privateKeyBase64 = this.getValue('GOOGLE_PRIVATE_KEY_BASE_64', true);

        if (!privateKeyBase64) {
            throw new Error('[Config] - missing env.[GOOGLE_PRIVATE_KEY_BASE_64]');
        }

        const privateKey = Buffer.from(privateKeyBase64, 'base64').toString('utf8');

        return {
            sheetId,
            clientEmail,
            privateKey,
        };
    }
}

const configService = new ConfigService(process.env)
    .ensureValues([
        'POSTGRES_HOST',
        'POSTGRES_PORT',
        'POSTGRES_USER',
        'POSTGRES_PASSWORD',
        'POSTGRES_DATABASE'
    ]);

export { configService }