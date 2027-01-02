import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';
import { PrismaModule } from './prisma/prisma.module';
import { StorageModule } from './storage/storage.module';
import { EventsModule } from './events/events.module';
import { QueuesModule } from './queues/queues.module';
import { PlansModule } from './plans/plans.module';
import { AuthModule } from './auth/auth.module';
import { WhatsappModule } from './whatsapp/whatsapp.module';
import { DevicesModule } from './devices/devices.module';
import { MessagesModule } from './messages/messages.module';
import { CampaignsModule } from './campaigns/campaigns.module';
import { AutomationModule } from './automation/automation.module';
import { TemplatesModule } from './templates/templates.module';
import { PublicApiModule } from './public-api/public-api.module';
import { ErpBridgeModule } from './erp-bridge/erp-bridge.module';
import { HealthModule } from './health/health.module';
import { AdminModule } from './admin/admin.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../.env'],
    }),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const password = config.get<string>('REDIS_PASSWORD');
        return {
          connection: {
            host: config.get<string>('REDIS_HOST', '127.0.0.1'),
            port: Number(config.get<string>('REDIS_PORT', '6379')),
            ...(password ? { password } : {}),
            maxRetriesPerRequest: null,
            reconnectOnError: (err: Error) => err.message.includes('READONLY'),
          },
        };
      },
    }),
    PrismaModule,
    StorageModule,
    EventsModule,
    QueuesModule,
    PlansModule,
    AuthModule,
    WhatsappModule,
    DevicesModule,
    MessagesModule,
    CampaignsModule,
    AutomationModule,
    TemplatesModule,
    PublicApiModule,
    ErpBridgeModule,
    HealthModule,
    AdminModule,
  ],
})
export class AppModule {}
