import { ConflictException, Injectable } from '@nestjs/common';
import { UsersService } from '../users/users.service.js';
import { toUserResponse, type UserResponse } from '../users/user.response.js';
import type { RegisterDto } from './dto/register.dto.js';
import { PasswordHasher } from './password-hasher.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly passwordHasher: PasswordHasher,
  ) {}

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
}
