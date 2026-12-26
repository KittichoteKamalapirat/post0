export interface HookVersion {
  line: string;
  score: number;
}

export interface HookTries {
  left: number;
  limit: number;
}

export interface HookResult extends HookVersion, HookTries {
  reason: string;
  stronger: HookVersion[];
}

export interface CreatorTools {
  hookTest: HookTries;
}
