import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import type { SeoSiteKind } from '@post0/nestjs-libraries/dtos/seo/seo.dto';

export const AI_RECOMMEND_QUESTION_MIN = 10;
export const AI_RECOMMEND_QUESTION_MAX = 150;
export const AI_RECOMMEND_BRAND_MAX = 80;

const EXAMPLE = 'What is the best app to schedule TikTok videos?';
// Enough to turn away gibberish and other requests. It is not a classifier
const ASKS_FOR_A_CHOICE =
  /\b(what|which|who|where|how|best|top|good|better|cheap(er|est)?|recommend\w*|suggest\w*|alternatives?|looking for|need|should|any)\b/i;

// The page and the server say the same about a question, so a visitor does not
// spend one of the day's checks to hear it
export const aiRecommendQuestionProblem = (question: string) => {
  const text = question.trim();
  if (/[\r\n\u2028\u2029]/.test(text)) {
    return 'Write your question on one line.';
  }
  if (
    text.length < AI_RECOMMEND_QUESTION_MIN ||
    text.length > AI_RECOMMEND_QUESTION_MAX
  ) {
    return `Write a question of ${AI_RECOMMEND_QUESTION_MIN} to ${AI_RECOMMEND_QUESTION_MAX} characters.`;
  }
  const words = text.match(/\p{L}{2,}/gu)?.length ?? 0;
  if (words < 3 || !ASKS_FOR_A_CHOICE.test(text)) {
    return `Ask what a buyer would ask, like “${EXAMPLE}”`;
  }
  return null;
};

export class AiRecommendViewDto {
  // the name to look for, when the visitor corrected it
  @IsOptional()
  @IsString()
  @MaxLength(AI_RECOMMEND_BRAND_MAX)
  brand?: string;
}

export class AiRecommendDto extends AiRecommendViewDto {
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  site: string;

  // judged in the service, which can say why in plain words
  @IsString()
  @MaxLength(500)
  question: string;
}

export type AiRecommendResult = {
  id: string;
  site: string;
  brand: string;
  question: string;
  status: 'pending' | 'done' | 'failed';
  named: boolean;
  cited: boolean;
  // in the order the answer names them, null when they could not be listed
  brands: { name: string; own: boolean }[] | null;
  sources: { domain: string; kind: SeoSiteKind }[];
  // the start of the answer. Like the brand names it is a model's text
  excerpt: string;
  checkedAt: string;
};
