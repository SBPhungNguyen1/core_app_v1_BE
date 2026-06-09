/* eslint-disable @typescript-eslint/no-unused-vars */
import {
  applyDecorators,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { UserEntity } from '../entities/user.entity';

type AuthenticatedRequest = Request & {
  user?: UserEntity;
};

class CheckPermissionGuard implements CanActivate {
  constructor(private readonly requiredPermissions: string[]) {}

  canActivate(context: ExecutionContext): boolean {
    // const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    // if (request.user?.is_admin === 1) {
    //   return true;
    // }
    // const userPermissions = request.user?.role?.permissions ?? [];

    // const hasPermission = this.requiredPermissions.every((permission) =>
    //   userPermissions.includes(permission),
    // );

    // if (!hasPermission) {
    //   throw new ForbiddenException('Permission denied');
    // }

    return true;
  }
}

export const CheckPermission = (...permissions: string[]) =>
  applyDecorators(UseGuards(new CheckPermissionGuard(permissions)));
