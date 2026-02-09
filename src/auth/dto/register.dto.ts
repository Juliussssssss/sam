import { IsEmail, IsString, Matches, MinLength, IsDate, IsNotEmpty } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { MinAge } from '../decorators/min-age.decorator';

export class RegisterDto {
  @ApiProperty({
    description: "User's email address",
    example: 'user@example.com',
  })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({
    description: 'Ukrainian phone number in international format',
    example: '+380501234567',
  })
  @IsString()
  @IsNotEmpty()
  @Matches(/^\+380\d{9}$/, {
    message: 'Phone must be in format +380XXXXXXXXX',
  })
  phone: string;

  @ApiProperty({
    description: 'Password. Min 8 characters, must contain lowercase, uppercase, number, and special character (@$!%*?&#)',
    example: 'StrongP@ss1',
    minLength: 8,
  })
  @IsString()
  @MinLength(8)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#])/, {
    message: 'Password must contain lowercase, uppercase, number, and special character',
  })
  password: string;

  @ApiProperty({
    description: 'Date of birth. User must be at least 18 years old',
    example: '1990-01-15T00:00:00.000Z',
    type: String,
  })
  @IsDate()
  @Type(() => Date)
  @MinAge(18, { message: 'You must be at least 18 years old to register' })
  birthDate: Date;
}
