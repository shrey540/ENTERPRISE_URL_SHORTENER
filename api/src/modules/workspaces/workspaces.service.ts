import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MembershipStatus, WorkspaceRole } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateWorkspaceDto } from './dto/create-workspace.dto';
import { InviteMemberDto } from './dto/invite-member.dto';

@Injectable()
export class WorkspacesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(ownerId: string, dto: CreateWorkspaceDto) {
    const slug = dto.slug.toLowerCase().trim();
    const existing = await this.prisma.workspace.findUnique({ where: { slug } });
    if (existing) {
      throw new BadRequestException('Workspace slug already taken');
    }

    const workspace = await this.prisma.workspace.create({
      data: {
        name: dto.name,
        slug,
        ownerId,
        memberships: {
          create: {
            userId: ownerId,
            role: WorkspaceRole.OWNER,
            status: MembershipStatus.ACTIVE,
          },
        },
      },
    });

    await this.audit.log({
      actorId: ownerId,
      action: 'workspace.create',
      resource: 'workspace',
      resourceId: workspace.id,
    });

    return workspace;
  }

  async listForUser(userId: string) {
    return this.prisma.workspace.findMany({
      where: {
        memberships: {
          some: { userId, status: MembershipStatus.ACTIVE },
        },
        isActive: true,
      },
      include: {
        memberships: {
          where: { userId },
          select: { role: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async get(workspaceId: string, userId: string) {
    await this.requireMembership(workspaceId, userId);
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      include: {
        memberships: {
          where: { status: MembershipStatus.ACTIVE },
          include: {
            user: {
              select: {
                id: true,
                email: true,
                displayName: true,
              },
            },
          },
        },
      },
    });
    if (!workspace) throw new NotFoundException('Workspace not found');
    return workspace;
  }

  async invite(workspaceId: string, actorId: string, dto: InviteMemberDto) {
    await this.requireRole(workspaceId, actorId, [
      WorkspaceRole.ADMIN,
      WorkspaceRole.OWNER,
    ]);

    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });
    if (!user) throw new NotFoundException('User not found');

    if (dto.role === WorkspaceRole.OWNER) {
      throw new BadRequestException('Cannot invite as OWNER');
    }

    const membership = await this.prisma.membership.upsert({
      where: {
        workspaceId_userId: { workspaceId, userId: user.id },
      },
      create: {
        workspaceId,
        userId: user.id,
        role: dto.role ?? WorkspaceRole.MEMBER,
        status: MembershipStatus.ACTIVE,
      },
      update: {
        role: dto.role ?? WorkspaceRole.MEMBER,
        status: MembershipStatus.ACTIVE,
      },
    });

    await this.audit.log({
      actorId,
      action: 'workspace.invite',
      resource: 'workspace',
      resourceId: workspaceId,
      metadata: { memberId: user.id, role: membership.role },
    });

    return membership;
  }

  async requireMembership(workspaceId: string, userId: string) {
    const membership = await this.prisma.membership.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
    });
    if (!membership || membership.status !== MembershipStatus.ACTIVE) {
      throw new ForbiddenException('Not a workspace member');
    }
    return membership;
  }

  async requireRole(
    workspaceId: string,
    userId: string,
    roles: WorkspaceRole[],
  ) {
    const membership = await this.requireMembership(workspaceId, userId);
    if (!roles.includes(membership.role)) {
      throw new ForbiddenException('Insufficient workspace permissions');
    }
    return membership;
  }
}
