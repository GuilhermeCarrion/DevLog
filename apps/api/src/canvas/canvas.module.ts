import {
  Body,
  Controller,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Put,
  Query,
} from '@nestjs/common';
import { IsJSON, IsOptional, IsString, MaxLength } from 'class-validator';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';

class SaveCanvasDto {
  @IsJSON()
  @MaxLength(500_000)
  data: string;
}

class CanvasQueryDto {
  @IsOptional()
  @IsString()
  projectId?: string; // ausente = quadro central
}

@Injectable()
export class CanvasService {
  constructor(private readonly prisma: PrismaService) {}

  private async find(userId: string, projectId?: string) {
    if (projectId) {
      const project = await this.prisma.project.findFirst({
        where: { id: projectId, userId },
        select: { id: true },
      });
      if (!project) throw new NotFoundException('Projeto não encontrado');
    }
    return this.prisma.canvas.findFirst({
      where: { userId, projectId: projectId ?? null },
    });
  }

  async get(userId: string, projectId?: string) {
    const canvas = await this.find(userId, projectId);
    return { data: canvas?.data ?? null };
  }

  async save(userId: string, projectId: string | undefined, data: string) {
    const canvas = await this.find(userId, projectId);
    if (canvas) {
      await this.prisma.canvas.update({
        where: { id: canvas.id },
        data: { data },
      });
    } else {
      await this.prisma.canvas.create({
        data: { userId, projectId: projectId ?? null, data },
      });
    }
    return { ok: true };
  }
}

@Controller('canvas')
export class CanvasController {
  constructor(private readonly canvas: CanvasService) {}

  @Get()
  get(@CurrentUser() u: AuthUser, @Query() q: CanvasQueryDto) {
    return this.canvas.get(u.id, q.projectId);
  }

  @Put()
  save(
    @CurrentUser() u: AuthUser,
    @Query() q: CanvasQueryDto,
    @Body() dto: SaveCanvasDto,
  ) {
    return this.canvas.save(u.id, q.projectId, dto.data);
  }
}

@Module({ controllers: [CanvasController], providers: [CanvasService] })
export class CanvasModule {}
