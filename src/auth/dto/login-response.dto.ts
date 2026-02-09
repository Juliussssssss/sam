import { ApiProperty } from '@nestjs/swagger';

export class LoginResponseDto {
  @ApiProperty({
    description: 'JWT access token (15-minute expiry)',
    example: 'eyJhbGciOiJSUzI1NiIs...',
  })
  accessToken: string;

  @ApiProperty({
    description: 'Opaque refresh token for session renewal',
    example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
  })
  refreshToken: string;

  @ApiProperty({
    description: 'Authenticated user info',
    type: 'object',
    properties: {
      id: { type: 'string', format: 'uuid', example: 'f47ac10b-58cc-4372-a567-0e02b2c3d479' },
      email: { type: 'string', format: 'email', example: 'user@example.com' },
      firstName: { type: 'string', nullable: true, example: 'John' },
      lastName: { type: 'string', nullable: true, example: 'Doe' },
    },
  })
  user: {
    id: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
  };
}
