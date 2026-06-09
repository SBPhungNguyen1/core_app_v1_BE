import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { createPublicKey } from 'crypto';
import type { JsonWebKey } from 'crypto';
import { Request } from 'express';
import { I18nService } from 'nestjs-i18n';
import { IS_PUBLIC_KEY } from 'src/common/decorators/is-public.decorator';
import { UserService } from '../user/user.service';
import { RoleService } from '../role/role.service';

export type KeycloakTokenPayload = {
  // Sub is user ID in Keycloak
  sub: string;
  iss?: string;
  aud?: string | string[];
  azp?: string;
  preferred_username?: string;
  email?: string;
  name?: string;
  realm_access?: {
    roles: string[];
  };
};

type JwtHeader = {
  alg?: string;
  kid?: string;
};

type Jwk = JsonWebKey & {
  kid?: string;
  alg?: string;
  use?: string;
};

type JwksResponse = {
  keys?: Jwk[];
};

@Injectable()
export class AuthGuard implements CanActivate {
  private readonly jwksCache = new Map<
    string,
    { key: string; expiresAt: number }
  >();

  constructor(
    private readonly jwtService: JwtService,
    private readonly userService: UserService,
    private readonly roleService: RoleService,
    private readonly i18n: I18nService,
    private readonly configService: ConfigService,
    private reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      // 💡 See this condition
      return true;
    }
    const request = context.switchToHttp().getRequest<Request>();
    const token = this.extractTokenFromHeader(request);
    if (!token) {
      throw new UnauthorizedException();
    }
    try {
      const payload = await this.verifyKeycloakToken(token);
      const roleCodeFromToken = this.getRoleCodeFromPayload(payload);
      if (!roleCodeFromToken) {
        throw new UnauthorizedException();
      }
      const role =
        await this.roleService.syncFromKeycloakRole(roleCodeFromToken);
      if (!role) {
        throw new UnauthorizedException();
      }
      await this.userService.syncFromKeycloak({
        sub: payload.sub,
        preferred_username: payload.preferred_username || '',
        email: payload.email || '',
        name: payload.name || '',
        is_admin: roleCodeFromToken === 'SR_ADMIN' ? 1 : 0,
        role: role,
      });
      const user = await this.userService.findOneById(payload.sub, {
        selectRole: true,
      });
      if (!user) {
        throw new UnauthorizedException();
      }
      if (user.status === 0) {
        throw new UnauthorizedException(
          this.i18n.t('index._inactive', { args: { o: 'user' } }),
        );
      }
      // 💡 We're assigning the payload to the request object here
      // so that we can access it in our route handlers
      request['user'] = user;
      request['keycloak_token'] = payload;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException();
    }
    return true;
  }

  private async verifyKeycloakToken(
    token: string,
  ): Promise<KeycloakTokenPayload> {
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
    const header = this.jwtService.decode(token, {
      complete: true,
    }) as { header?: JwtHeader } | null;
    if (!header?.header?.kid) {
      throw new UnauthorizedException();
    }

    const issuer = this.getRequiredConfig('KEYCLOAK_ISSUER');
    const publicKey = await this.getPublicKey(header.header.kid);
    const audience = this.configService.get<string>('KEYCLOAK_AUDIENCE');
    const payload = await this.jwtService.verifyAsync<KeycloakTokenPayload>(
      token,
      {
        publicKey,
        algorithms: ['RS256'],
        issuer,
        ...(audience ? { audience } : {}),
      },
    );
    return payload;
  }

  private async getPublicKey(kid: string): Promise<string> {
    const now = Date.now();
    const cachedKey = this.jwksCache.get(kid);
    if (cachedKey && cachedKey.expiresAt > now) {
      return cachedKey.key;
    }

    const jwksUri = await this.getJwksUri();
    const response = await fetch(jwksUri);
    if (!response.ok) {
      throw new UnauthorizedException();
    }

    const jwks = (await response.json()) as JwksResponse;
    const jwk = jwks.keys?.find((key) => key.kid === kid);
    if (!jwk) {
      throw new UnauthorizedException();
    }

    const publicKey = createPublicKey({ key: jwk, format: 'jwk' })
      .export({ format: 'pem', type: 'spki' })
      .toString();
    this.jwksCache.set(kid, {
      key: publicKey,
      expiresAt: now + this.getJwksCacheTtl(),
    });

    return publicKey;
  }

  private async getJwksUri(): Promise<string> {
    const configuredJwksUri =
      this.configService.get<string>('KEYCLOAK_JWKS_URI');
    if (configuredJwksUri) {
      return configuredJwksUri;
    }

    const issuer = this.getRequiredConfig('KEYCLOAK_ISSUER');
    const response = await fetch(
      `${issuer.replace(/\/$/, '')}/.well-known/openid-configuration`,
    );
    if (!response.ok) {
      throw new UnauthorizedException();
    }

    const discovery = (await response.json()) as { jwks_uri?: string };
    if (!discovery.jwks_uri) {
      throw new UnauthorizedException();
    }

    return discovery.jwks_uri;
  }

  private getJwksCacheTtl(): number {
    const ttlSeconds =
      this.configService.get<number>('KEYCLOAK_JWKS_CACHE_TTL_SECONDS') || 300;
    return ttlSeconds * 1000;
  }

  private getRequiredConfig(key: string): string {
    const value = this.configService.get<string>(key);
    if (!value) {
      throw new UnauthorizedException();
    }
    return value;
  }

  private getRoleCodeFromPayload(
    payload: KeycloakTokenPayload,
  ): string | undefined {
    const roleCode = payload.realm_access?.roles.filter((role) => {
      if (role.startsWith('R_') || role === 'SR_ADMIN') {
        return role;
      }
    });
    return roleCode?.[0];
  }

  private extractTokenFromHeader(request: Request): string | undefined {
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    return type === 'Bearer' ? token : undefined;
  }
}
