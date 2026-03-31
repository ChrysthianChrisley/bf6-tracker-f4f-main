import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { PlayerController } from "./player.controller";
import { GetPlayerInfoUseCase } from "./Services/GetPlayerInfo.service";
import { PlayerRefreshScheduler } from "./Jobs/PlayerRefresh.scheduler";
import { PlayerInfo } from "src/database/Typeorm/entities/player.entity";
import { GetAndUpdatePlayerInfoUseCase } from "./Services/GetAndUpdatePlayerInfo.service";
import { ConfigModule } from "@nestjs/config";


@Module({
    imports: [
        TypeOrmModule.forFeature([PlayerInfo]),
        ConfigModule
    ],
    providers: [GetPlayerInfoUseCase, GetAndUpdatePlayerInfoUseCase, PlayerRefreshScheduler],
    controllers: [PlayerController],
    exports: [GetPlayerInfoUseCase]
})
export class PlayerModule { }