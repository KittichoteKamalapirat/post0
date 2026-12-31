import {
  Body,
  Controller,
  Delete,
  Get,
  HttpException,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Organization, User } from '@prisma/client';
import { GetOrgFromRequest } from '@post0/nestjs-libraries/user/org.from.request';
import { GetUserFromRequest } from '@post0/nestjs-libraries/user/user.from.request';
import { LaunchpadService } from '@post0/nestjs-libraries/database/prisma/launchpad/launchpad.service';
import { AuthService } from '@post0/backend/services/auth/auth.service';
import {
  LaunchProductDto,
  LaunchpadPassDto,
  ReviewLaunchDto,
} from '@post0/nestjs-libraries/dtos/launchpad/launchpad.dto';

// The parts of the launch site that need an account. What everybody can read
// is in public.controller.ts
@ApiTags('Launchpad')
@Controller('/launchpad')
export class LaunchpadController {
  constructor(
    private _launchpadService: LaunchpadService,
    private _authService: AuthService
  ) {}

  // Signs the person in on the address of the launch site, see
  // auth.controller.ts
  @Post('/pass')
  getPass(
    @GetUserFromRequest() user: User,
    @GetOrgFromRequest() org: Organization,
    @Body() body: LaunchpadPassDto
  ) {
    if (!LaunchpadService.enabled()) {
      throw new HttpException('Not found', 404);
    }
    return { pass: this._authService.launchpadPass(user.id, org.id, body.state) };
  }

  @Get('/mine')
  getMine(@GetOrgFromRequest() org: Organization) {
    return this._launchpadService.getMine(org.id);
  }

  @Get('/votes')
  getVotes(@GetUserFromRequest() user: User) {
    return this._launchpadService.getVotes(user.id);
  }

  @Get('/review')
  getForReview(@GetUserFromRequest() user: User) {
    this.assertAdmin(user);
    return this._launchpadService.getForReview();
  }

  @Post('/products')
  launch(
    @GetOrgFromRequest() org: Organization,
    @Body() body: LaunchProductDto
  ) {
    return this._launchpadService.launch(org.id, body);
  }

  @Delete('/products/:id')
  remove(@GetOrgFromRequest() org: Organization, @Param('id') id: string) {
    return this._launchpadService.remove(org.id, id);
  }

  @Post('/products/:id/vote')
  vote(@GetUserFromRequest() user: User, @Param('id') id: string) {
    return this._launchpadService.vote(user.id, id, true);
  }

  @Delete('/products/:id/vote')
  unvote(@GetUserFromRequest() user: User, @Param('id') id: string) {
    return this._launchpadService.vote(user.id, id, false);
  }

  @Put('/products/:id/review')
  review(
    @GetUserFromRequest() user: User,
    @Param('id') id: string,
    @Body() body: ReviewLaunchDto
  ) {
    this.assertAdmin(user);
    return this._launchpadService.review(id, body);
  }

  private assertAdmin(user: User) {
    if (!user.isSuperAdmin) {
      throw new HttpException('Unauthorized', 400);
    }
  }
}
