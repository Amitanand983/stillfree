// The quoted line behind "personal or non-commercial use only", for entries marked use: "personal".
// A fact that only mentions commercial licences ("Everything in free, plus Commercial License") is a
// weaker quote than one that states the restriction, so the latter wins.
type Fact = { kind?: string; quote: string; source: string; quote_context?: string };

export function restrictionFact<T extends Fact>(e: { use?: string; limits: T[] }): T | undefined {
  if (e.use !== 'personal') return undefined;
  const facts = e.limits.filter((l) => (l.kind === 'watch' || l.kind === 'eligibility') && /personal|commercial/i.test(l.quote));
  return facts.find((l) => /non-?commercial|personal|\bnot\b|cannot|needs a paid/i.test(l.quote)) ?? facts[0];
}
