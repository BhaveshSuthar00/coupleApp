const BOND_TYPES = ['dating', 'engaged', 'married'];

function parseDateOnly(value) {
  const text = String(value || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const [year, month, day] = text.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (utc.getUTCFullYear() !== year || utc.getUTCMonth() !== month - 1 || utc.getUTCDate() !== day) {
    return null;
  }
  return text;
}

function startOfLocalDay(now = new Date()) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function fromDateOnly(text) {
  const parsed = parseDateOnly(text);
  if (!parsed) return null;
  const [year, month, day] = parsed.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function toDateOnly(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function daysTogether(since, now = new Date()) {
  const start = fromDateOnly(since);
  if (!start) return null;
  const today = startOfLocalDay(now);
  const days = Math.round((today - start) / 86400000);
  if (days < 0) return null;
  return days;
}

function yearsTogether(since, now = new Date()) {
  const start = fromDateOnly(since);
  if (!start) return null;
  const today = startOfLocalDay(now);
  if (today < start) return null;
  let years = today.getFullYear() - start.getFullYear();
  const anniversaryThisYear = new Date(today.getFullYear(), start.getMonth(), start.getDate());
  if (anniversaryThisYear.getMonth() !== start.getMonth()) {
    anniversaryThisYear.setMonth(2, 1);
  }
  if (today < anniversaryThisYear) years -= 1;
  return Math.max(0, years);
}

function nextAnniversary(since, now = new Date()) {
  const start = fromDateOnly(since);
  if (!start) return null;
  const today = startOfLocalDay(now);
  if (today < start) return null;
  const month = start.getMonth();
  const day = start.getDate();
  function atYear(year) {
    const next = new Date(year, month, day);
    if (next.getMonth() !== month) return new Date(year, 2, 1);
    return next;
  }
  let next = atYear(today.getFullYear());
  if (next < today) next = atYear(today.getFullYear() + 1);
  return {
    date: toDateOnly(next),
    days: Math.round((next - today) / 86400000),
  };
}

function normalizeBondType(value) {
  const key = String(value || '').trim().toLowerCase();
  if (!key) return 'dating';
  if (!BOND_TYPES.includes(key)) return null;
  return key;
}

function dateOnlyFromDb(value) {
  if (!value) return null;
  if (typeof value === 'string') return parseDateOnly(value);
  if (value instanceof Date && !Number.isNaN(value.getTime())) return toDateOnly(value);
  return parseDateOnly(String(value));
}

function describeTogether(couple, now = new Date()) {
  const since = dateOnlyFromDb(couple?.together_since);
  const days = daysTogether(since, now);
  const years = yearsTogether(since, now);
  const anniversary = nextAnniversary(since, now);
  return {
    bond_type: normalizeBondType(couple?.bond_type) || (since ? 'dating' : null),
    together_since: since,
    days,
    years,
    next_anniversary_date: anniversary?.date || null,
    next_anniversary_days: anniversary ? anniversary.days : null,
  };
}

async function ensureTogetherColumns() {
  const { sequelize } = require('../models');
  const [cols] = await sequelize.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'couples'
       AND COLUMN_NAME IN ('bond_type', 'together_since')`
  );
  const names = new Set(cols.map((c) => c.COLUMN_NAME));
  if (!names.has('bond_type')) {
    await sequelize.query(
      "ALTER TABLE couples ADD COLUMN bond_type ENUM('dating','engaged','married') NULL AFTER last_active_at"
    );
  }
  if (!names.has('together_since')) {
    await sequelize.query(
      'ALTER TABLE couples ADD COLUMN together_since DATE NULL AFTER bond_type'
    );
  }
}

module.exports = {
  BOND_TYPES,
  parseDateOnly,
  daysTogether,
  yearsTogether,
  nextAnniversary,
  normalizeBondType,
  describeTogether,
  ensureTogetherColumns,
};
