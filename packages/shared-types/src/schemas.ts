import { z } from 'zod';

/** PH mobile number: 09XXXXXXXXX or +639XXXXXXXXX. Normalised to +639XXXXXXXXX. */
export const phPhone = z
  .string()
  .trim()
  .transform((s) => s.replace(/[\s-]/g, ''))
  .refine((s) => /^(\+639|09|639)\d{9}$/.test(s), { message: 'invalid_phone' })
  .transform((s) => `+639${s.slice(-9)}`);

export const latLng = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const discountType = z.enum(['none', 'student', 'senior', 'pwd']);
export const sortBy = z.enum(['cheapest', 'fastest', 'fewest_transfers']);
export const uuid = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i, { message: 'invalid_uuid' });

export const otpRequestSchema = z.object({ phone: phPhone });
export const otpVerifySchema = z.object({
  phone: phPhone,
  code: z.string().regex(/^\d{6}$/, { message: 'invalid_code' }),
});
/** A random secret made by the app on first use: 32 bytes as hex. It stands for one phone, not a person. */
export const deviceSchema = z.object({ deviceKey: z.string().regex(/^[0-9a-f]{64}$/, { message: 'invalid_device_key' }) });
export const refreshSchema = z.object({ refreshToken: z.string().min(20) });

/** Vehicle plate or tricycle body number: letters, digits, spaces and dashes. */
export const vehicleNo = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9][A-Z0-9 -]{1,14}$/, { message: 'invalid_vehicle_no' });

export const reportType = z.enum(['overcharge', 'refusal', 'reckless', 'harassment', 'other']);

/** Money in centavos, as integers, capped at ₱10,000 to catch typos. */
const centavos = z.number().int().min(0).max(1_000_000);

export const createReportSchema = z
  .object({
    /** Client-generated id: the server ignores a repeat of the same id (offline queue). */
    clientUuid: uuid,
    type: reportType,
    cityId: z.string().min(1).max(40),
    vehicleNo,
    fareCharged: centavos.optional(),
    fareOfficial: centavos.optional(),
    fromZoneId: z.string().max(40).optional(),
    toZoneId: z.string().max(40).optional(),
    location: latLng.optional(),
    occurredAt: z.string().datetime(),
    note: z.string().trim().max(500).optional(),
    consent: z.literal(true),
  })
  .refine((r) => r.type !== 'overcharge' || (r.fareCharged !== undefined && r.fareOfficial !== undefined), {
    message: 'overcharge_needs_fares',
    path: ['fareCharged'],
  });

export const sightingSchema = z.object({
  kind: z.enum(['vehicle', 'queue', 'flood']),
  cityId: z.string().min(1).max(40),
  routeId: z.string().max(60).optional(),
  /** Direction of travel along the route's stop list (reverse = from the last stop back). */
  direction: z.enum(['forward', 'reverse']).optional(),
  location: latLng,
  /** Queue length estimate, or flood depth label. */
  queueSize: z.number().int().min(0).max(500).optional(),
  floodLevel: z.enum(['gutter', 'knee', 'waist', 'not_passable']).optional(),
});

export const correctionSchema = z.object({
  cityId: z.string().min(1).max(40),
  routeId: z.string().max(60).optional(),
  stopId: z.string().max(60).optional(),
  kind: z.enum(['route_wrong', 'route_missing', 'stop_wrong', 'fare_wrong', 'other']),
  message: z.string().trim().min(5).max(1000),
  location: latLng.optional(),
});

export const moderationDecisionSchema = z.object({
  decision: z.enum(['forward', 'reject']),
  remark: z.string().trim().max(500).optional(),
});

export const lguDecisionSchema = z.object({
  decision: z.enum(['action_taken', 'no_action']),
  remark: z.string().trim().max(500).optional(),
});

export type OtpRequest = z.infer<typeof otpRequestSchema>;
export type DeviceLogin = z.infer<typeof deviceSchema>;
export type OtpVerify = z.infer<typeof otpVerifySchema>;
export type CreateReport = z.infer<typeof createReportSchema>;
export type CreateReportInput = z.input<typeof createReportSchema>;
export type Sighting = z.infer<typeof sightingSchema>;
export type Correction = z.infer<typeof correctionSchema>;
export type ModerationDecision = z.infer<typeof moderationDecisionSchema>;
export type LguDecision = z.infer<typeof lguDecisionSchema>;
