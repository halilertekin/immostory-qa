import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { IntroOutroService } from './intro-outro.service';
import { DatabaseModule } from '../../database/database.module';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [ConfigModule, DatabaseModule, StorageModule],
  providers: [IntroOutroService],
  exports: [IntroOutroService],
})
export class IntroOutroModule {}
