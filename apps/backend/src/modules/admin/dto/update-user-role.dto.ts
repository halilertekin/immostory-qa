import { IsString, IsIn, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateUserRoleDto {
  @ApiProperty({ enum: ['user', 'agent', 'superadmin'], example: 'agent' })
  @IsString()
  @IsIn(['user', 'agent', 'superadmin'])
  @IsNotEmpty()
  role: string;
}
