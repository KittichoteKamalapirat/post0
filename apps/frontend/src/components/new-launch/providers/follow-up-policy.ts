export type FollowUpCapability = boolean | 'no-media';

export interface FollowUpTarget {
  name: string;
  comments: FollowUpCapability;
}

export interface FollowUpPolicy {
  comments: FollowUpCapability;
  unsupportedNames: string[];
}

export const normalizeFollowUpCapability = (
  comments?: FollowUpCapability
): FollowUpCapability => comments ?? true;

export const deriveFollowUpPolicy = (
  targets: FollowUpTarget[]
): FollowUpPolicy => {
  const capable = targets.filter(({ comments }) => comments !== false);
  const unsupportedNames = [
    ...new Set(
      targets
        .filter(({ comments }) => comments === false)
        .map(({ name }) => name)
    ),
  ];

  if (!capable.length && targets.length) {
    return {
      comments: false,
      unsupportedNames,
    };
  }

  return {
    comments: capable.some(({ comments }) => comments === 'no-media')
      ? 'no-media'
      : true,
    unsupportedNames,
  };
};

export const projectFollowUpValues = <T>(
  values: T[],
  comments: FollowUpCapability
): T[] => (comments === false ? values.slice(0, 1) : values);
