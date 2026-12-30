import { z } from 'zod';

/** "7.0688,125.6035" → { lat, lng } */
export const latLngParam = z
  .string()
  .regex(/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/, { message: 'expected "lat,lng"' })
  .transform((s) => {
    const [lat, lng] = s.split(',').map(Number) as [number, number];
    return { lat, lng };
  })
  .refine((p) => Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180, { message: 'out_of_range' });

export const cityParam = z.string().regex(/^[a-z0-9-]{2,40}$/).default('davao');
export const langParam = z.enum(['tl', 'en', 'ceb']).default('tl');
