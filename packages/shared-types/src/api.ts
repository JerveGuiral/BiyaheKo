import type { ReportStatus } from './reportStatus';

/** Response shapes shared by the API and the app. */

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: { id: string; role: Role; lguId?: string };
}

export type Role = 'commuter' | 'moderator' | 'admin' | 'lgu_officer';

export interface ReportSummary {
  id: string;
  clientUuid: string;
  type: string;
  cityId: string;
  /** Masked for display: "TRC-•••4". The full number never leaves the server except to the LGU. */
  vehicleNoMasked: string;
  fareCharged?: number;
  fareOfficial?: number;
  status: ReportStatus;
  createdAt: string;
  updatedAt: string;
  history: Array<{ from: ReportStatus | null; to: ReportStatus; at: string; remark?: string }>;
}

export interface Advisory {
  id: string;
  cityId: string;
  kind: 'flood' | 'suspension' | 'closure' | 'libreng_sakay' | 'weather';
  title: string;
  body: string;
  area?: { lat: number; lng: number; radiusM: number };
  sourceUrl?: string;
  verified: boolean;
  createdAt: string;
  validUntil: string;
}

export interface WaitEstimate {
  routeId: string;
  reports: number;
  /** Minutes since the newest sighting. */
  newestAgeMin: number | null;
  etaMinMin: number | null;
  etaMaxMin: number | null;
  confirmed: boolean;
}

export interface PackManifest {
  cityId: string;
  version: number;
  sizeBytes: number;
  sha256: string;
  url: string;
  sample: boolean;
}

/** RFC 7807 problem details with a localisable message key. */
export interface Problem {
  type: string;
  title: string;
  status: number;
  code: string;
  messageKey: string;
  detail?: string;
  errors?: Array<{ path: string; message: string }>;
}
