export const MOODS = [
  { id: 'low_energy', label: 'Low energy', mark: '🌙' },
  { id: 'playful', label: 'Playful', mark: '😄' },
  { id: 'romantic', label: 'Romantic', mark: '💞' },
  { id: 'spicy', label: 'Spicy', mark: '🔥' },
];

export function moodLabel(id) {
  return MOODS.find((m) => m.id === id)?.label || id?.replace('_', ' ') || '';
}

export function upsertMood(list, incoming) {
  if (!incoming?.user_id || !incoming?.mood) return list;
  const rest = list.filter((x) => String(x.user_id) !== String(incoming.user_id));
  return [...rest, incoming];
}

export function MoodStrip({ meId, checkins }) {
  const mine = checkins.find((c) => meId && String(c.user_id) === String(meId));
  const partner = checkins.find((c) => !meId || String(c.user_id) !== String(meId));
  return (
    <div className="mood-now">
      <span className={`mood-chip ${mine ? `mood-${mine.mood}` : ''}`}>
        You · {mine ? moodLabel(mine.mood) : 'not set'}
      </span>
      <span className={`mood-chip ${partner ? `mood-${partner.mood}` : ''}`}>
        Partner · {partner ? moodLabel(partner.mood) : 'not set'}
      </span>
    </div>
  );
}
