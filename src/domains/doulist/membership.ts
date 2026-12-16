const resolveDoulistMembership = (
  memberships: readonly (boolean | undefined)[],
  complete: boolean
): boolean | undefined => {
  if (memberships.includes(true)) {
    return true;
  }
  if (complete && memberships.every((membership) => membership === false)) {
    return false;
  }
  return undefined;
};

export { resolveDoulistMembership };
