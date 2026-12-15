import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import type { Env } from '../config/env.schema.js';
import type { UserResponse } from '../users/user.response.js';
import type { AuthUser } from './auth-user.js';
import {
  AuthService,
  type AuthSession,
  type LoginResponse,
} from './auth.service.js';
import { CurrentUser } from './current-user.decorator.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { Public } from './public.decorator.js';
import {
  REFRESH_COOKIE,
  clearRefreshCookie,
  setRefreshCookie,
} from './refresh-cookie.js';

@Controller('auth')
export class AuthController {
  private readonly secureCookies: boolean;

  constructor(
    private readonly auth: AuthService,
    config: ConfigService<Env, true>,
  ) {
    this.secureCookies =
      config.get('NODE_ENV', { infer: true }) === 'production';
  }

  @Public()
  @Post('register')
  register(@Body() dto: RegisterDto): Promise<UserResponse> {
    return this.auth.register(dto);
  }

  // 200 rather than POST's default 201: logging in creates no resource.
  // passthrough lets the handler set cookies and still return a body.
  @Public()
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LoginResponse> {
    return this.startSession(response, await this.auth.login(dto));
  }

  // Lets visitors try the app without signing up. Each visitor gets a
  // session of their own on the shared, read-only demo account.
  @Public()
  @Post('demo')
  @HttpCode(200)
  async demo(
    @Res({ passthrough: true }) response: Response,
  ): Promise<LoginResponse> {
    return this.startSession(response, await this.auth.loginAsDemo());
  }

  // Public because the access token has usually expired by the time the
  // client calls this; the refresh token cookie is the credential here.
  @Public()
  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LoginResponse> {
    const token = readRefreshToken(request);
    if (!token) {
      throw new UnauthorizedException('Missing refresh token');
    }

    try {
      return this.startSession(response, await this.auth.refresh(token));
    } catch (error) {
      // A cookie that no longer works is useless, so remove it.
      clearRefreshCookie(response, this.secureCookies);
      throw error;
    }
  }

  // Public so that signing out works even with an expired access token.
  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const token = readRefreshToken(request);
    if (token) {
      await this.auth.logout(token);
    }
    clearRefreshCookie(response, this.secureCookies);
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser): Promise<UserResponse> {
    return this.auth.me(user);
  }

  private startSession(
    response: Response,
    { refreshToken, ...body }: AuthSession,
  ): LoginResponse {
    setRefreshCookie(response, refreshToken, this.secureCookies);
    return body;
  }
}

function readRefreshToken(request: Request): string | undefined {
  const value: unknown = request.cookies?.[REFRESH_COOKIE];
  return typeof value === 'string' && value !== '' ? value : undefined;
}
