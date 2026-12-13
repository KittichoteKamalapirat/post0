import { BadRequestException, Injectable } from '@nestjs/common';
import { DraftRow, draftRef, parseDraft, sharedDraft } from './shared-draft';
import { SharedDraftRepository } from './shared-draft.repository';

@Injectable()
export class SharedDraftService {
  constructor(private readonly repository: SharedDraftRepository) {}

  async list(org: string) {
    const byId = new Map<string, DraftRow[]>();
    for (const row of await this.repository.list(org)) {
      const id = row.batchId ?? row.group;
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
    return this.repository.save(org, parseDraft(body));
  }

  delete(org: string, id: string, version: string) {
    const ref = draftRef.safeParse({ id, version });
    if (!ref.success)
      throw new BadRequestException('A draft ID and version are required.');
    return this.repository.delete(org, ref.data);
  }
}
