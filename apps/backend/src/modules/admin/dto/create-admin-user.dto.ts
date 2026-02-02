import { IsEmail, IsString, MinLength, IsIn, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateAdminUserDto {
  @ApiProperty({ example: 'user@example.com' })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({ example: 'SecurePassword123!' })
  @IsString()
  @MinLength(8)
  @IsNotEmpty()
  password: string;

  @ApiProperty({ enum: ['user', 'agent'], example: 'user' })
  @IsString()
  @IsIn(['user', 'agent'])
  @IsNotEmpty()
  role: 'user' | 'agent';
}
