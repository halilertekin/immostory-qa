import { IsObject, IsString } from 'class-validator';

export class ReplicateRunDto {
  @IsString()
  model!: string;

  @IsObject()
  input!: Record<string, unknown>;
}
