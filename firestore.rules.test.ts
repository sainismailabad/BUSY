/**
 * Firestore Security Rules Test Specification (Dirty Dozen Adversarial Suite)
 * Run against Firebase Emulator Suite with @firebase/rules-unit-testing.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated company read',
    path: '/companies/comp_1',
    operation: 'get',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified email write attempt',
    path: '/companies/comp_unverified',
    operation: 'create',
    auth: { uid: 'user_a', email_verified: false },
    payload: { ownerId: 'user_a', name: 'Unverified Traders' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Identity spoofing on company create',
    path: '/companies/comp_spoof',
    operation: 'create',
    auth: { uid: 'attacker', email_verified: true },
    payload: { ownerId: 'victim', name: 'Spoofed Co' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Cross-tenant PII read on company document',
    path: '/companies/comp_victim',
    operation: 'get',
    auth: { uid: 'other_user', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Orphaned account creation under nonexistent company',
    path: '/companies/missing_comp/accounts/acc_1',
    operation: 'create',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', companyId: 'missing_comp', name: 'Cash' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Cross-tenant voucher injection',
    path: '/companies/comp_victim/vouchers/vch_1',
    operation: 'create',
    auth: { uid: 'attacker', email_verified: true },
    payload: { ownerId: 'attacker', companyId: 'comp_victim' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Shadow ghost field injection (isAdmin)',
    path: '/companies/comp_1/accounts/acc_ghost',
    operation: 'create',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', companyId: 'comp_1', name: 'Cash', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'ID poisoning with invalid characters',
    path: '/companies/bad$id..invalid',
    operation: 'create',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', name: 'Bad ID Co' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Value poisoning on update (oversized name)',
    path: '/companies/comp_1',
    operation: 'update',
    auth: { uid: 'user_a', email_verified: true },
    payload: { name: 'X'.repeat(500) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Immutable ownerId tampering on update',
    path: '/companies/comp_1/vouchers/vch_1',
    operation: 'update',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'other_uid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Terminal state resurrection on cancelled voucher',
    path: '/companies/comp_1/vouchers/vch_cancelled',
    operation: 'update',
    auth: { uid: 'user_a', email_verified: true },
    payload: { status: 'posted' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unbounded array exhaustion (> 50 voucher items)',
    path: '/companies/comp_1/vouchers/vch_exhaust',
    operation: 'create',
    auth: { uid: 'user_a', email_verified: true },
    payload: {
      ownerId: 'user_a',
      companyId: 'comp_1',
      items: Array.from({ length: 55 }, () => ({ itemId: 'itm_1' })),
      entries: [],
    },
    expected: 'PERMISSION_DENIED',
  },
];
