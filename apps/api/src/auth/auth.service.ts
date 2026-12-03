import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { Env } from '../config/env.schema.js';
import { UsersService } from '../users/users.service.js';
import { toUserResponse, type UserResponse } from '../users/user.response.js';
import type { AccessTokenPayload, AuthUser } from './auth-user.js';
import type { LoginDto } from './dto/login.dto.js';
import type { RegisterDto } from './dto/register.dto.js';
import { PasswordHasher } from './password-hasher.js';

export type LoginResponse = {
  accessToken: string;
  tokenType: 'Bearer';
  /** Seconds until the access token expires. */
  expiresIn: number;
  user: UserResponse;
};

const INVALID_CREDENTIALS = 'Invalid email or password';

@Injectable()
export class AuthService {
  // Checked against when the email is unknown, so that case takes as long
  // as a wrong password. Computed once at startup, not on the first login.
  private readonly dummyHash: Promise<string>;

  constructor(
    private readonly users: UsersService,
    private readonly passwordHasher: PasswordHasher,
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

  async login(dto: LoginDto): Promise<LoginResponse> {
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

    const payload: AccessTokenPayload = { sub: user.id };
    return {
      accessToken: await this.jwt.signAsync(payload),
      tokenType: 'Bearer',
      expiresIn: this.config.get('JWT_ACCESS_TTL_SECONDS', { infer: true }),
      user: toUserResponse(user),
    };
  }

  async me(authUser: AuthUser): Promise<UserResponse> {
    const user = await this.users.findById(authUser.id);
    // The token can outlive the account, e.g. after it was deleted.
    if (!user) {
      throw new UnauthorizedException('Account no longer exists');
    }
    return toUserResponse(user);
  }
}
