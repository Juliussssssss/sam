import {
  IsEmail,
  IsString,
  Matches,
  MinLength,
  IsDate,
  IsNotEmpty,
} from 'class-validator';
import { Type } from 'class-transformer';
import { MinAge } from '../decorators/min-age.decorator';

export class RegisterDto {
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/^\+380\d{9}$/, {
    message: 'Phone must be in format +380XXXXXXXXX',
  })
  phone: string;

  @IsString()
  @MinLength(8)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#])/, {
    message:
      'Password must contain lowercase, uppercase, number, and special character',
  })
  password: string;

  @IsDate()
  @Type(() => Date)
  @MinAge(18, { message: 'You must be at least 18 years old to register' })
  birthDate: Date;
}
