export interface HookVersion {
  line: string;
  score: number;
}

export interface Tries {
  left: number;
  limit: number;
}

export interface HookResult extends HookVersion, Tries {
  reason: string;
  stronger: HookVersion[];
}

export interface FormatBeat {
  part: string;
  does: string;
  line: string;
}

export interface FormatBreakdown extends Tries {
  name: string;
  why: string;
  beats: FormatBeat[];
}

export interface CreatorTools {
  hookTest: Tries;
  format: Tries;
}
