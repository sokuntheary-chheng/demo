import {
  CanActivate,
  ExecutionContext,
  Injectable,
  SetMetadata,
  UseGuards,
  applyDecorators,
  createParamDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRole } from '@where2open/contracts';
import type { Request } from 'express';
import { ApiError } from '../common/api-error.js';
import { IdentityService, type AuthContext } from './identity.service.js';

export const SESSION_COOKIE = 'w2o_session';
const ROLES_KEY = 'required-roles';

export type AuthedRequest = Request & { auth?: AuthContext };

export function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of (header ?? '').split(';')) {
    const index = part.indexOf('=');
    if (index > 0 && part.slice(0, index).trim() === name) return decodeValue(part.slice(index + 1).trim());
  }
  return undefined;
}

/** A value that is not valid percent-encoding is no session at all, not a server error. */
function decodeValue(value: string): string | undefined {
  try {
    return decodeURIComponent(value);
  } catch {
    return undefined;
  }
}

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly identity: IdentityService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const token = readCookie(req.headers.cookie, SESSION_COOKIE);
    const auth = token ? await this.identity.authenticate(token) : null;
    if (!auth) throw new ApiError(401, 'unauthenticated', 'Sign in to continue.');
    const roles = this.reflector.get<UserRole[] | undefined>(ROLES_KEY, context.getHandler());
    if (roles && !roles.includes(auth.user.role))
      throw new ApiError(403, 'forbidden', 'You do not have access to this.');
    req.auth = auth;
    return true;
  }
}

/** Requires a signed-in user, optionally with one of the given roles. */
export function Authenticated(...roles: UserRole[]) {
  return applyDecorators(SetMetadata(ROLES_KEY, roles.length ? roles : undefined), UseGuards(SessionGuard));
}

export const Auth = createParamDecorator((_data: unknown, context: ExecutionContext): AuthContext => {
  const auth = context.switchToHttp().getRequest<AuthedRequest>().auth;
  if (!auth) throw new ApiError(401, 'unauthenticated', 'Sign in to continue.');
  return auth;
});
