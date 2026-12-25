export function utcToday(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

export function presetRange(days, now = new Date()) {
  if (![7, 30, 90].includes(days)) throw new Error("Unsupported date range.");
  const end = utcToday(now);
  const start = new Date(`${end}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return { from: utcToday(start), to: end };
}

export function sumDaily(daily) {
  if (!Array.isArray(daily)) throw new Error("Invalid daily metrics.");
  return daily.reduce(
    (total, point) => {
      for (const key of ["views", "paid_unlocks", "earnings_minor"]) {
        if (
          !Number.isSafeInteger(point[key]) ||
          point[key] < 0 ||
          !Number.isSafeInteger(total[key] + point[key])
        )
          throw new Error("Invalid daily metrics.");
        total[key] += point[key];
      }
      return total;
    },
    { views: 0, paid_unlocks: 0, earnings_minor: 0 },
  );
}

export function formatINR(paise) {
  if (!Number.isSafeInteger(paise) || paise < 0)
    throw new Error("Invalid monetary value.");
  const whole = new Intl.NumberFormat("en-IN").format(Math.floor(paise / 100));
  return `₹${whole}.${String(paise % 100).padStart(2, "0")}`;
}
