function hoursLeft(requestedAt, cooldownHours, now = Date.now()) {
  if (!requestedAt) return 0;
  const elapsed = (new Date(now).getTime() - new Date(requestedAt).getTime()) / 36e5;
  return Math.max(0, Number(cooldownHours) - elapsed);
}

function describeUnlink(couple, actorId, cooldownHours, now = Date.now()) {
  if (!couple?.unlink_requested_at) {
    return {
      pending: false,
      requested_by_me: false,
      hours_left: 0,
      can_confirm: false,
      cooldown_hours: Number(cooldownHours),
    };
  }
  const left = hoursLeft(couple.unlink_requested_at, cooldownHours, now);
  const requestedByMe = String(couple.unlink_requested_by) === String(actorId);
  return {
    pending: true,
    requested_by_me: requestedByMe,
    hours_left: left,
    can_confirm: !requestedByMe || left <= 0,
    cooldown_hours: Number(cooldownHours),
  };
}

function unlinkConfirmDecision({ requestedBy, requestedAt, actorId, cooldownHours, now = Date.now() }) {
  if (!requestedAt) {
    return { ok: false, error: 'no_unlink_request', hoursLeft: 0 };
  }
  const left = hoursLeft(requestedAt, cooldownHours, now);
  const isRequester = String(requestedBy) === String(actorId);
  if (isRequester && left > 0) {
    return { ok: false, error: 'cooldown', hoursLeft: left };
  }
  return { ok: true, hoursLeft: left };
}

module.exports = { hoursLeft, describeUnlink, unlinkConfirmDecision };
