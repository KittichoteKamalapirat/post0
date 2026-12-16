import { BadRequestException, Injectable } from '@nestjs/common';
import { sanitizePostContent } from '@gitroom/helpers/utils/sanitize.post.content';
import { DraftRow, draftRef, parseDraft, sharedDraft } from './shared-draft';
import { SharedDraftRepository } from './shared-draft.repository';

@Injectable()
export class SharedDraftService {
  constructor(private readonly repository: SharedDraftRepository) {}

  async list(org: string) {
    const byId = new Map<string, DraftRow[]>();
    for (const row of await this.repository.list(org)) {
      const id = row.draftId ?? row.group;
      const entries = byId.get(id) ?? [];
      entries.push(row);
      byId.set(id, entries);
    }
    return {
      drafts: Array.from(byId.values(), sharedDraft).sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt)
      ),
    };
  }

  save(org: string, body: unknown) {
    const draft = parseDraft(body);
    draft.text = sanitizePostContent(draft.text);
    if (!draft.text.trim() && !draft.media.length)
      throw new BadRequestException('Add text or media.');
    return this.repository.save(org, draft);
  }

  delete(org: string, id: string, version: string) {
    const ref = draftRef.safeParse({ id, version });
    if (!ref.success)
      throw new BadRequestException('A draft ID and version are required.');
    return this.repository.delete(org, ref.data);
  }
}
