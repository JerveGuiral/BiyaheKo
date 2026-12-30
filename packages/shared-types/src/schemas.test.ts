import { describe, expect, it } from 'vitest';
import { canTransition, createReportSchema, isFinal, otpRequestSchema, vehicleNo } from './index';

describe('phone normalisation', () => {
  it('accepts local and international formats', () => {
    expect(otpRequestSchema.parse({ phone: '0917 123 4567' }).phone).toBe('+639171234567');
    expect(otpRequestSchema.parse({ phone: '+639171234567' }).phone).toBe('+639171234567');
    expect(otpRequestSchema.parse({ phone: '639171234567' }).phone).toBe('+639171234567');
  });
  it('rejects non-mobile numbers', () => {
    expect(otpRequestSchema.safeParse({ phone: '02 8123 4567' }).success).toBe(false);
  });
});

describe('createReportSchema', () => {
  const base = {
    clientUuid: '0b0d7d38-8d7e-4c0e-9a3b-6b1f0d2a9c11',
    type: 'overcharge',
    cityId: 'davao',
    vehicleNo: 'trc-1234',
    fareCharged: 8000,
    fareOfficial: 4000,
    occurredAt: '2026-12-20T08:00:00.000Z',
    consent: true,
  } as const;

  it('accepts a valid overcharge report and upper-cases the vehicle number', () => {
    const r = createReportSchema.parse(base);
    expect(r.vehicleNo).toBe('TRC-1234');
  });
  it('requires consent', () => {
    expect(createReportSchema.safeParse({ ...base, consent: false }).success).toBe(false);
  });
  it('requires both fares for an overcharge', () => {
    expect(createReportSchema.safeParse({ ...base, fareOfficial: undefined }).success).toBe(false);
  });
  it('rejects junk vehicle numbers', () => {
    expect(vehicleNo.safeParse('<script>').success).toBe(false);
  });
});

describe('report state machine', () => {
  it('follows the plan', () => {
    expect(canTransition('submitted', 'auto_checked')).toBe(true);
    expect(canTransition('in_review', 'forwarded_to_lgu')).toBe(true);
    expect(canTransition('submitted', 'forwarded_to_lgu')).toBe(false);
    expect(canTransition('action_taken', 'in_review')).toBe(false);
    expect(isFinal('merged')).toBe(true);
    expect(isFinal('in_review')).toBe(false);
  });
});
