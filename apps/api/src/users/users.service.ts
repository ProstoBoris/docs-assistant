import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './user.entity.js';

export type NewUser = Pick<User, 'email' | 'displayName' | 'passwordHash'>;

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  existsByEmail(email: string): Promise<boolean> {
    return this.users.existsBy({ email });
  }

  create(data: NewUser): Promise<User> {
    return this.users.save(this.users.create(data));
  }
}
