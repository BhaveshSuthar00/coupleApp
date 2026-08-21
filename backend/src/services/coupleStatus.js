function resumeStatusFromMembers(members) {
  if (
    Array.isArray(members) &&
    members.length === 2 &&
    members.every((m) => m.accepted_at)
  ) {
    return 'active';
  }
  return 'pending';
}

function canPauseCouple(status) {
  return status === 'active' || status === 'paused';
}

module.exports = { resumeStatusFromMembers, canPauseCouple };
