import { post0Json, post0SkillsIndex } from '@post0/frontend/components/post0-site/post0-agents';

export const dynamic = 'force-dynamic';

export function GET() {
  return post0Json(post0SkillsIndex());
}
