// Firestore Rules Security Verification Matrix (Dirty Dozen Test Specification)
export const DIRTY_DOZEN_CASES = [
  { name: 'Unauthenticated read on sessions', path: 'sessions/sess_1', auth: null, expected: 'PERMISSION_DENIED' },
  { name: 'Identity spoofing on companion create', path: 'companions/comp_1', auth: 'attacker', payload: { ownerId: 'victim' }, expected: 'PERMISSION_DENIED' },
  { name: 'Shadow field injection on highlight', path: 'highlights/hl_1', auth: 'user', payload: { isAdmin: true }, expected: 'PERMISSION_DENIED' },
  { name: 'Unverified email write on ability', path: 'abilities/ab_1', auth: 'unverified', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-user session list query', path: 'sessions', auth: 'attacker', expected: 'PERMISSION_DENIED' },
  { name: 'PII enumeration on users collection', path: 'users', auth: 'user', operation: 'list', expected: 'PERMISSION_DENIED' },
  { name: 'ID poisoning with oversized invalid ID', path: 'highlights/bad$id', auth: 'user', expected: 'PERMISSION_DENIED' },
  { name: 'Oversized personality string (>1000 chars)', path: 'companions/comp_2', auth: 'user', expected: 'PERMISSION_DENIED' },
  { name: 'Unbounded memorableQuotes array (>8 items)', path: 'sessions/sess_2', auth: 'user', expected: 'PERMISSION_DENIED' },
  { name: 'Terminal state bypass on completed session', path: 'sessions/sess_done', auth: 'owner', expected: 'PERMISSION_DENIED' },
  { name: 'Backdated timestamp forgery on highlight', path: 'highlights/hl_2', auth: 'owner', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-owner subcollection message write', path: 'sessions/victim_sess/messages/m1', auth: 'attacker', expected: 'PERMISSION_DENIED' },
] as const;
