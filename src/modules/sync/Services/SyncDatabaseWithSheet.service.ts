import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { GoogleSpreadsheet } from 'google-spreadsheet';
import { JWT } from 'google-auth-library';
import { configService } from 'src/config/config.service';
import { PlayerInfo } from 'src/database/Typeorm/entities/player.entity';

type AddRemoveResult = {
    dryRun: boolean;
    toInsert: string[];
    toDelete: string[];
    duplicatesInSheet: Array<{ id: string; count: number }>;
    totals: { sheet: number; db: number; insert: number; delete: number };
};

@Injectable()
export class SyncDatabaseWithSheetUseCase {
    private readonly logger = new Logger(SyncDatabaseWithSheetUseCase.name);

    constructor(
        @InjectRepository(PlayerInfo)
        private readonly repo: Repository<PlayerInfo>,
    ) { }

    private getAuth() {
        const { clientEmail, privateKey } = configService.getGoogleSheetAuth();
        return new JWT({
            email: clientEmail,
            key: privateKey,
            scopes: ['https://www.googleapis.com/auth/spreadsheets'],
        });
    }

    private normalizeId(v: unknown): string | null {
        const s = String(v ?? '').trim();
        if (!s) return null;
        if (!/^\d+$/.test(s)) return null;
        return s;
    }

    private findDuplicates(ids: string[]) {
        const map = new Map<string, number>();
        for (const id of ids) map.set(id, (map.get(id) ?? 0) + 1);
        return [...map.entries()]
            .filter(([, c]) => c > 1)
            .map(([id, count]) => ({ id, count }));
    }

    private async readSheetIds(sheetId: string, tabTitle: string): Promise<string[]> {
        const doc = new GoogleSpreadsheet(sheetId, this.getAuth());
        await doc.loadInfo();

        const sheet = doc.sheetsByTitle[tabTitle];
        if (!sheet) throw new Error(`Aba "${tabTitle}" não encontrada.`);

        const rows = await sheet.getRows({ offset: 0 });
        const ids: string[] = [];
        for (const r of rows) {
            const id = this.normalizeId((r as any)._rawData?.[2]);
            if (id) ids.push(id);
        }
        return ids;
    }


    async handle(params: {
        sheetId?: string;
        tabTitle: string;
        dryRun?: boolean;
        chunkSize?: number;
    }): Promise<AddRemoveResult> {
        const { sheetId: sheetIdParam, tabTitle, dryRun = true, chunkSize = 500 } = params;

        const { sheetId: defaultSheetId } = configService.getGoogleSheetAuth();
        const sheetId = sheetIdParam ?? defaultSheetId;

        const sheetIdsRaw = await this.readSheetIds(sheetId, tabTitle);
        const duplicates = this.findDuplicates(sheetIdsRaw);

        const uniqueSheetIds = [...new Set(sheetIdsRaw.map(id => String(id)))];

        const dbRows = await this.repo.find({ select: ['id'] });
        const dbIds = [...new Set(dbRows.map(r => String(r.id)))];


        const sheetSet = new Set(uniqueSheetIds);
        const dbSet = new Set(dbIds);


        const toInsert = uniqueSheetIds.filter(id => !dbSet.has(id));
        const toDelete = dbIds.filter(id => !sheetSet.has(id));

        const result: AddRemoveResult = {
            dryRun,
            toInsert,
            toDelete,
            duplicatesInSheet: duplicates,
            totals: {
                sheet: uniqueSheetIds.length,
                db: dbIds.length,
                insert: toInsert.length,
                delete: toDelete.length,
            },
        };

        if (dryRun) return result;

        await this.repo.manager.transaction(async (trx) => {
            const r = trx.getRepository(PlayerInfo);

            const yesterday = new Date();
            yesterday.setDate(yesterday.getDate() - 1);

            for (let i = 0; i < toInsert.length; i += chunkSize) {
                const batch = toInsert.slice(i, i + chunkSize);
                if (batch.length) {
                    await r.insert(batch.map((id) => ({ id, updatedAt: yesterday } as Partial<PlayerInfo>)));
                }
            }

            for (let i = 0; i < toDelete.length; i += chunkSize) {
                const batch = toDelete.slice(i, i + chunkSize);
                if (batch.length) {
                    const ids = batch.map((v) => Number(v));

                    await r
                        .createQueryBuilder()
                        .delete()
                        .from(PlayerInfo)
                        .where('id IN (:...ids)', { ids })
                        .execute();
                }
            }

            if (toInsert.length) {
                const doc = new GoogleSpreadsheet(sheetId, this.getAuth());
                await doc.loadInfo();
                const sheet = doc.sheetsByTitle[tabTitle];
                if (!sheet) throw new Error(`Aba "${tabTitle}" não encontrada.`);

                const rows = await sheet.getRows({ offset: 0 });

                const toInsertSet = new Set(toInsert.map(String));

                const rowsToMark: number[] = [];
                for (const row of rows) {
                    const ea = this.normalizeId((row as any)._rawData?.[2]);
                    if (ea && toInsertSet.has(ea)) {
                        const rn = (row as any).rowNumber ?? (row as any)._rowNumber;
                        if (typeof rn === 'number') rowsToMark.push(rn);
                    }
                }

                if (rowsToMark.length) {
                    const min = Math.min(...rowsToMark);
                    const max = Math.max(...rowsToMark);
                    await sheet.loadCells(`D${min}:D${max}`);

                    for (const rn of rowsToMark) {
                        const cell = sheet.getCell(rn - 1, 3);
                        cell.value = '✅';
                    }
                    await sheet.saveUpdatedCells();
                }
            }
        });

        this.logger.log(`Aplicado: inserted=${toInsert.length} | deleted=${toDelete.length}`);
        return result;
    }
}
