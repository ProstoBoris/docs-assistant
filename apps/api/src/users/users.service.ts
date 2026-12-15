import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './user.entity.js';

export type NewUser = Pick<User, 'email' | 'displayName' | 'passwordHash'> &
  Partial<Pick<User, 'isDemo'>>;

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

  findById(id: string): Promise<User | null> {
    return this.users.findOneBy({ id });
  }

  /** The shared demo account, if the demo has been set up. */
  findDemo(): Promise<User | null> {
    return this.users.findOneBy({ isDemo: true });
  }

  /** The only lookup that loads the password hash, for checking a login. */
  findByEmailWithPasswordHash(email: string): Promise<User | null> {
    return this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email })
      .getOne();
  }
}
