import { Body, Controller, Delete, Get, Header, HttpCode, Inject, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { otpRequestSchema, otpVerifySchema } from '@biyaheko/shared-types';
import { AuthService, type JwtClaims } from '../auth/auth.service.js';
import { AuthGuard, CurrentUser } from '../auth/guards.js';
import { AppError } from '../common/problem.filter.js';
import { CONFIG, type AppConfig } from '../config.js';
import { AccountService } from './account.service.js';
import { codeForm, deletedPage, phoneForm, privacyPage } from './pages.js';

@Controller('me')
export class AccountController {
  constructor(private readonly accounts: AccountService) {}

  @UseGuards(AuthGuard)
  @Delete()
  @HttpCode(200)
  remove(@CurrentUser() user: JwtClaims) {
    return this.accounts.delete(user.sub);
  }
}

/** Plain web pages (no scripts): the app stores ask for a privacy page and a way to delete an account without the app. */
@Controller()
export class PublicPagesController {
  constructor(
    private readonly auth: AuthService,
    private readonly accounts: AccountService,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  @Get('privacy')
  @Header('Content-Type', 'text/html; charset=utf-8')
  privacy() {
    return privacyPage(this.config);
  }

  @Get('delete-account')
  @Header('Content-Type', 'text/html; charset=utf-8')
  start() {
    return phoneForm(this.config);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('delete-account/code')
  @HttpCode(200)
  @Header('Content-Type', 'text/html; charset=utf-8')
  async sendCode(@Body() body: Record<string, unknown>) {
    const parsed = otpRequestSchema.safeParse({ phone: body?.phone });
    if (!parsed.success) return phoneForm(this.config, 'That is not a valid Philippine mobile number.');
    try {
      await this.auth.requestOtp(parsed.data.phone);
    } catch (e) {
      if (e instanceof AppError) return phoneForm(this.config, 'Please wait a minute before asking for another code.');
      throw e;
    }
    return codeForm(this.config, parsed.data.phone);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('delete-account/confirm')
  @HttpCode(200)
  @Header('Content-Type', 'text/html; charset=utf-8')
  async confirm(@Body() body: Record<string, unknown>) {
    const parsed = otpVerifySchema.safeParse({ phone: body?.phone, code: body?.code });
    if (!parsed.success) return phoneForm(this.config, 'The number or the code is not valid. Please start again.');
    let userId: string;
    try {
      userId = (await this.auth.verifyOtp(parsed.data.phone, parsed.data.code)).user.id;
    } catch (e) {
      if (e instanceof AppError) return codeForm(this.config, parsed.data.phone, 'That code is wrong or has expired.');
      throw e;
    }
    await this.accounts.delete(userId);
    return deletedPage(this.config);
  }
}
