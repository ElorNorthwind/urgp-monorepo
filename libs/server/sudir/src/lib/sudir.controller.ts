import {
  Body,
  Controller,
  Get,
  Logger,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { SudirService } from './sudir.service';

@Controller('sudir')
export class SudirController {
  constructor(private readonly sudir: SudirService) {}

  @Get('pow/:input')
  async getPow(@Param('input') input: string) {
    return this.sudir.generateSudirPoW(input);
  }

  @Get('edo/login')
  async loginEdo(
    @Query('login')
    login: string,
    @Query('password')
    password: string,
  ) {
    // Logger.debug(password);
    return this.sudir.loginEdo(login, password);
  }

  @Get('edo/master-login')
  async loginMasterEdo() {
    return this.sudir.loginMasterEdo();
  }

  @Post('suo/login')
  loginSuo(@Body() { login, password }: { login: string; password: string }) {
    return this.sudir.loginSuo(login, password);
  }

  @Get('suo/login/master')
  loginSuoMaster() {
    return this.sudir.loginMasterSuo();
  }
}
