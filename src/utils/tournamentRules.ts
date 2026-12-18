export function checkRegistrationWindow(
  registrationStart?: string,
  registrationDeadline?: string,
  todayYmd = new Date().toISOString().slice(0, 10)
): { allowed: boolean; reason?: string } {
  const start = (registrationStart || '').trim();
  const deadline = (registrationDeadline || '').trim();
  const isYmd = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

  if (isYmd(start) && todayYmd < start) {
    return { allowed: false, reason: `Registration opens on ${start}.` };
  }
  if (isYmd(deadline) && todayYmd > deadline) {
    return { allowed: false, reason: `Registration closed on ${deadline}.` };
  }
  return { allowed: true };
}
