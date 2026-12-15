import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { Env } from '../config/env.schema.js';
import type { User } from '../users/user.entity.js';
import { UsersService } from '../users/users.service.js';
import { toUserResponse, type UserResponse } from '../users/user.response.js';
import type { AccessTokenPayload, AuthUser } from './auth-user.js';
import type { LoginDto } from './dto/login.dto.js';
import type { RegisterDto } from './dto/register.dto.js';
import { PasswordHasher } from './password-hasher.js';
import {
  RefreshTokensService,
  type IssuedRefreshToken,
} from './refresh-tokens.service.js';

/** The response body of login and refresh. */
export type LoginResponse = {
  accessToken: string;
  tokenType: 'Bearer';
  /** Seconds until the access token expires. */
  expiresIn: number;
  user: UserResponse;
};

/** A login response plus the refresh token, which goes into a cookie. */
export type AuthSession = LoginResponse & { refreshToken: IssuedRefreshToken };

const INVALID_CREDENTIALS = 'Invalid email or password';
const INVALID_REFRESH_TOKEN = 'Invalid or expired refresh token';

@Injectable()
export class AuthService {
  // Checked against when the email is unknown, so that case takes as long
  // as a wrong password. Computed once at startup, not on the first login.
  private readonly dummyHash: Promise<string>;

  constructor(
    private readonly users: UsersService,
    private readonly passwordHasher: PasswordHasher,
    private readonly refreshTokens: RefreshTokensService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
  ) {
    this.dummyHash = this.passwordHasher.hash('not a real password');
  }

  async register(dto: RegisterDto): Promise<UserResponse> {
    // Checked first for a clear message. Two simultaneous sign-ups with
    // the same email are still stopped by the unique constraint, which the
    // exception filter turns into 409 as well.
    if (await this.users.existsByEmail(dto.email)) {
      throw new ConflictException('An account with this email already exists');
    }

    const user = await this.users.create({
      email: dto.email,
      displayName: dto.displayName,
      passwordHash: await this.passwordHasher.hash(dto.password),
    });
    return toUserResponse(user);
  }

  async login(dto: LoginDto): Promise<AuthSession> {
    const user = await this.users.findByEmailWithPasswordHash(dto.email);

    if (!user) {
      // Hash anyway, so response times don't reveal which emails have
      // accounts.
      await this.passwordHasher.verify(dto.password, await this.dummyHash);
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    if (!(await this.passwordHasher.verify(dto.password, user.passwordHash))) {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    return this.createSession(user, await this.refreshTokens.issue(user.id));
  }

  /**
   * Signs a visitor in to the shared demo account. It has no usable
   * password, so this is the only way in.
   */
  async loginAsDemo(): Promise<AuthSession> {
    const user = await this.users.findDemo();
    if (!user) {
      throw new NotFoundException("The demo isn't available right now");
    }
    return this.createSession(user, await this.refreshTokens.issue(user.id));
  }

  /** Swaps a refresh token for a new access token and a new refresh token. */
  async refresh(refreshToken: string): Promise<AuthSession> {
    const rotated = await this.refreshTokens.rotate(refreshToken);
    if (!rotated) {
      throw new UnauthorizedException(INVALID_REFRESH_TOKEN);
    }

    const user = await this.users.findById(rotated.userId);
    if (!user) {
      throw new UnauthorizedException(INVALID_REFRESH_TOKEN);
    }
    return this.createSession(user, rotated.next);
  }

  async logout(refreshToken: string): Promise<void> {
    await this.refreshTokens.revokeFamilyOf(refreshToken);
  }

  async me(authUser: AuthUser): Promise<UserResponse> {
    const user = await this.users.findById(authUser.id);
    // The token can outlive the account, e.g. after it was deleted.
    if (!user) {
      throw new UnauthorizedException('Account no longer exists');
    }
    return toUserResponse(user);
  }

  private async createSession(
    user: User,
    refreshToken: IssuedRefreshToken,
  ): Promise<AuthSession> {
    const payload: AccessTokenPayload = user.isDemo
      ? { sub: user.id, demo: true }
      : { sub: user.id };
    return {
      accessToken: await this.jwt.signAsync(payload),
      tokenType: 'Bearer',
      expiresIn: this.config.get('JWT_ACCESS_TTL_SECONDS', { infer: true }),
      user: toUserResponse(user),
      refreshToken,
    };
  }
}
