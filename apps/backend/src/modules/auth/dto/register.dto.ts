import { IsEmail, IsString, MinLength, MaxLength, IsOptional, IsBoolean, Equals } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RegisterDto {
  @ApiProperty({ example: 'user@example.com', description: 'User email address' })
  @IsEmail()
  @MaxLength(255)
  email: string;

  @ApiProperty({ example: 'SecurePass123!', description: 'User password (min 8 characters)' })
  @IsString()
  @MinLength(8)
  @MaxLength(100)
  password: string;

  @ApiPropertyOptional({ example: 'Jan Janssen', description: 'User full name' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @ApiProperty({ example: true, description: 'User accepted Terms of Service' })
  @IsBoolean()
  @Equals(true)
  termsAccepted: boolean;

  @ApiProperty({ example: true, description: 'User accepted Privacy Policy' })
  @IsBoolean()
  @Equals(true)
  privacyAccepted: boolean;
}
