import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  deviceSchema,
  otpRequestSchema,
  otpVerifySchema,
  refreshSchema,
  type DeviceLogin,
  type OtpRequest,
  type OtpVerify,
} from '@biyaheko/shared-types';
import { ZodPipe } from '../common/zod.pipe.js';
import { AuthService } from './auth.service.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** The app calls this by itself before the first report. Mobile networks share addresses, so not too strict. */
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('device')
  @HttpCode(200)
  device(@Body(new ZodPipe(deviceSchema)) body: DeviceLogin) {
    return this.auth.deviceLogin(body.deviceKey);
  }

  // Phone number and code: for city staff and moderators, whose role hangs on their number.
  /** Per-IP throttle on top of the per-number cooldown in the service. */
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('otp/request')
  @HttpCode(202)
  request(@Body(new ZodPipe(otpRequestSchema)) body: OtpRequest) {
    return this.auth.requestOtp(body.phone);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('otp/verify')
  @HttpCode(200)
  verify(@Body(new ZodPipe(otpVerifySchema)) body: OtpVerify) {
    return this.auth.verifyOtp(body.phone, body.code);
  }

  @Post('refresh')
  @HttpCode(200)
  refresh(@Body(new ZodPipe(refreshSchema)) body: { refreshToken: string }) {
    return this.auth.refresh(body.refreshToken);
  }

  @Post('logout')
  @HttpCode(204)
  logout(@Body(new ZodPipe(refreshSchema)) body: { refreshToken: string }) {
    this.auth.logout(body.refreshToken);
  }
}
