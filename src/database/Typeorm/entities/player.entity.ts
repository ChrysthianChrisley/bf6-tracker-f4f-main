import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from "typeorm";

export enum ArchivedReason {
    PRIVATE = "private",
    NOT_FOUND = "not_found",
    UNKNOWN = "unknown",
}

@Entity('players_stats')
export class PlayerInfo {

    @PrimaryColumn({
        type: 'bigint',
        transformer: {
            to: (v: string | number | bigint) => v?.toString(),
            from: (v: string) => v,
        },
    })
    id: string;

    @Column({ name: 'player_name', type: 'varchar', length: 300, default: '' })
    playerName: string;

    @Column({ name: 'k_d', type: 'numeric', precision: 5, scale: 2, default: 0 })
    kd: number;

    @Column({ type: 'int', default: 0 })
    kills: number;

    @Column({ type: 'int', default: 0 })
    assists: number;

    @Column({ type: 'int', default: 0 })
    revives: number;

    @Column({ name: 'played_hours', type: 'int', default: 0 })
    playedHours: number;

    @Column({ name: 'matches', type: 'int', default: 0 })
    matches: number;

    @Column({ name: 'level', type: 'int', default: 0 })
    level: number;

    @CreateDateColumn({ name: 'created_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
    updatedAt: Date;

    @Column({ name: 'is_archived', type: 'boolean', default: false })
    isArchived: boolean;

    @Column({
        type: 'enum',
        enum: ArchivedReason,
        nullable: true
    })
    archivedReason: ArchivedReason;
}