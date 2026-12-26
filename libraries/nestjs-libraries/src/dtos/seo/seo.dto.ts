import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsFQDN,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

// The assistants a question can be asked to, and what to call them
export const SEO_ENGINES = {
  chatgpt: 'ChatGPT',
  gemini: 'Gemini',
  google_ai_overview: 'Google AI Overviews',
} as const;
export type SeoEngine = keyof typeof SEO_ENGINES;

const trim = (value: unknown) =>
  typeof value === 'string' ? value.trim() : value;

// "https://www.Acme.com/pricing" is stored as "acme.com", the same form a cited
// page's host takes
const bareDomain = ({ value }: { value: unknown }) => {
  const text = trim(value);
  if (typeof text !== 'string') {
    return text;
  }
  if (!text) {
    return undefined;
  }
  try {
    return new URL(
      /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`
    ).hostname
      .replace(/^www\./, '')
      .replace(/\.$/, '');
  } catch {
    return text;
  }
};

class SeoBrandDto {
  @Transform(({ value }) => trim(value))
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  brand: string;

  // IsFQDN bounds each label, not the whole name
  @Transform(bareDomain)
  @IsFQDN()
  @MaxLength(253)
  domain: string;
}

export class SeoCompetitorDto {
  @Transform(({ value }) => trim(value))
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name: string;

  @Transform(bareDomain)
  @IsOptional()
  @IsFQDN()
  @MaxLength(253)
  domain?: string;
}

export class StartSeoCheckDto extends SeoBrandDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => SeoCompetitorDto)
  competitors?: SeoCompetitorDto[];

  @Transform(({ value }) => (Array.isArray(value) ? value.map(trim) : value))
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ArrayUnique((question) => String(question).toLowerCase())
  @IsString({ each: true })
  @MinLength(5, { each: true })
  @MaxLength(300, { each: true })
  questions: string[];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsIn(Object.keys(SEO_ENGINES), { each: true })
  engines: SeoEngine[];
}

export class SuggestSeoQuestionsDto extends SeoBrandDto {
  @Transform(({ value }) => trim(value))
  @IsString()
  @MinLength(10)
  @MaxLength(600)
  description: string;
}
