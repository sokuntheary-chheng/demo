var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, SetMetadata, UseGuards, applyDecorators, createParamDecorator, } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiError } from '../common/api-error.js';
import { IdentityService } from './identity.service.js';
export const SESSION_COOKIE = 'w2o_session';
const ROLES_KEY = 'required-roles';
export function readCookie(header, name) {
    for (const part of (header ?? '').split(';')) {
        const index = part.indexOf('=');
        if (index > 0 && part.slice(0, index).trim() === name)
            return decodeURIComponent(part.slice(index + 1).trim());
    }
    return undefined;
}
let SessionGuard = class SessionGuard {
    identity;
    reflector;
    constructor(identity, reflector) {
        this.identity = identity;
        this.reflector = reflector;
    }
    async canActivate(context) {
        const req = context.switchToHttp().getRequest();
        const token = readCookie(req.headers.cookie, SESSION_COOKIE);
        const auth = token ? await this.identity.authenticate(token) : null;
        if (!auth)
            throw new ApiError(401, 'unauthenticated', 'Sign in to continue.');
        const roles = this.reflector.get(ROLES_KEY, context.getHandler());
        if (roles && !roles.includes(auth.user.role))
            throw new ApiError(403, 'forbidden', 'You do not have access to this.');
        req.auth = auth;
        return true;
    }
};
SessionGuard = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [IdentityService,
        Reflector])
], SessionGuard);
export { SessionGuard };
export function Authenticated(...roles) {
    return applyDecorators(SetMetadata(ROLES_KEY, roles.length ? roles : undefined), UseGuards(SessionGuard));
}
export const Auth = createParamDecorator((_data, context) => {
    const auth = context.switchToHttp().getRequest().auth;
    if (!auth)
        throw new ApiError(401, 'unauthenticated', 'Sign in to continue.');
    return auth;
});
//# sourceMappingURL=session.guard.js.map