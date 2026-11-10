import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AgendaModule } from './agenda/agenda.module';
import { AppController } from './app.controller';
import { AuthModule } from './auth/auth.module';
import { CanvasModule } from './canvas/canvas.module';
import { CostsModule } from './costs/costs.module';
import { GroupsModule } from './groups/groups.module';
import { NotesModule } from './notes/notes.module';
import { PrismaModule } from './prisma/prisma.module';
import { ProjectsModule } from './projects/projects.module';
import { ReportsModule } from './reports/reports.module';
import { SessionsModule } from './sessions/sessions.module';
import { SummaryModule } from './summary/summary.module';
import { TagsModule } from './tags/tags.module';
import { TasksModule } from './tasks/tasks.module';
import { WalletModule } from './wallet/wallet.module';

@Module({
  imports: [
    // Lê o .env e disponibiliza via ConfigService em toda a aplicação
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    ProjectsModule,
    GroupsModule,
    TasksModule,
    SessionsModule,
    NotesModule,
    AgendaModule,
    TagsModule,
    CostsModule,
    ReportsModule,
    SummaryModule,
    WalletModule,
    CanvasModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
