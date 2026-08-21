const ERROR_COPY = {
  totp_required: 'Enter the code from your authenticator app.',
  invalid_totp: 'That authenticator code is not valid.',
  invalid_credentials: 'Email or password is wrong.',
  email_taken: 'That email is already registered.',
  must_be_18: 'You must be 18 or older.',
  email_unverified: 'Verify your email before playing or chatting.',
  consent_incomplete:
    'Both of you need to save Consent first. Legal acknowledgment must be Yes for both partners.',
  reconsent_required: 'Your consent period expired. Update boundaries in Consent.',
  paused: 'The session is paused. Resume from the header to continue.',
  paid_required: 'This game needs an active Heat+ subscription.',
  billing_not_configured: 'Billing is not configured on the server.',
  empty_message: 'Type a message first.',
  send_failed: 'Message could not be sent. Try again.',
  no_eligible_content: 'No prompts match your current boundaries and unlocked tiers.',
  couple_not_active: 'Pair with your partner and both accept before using this.',
  no_couple: 'Pair with your partner first.',
  unknown_game: 'That game is not available.',
  invalid_code: 'That invite code was not found. Copy it exactly from the other account.',
  code_expired: 'That invite code has expired. Create a new one.',
  couple_full: 'That pairing already has two people.',
  cooldown: 'Unlink is still in the cooling-off period.',
  no_unlink_request: 'Your partner has not requested an unlink yet — or you need to wait out the cooldown.',
  totp_already_enabled: 'Two-factor authentication is already on.',
  invalid_together_date: 'Pick a real anniversary or start date that is not in the future.',
  invalid_bond_type: 'Choose dating, engaged, or married.',
  account_disabled: 'This account is disabled.',
  validation: 'Check the form and try again.',
  api_unreachable: 'Cannot reach the server. Start the API on port 4000 and try again.',
  live_waiting: 'Waiting for your partner to join this live game.',
  no_live_invite: 'That live game invite is no longer open.',
  already_host: 'You started this live game. Wait for your partner to join.',
};

export function errorText(err) {
  const code = err?.payload?.code || err?.payload?.error || err?.message;
  if (typeof code === 'string' && code.includes('notNull Violation')) {
    return ERROR_COPY.send_failed;
  }
  if (code === 'Failed to fetch' || code === 'NetworkError when attempting to fetch resource') {
    return ERROR_COPY.api_unreachable;
  }
  if (ERROR_COPY[code]) {
    if (code === 'cooldown') {
      const hours = err?.payload?.hoursLeft;
      if (hours != null) {
        const n = Math.max(1, Math.ceil(Number(hours)));
        return `Unlink cooling-off has about ${n} hour${n === 1 ? '' : 's'} left. Your partner can confirm now.`;
      }
    }
    const debug = err?.payload?.debug;
    return debug ? `${ERROR_COPY[code]} (${debug})` : ERROR_COPY[code];
  }
  if (err?.payload?.message && err.payload.message !== 'server_error') return err.payload.message;
  return err?.message || 'Something went wrong.';
}
