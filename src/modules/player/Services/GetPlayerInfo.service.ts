import { Injectable, Logger } from '@nestjs/common';
import { ArchivedReason } from 'src/database/Typeorm/entities/player.entity';
import { ThrottleError } from 'src/infrastructure/errors/ThrottleError';
import { PuppeteerService } from 'src/infrastructure/puppeteer/puppeteer.service';

type PlayerInfoOk = {
    ok: true;
    playerId: string;
    playerName: string;
    kd: number;
    kills: number;
    assists: number;
    revives: number;
    playedHours: number;
    matches: number;
    level: number;
};

type PlayerInfoFail = {
    ok: false;
    reason: ArchivedReason;
    code?: string;
    message?: string;
    playerId: string;
};

export type PlayerInfoResult = PlayerInfoOk | PlayerInfoFail;

const parseFailFromJson = (json: any, playerId: string): PlayerInfoFail | undefined => {
    const err = json?.errors?.[0];
    if (!err) return undefined;

    const code = String(err.code ?? '');
    const message = String(err.message ?? 'Unknown error');

    let reason: PlayerInfoFail['reason'] = ArchivedReason.UNKNOWN;
    if (code.includes('NotFound')) reason = ArchivedReason.NOT_FOUND;
    else if (code.includes('Private')) reason = ArchivedReason.PRIVATE;

    return { ok: false as const, reason, code, message, playerId };
}

@Injectable()
export class GetPlayerInfoUseCase {
    private logger = new Logger('GetPlayerInfo', { timestamp: true });

    constructor(
        private readonly puppeteer: PuppeteerService
    ) { }

    async handle({ playerId }): Promise<PlayerInfoResult> {
        const url = `https://api.tracker.gg/api/v2/bf6/standard/profile/ign/${playerId}`;

        try {

            const res = await this.puppeteer.withPage(async (page) => {
                await page.setExtraHTTPHeaders({
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36',
                    'Accept': 'application/json'
                });

                const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
                if (!resp) throw new Error('Sem resposta do endpoint');

                if (resp.status() === 429) {
                    const retryAfterHeader = resp.headers()['retry-after'];
                    const retryAfterMs = retryAfterHeader ? Number(retryAfterHeader) * 1000 : undefined;
                    throw new ThrottleError(`Too many requests for ${playerId}`, 429, retryAfterMs);
                }

                const raw = await resp.text();
                let json: any = undefined;

                try {
                    json = raw ? JSON.parse(raw) : undefined;
                } catch {

                }

                if (!resp.ok()) {
                    const failFromJson = parseFailFromJson(json, playerId);
                    if (failFromJson) return failFromJson;

                    return {
                        ok: false as const,
                        reason: ArchivedReason.UNKNOWN,
                        playerId,
                        code: `HTTP_${resp.status()}`,
                        message: raw?.slice(0, 300) || 'HTTP error',
                    };
                }

                const seg = json?.data?.segments?.[0] ?? {};
                const stats = seg?.stats ?? {};
                const name =
                    seg?.metadata?.platformUserHandle ??
                    json?.data?.platformInfo?.platformUserHandle ??
                    'Unknown';

                const num = (v: any) => {
                    const n = Number(v);
                    return isFinite(n) ? n : 0;
                };

                const ok: PlayerInfoOk = {
                    ok: true as const,
                    playerId,
                    playerName: String(name),
                    kd: num(stats.playerKd?.value),
                    kills: num(stats.playerKills?.value),
                    assists: num(stats.assists?.value),
                    revives: num(stats.revives?.value),
                    playedHours: Math.floor(num(stats.timePlayed?.value) / 3600),
                    matches: num(stats.matchesPlayed?.value),
                    level: num(stats.careerPlayerRank?.displayValue),
                };

                return ok;
            });

            return res;
        } catch (e: any) {
            if (e instanceof ThrottleError) throw e;

            this.logger.error(`Scrape error for ${playerId}: ${e?.message || e}`);
            return {
                ok: false,
                reason: ArchivedReason.UNKNOWN,
                message: e?.message || 'unknown',
                playerId,
            };
        }
    }
}