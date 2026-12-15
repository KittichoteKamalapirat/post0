// Pinterest personal accounts can expose only a generated username. Preserve
// that handle separately and never infer a brand from another account.
export function channelName(row: {
  providerIdentifier: string;
  customName?: string | null;
  name: string;
  profile?: string | null;
}) {
  const generated =
    row.providerIdentifier === 'pinterest' &&
    row.name === row.profile &&
    /^[a-z0-9]{24,}$/i.test(row.name) &&
    /[0-9]/.test(row.name) &&
    /[a-z]/i.test(row.name);
  const originalName = generated ? 'Pinterest' : row.name;
  return {
    name: row.customName || originalName,
    originalName,
    needsDisplayName: generated && !row.customName,
  };
}
