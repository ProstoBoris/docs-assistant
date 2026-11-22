import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class RegisterDto {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  email: string;

  @Transform(trim)
  @IsString()
  @Length(1, 100)
  displayName: string;

  // Length is the strongest single rule (NIST SP 800-63B); no composition
  // rules like "must contain a symbol". Not trimmed: spaces are allowed.
  @IsString()
  @Length(8, 128)
  password: string;
}
