import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsInt,
  IsString,
  Length,
  Min,
  ValidateNested,
  IsObject,
} from 'class-validator';

export class ChannelGroupDto {
  @IsString()
  @Length(1, 80)
  id: string;

  @IsString()
  @Length(1, 60)
  name: string;

  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @ArrayMaxSize(500)
  @IsString({ each: true })
  @Length(1, 100, { each: true })
  ids: string[];
}

export class ChannelGroupsDto {
  @IsString()
  @Length(1, 100)
  organizationId: string;

  @IsInt()
  @Min(0)
  revision: number;

  @IsArray()
  @ArrayMaxSize(200)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => ChannelGroupDto)
  groups: ChannelGroupDto[];
}
