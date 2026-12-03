import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class LoginDto {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(254)
  email: string;

  // Only basic checks: the password rules apply when choosing a password,
  // and revealing them here would tell an attacker nothing useful anyway.
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password: string;
}
