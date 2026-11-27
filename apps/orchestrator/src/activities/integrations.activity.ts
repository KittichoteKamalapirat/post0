import { Injectable } from '@nestjs/common';
import { Activity, ActivityMethod } from 'nestjs-temporal-core';
import { IntegrationService } from '@post0/nestjs-libraries/database/prisma/integrations/integration.service';
import { Integration } from '@prisma/client';
import { RefreshIntegrationService } from '@post0/nestjs-libraries/integrations/refresh.integration.service';

@Injectable()
@Activity()
export class IntegrationsActivity {
  constructor(
    private _integrationService: IntegrationService,
    private _refreshIntegrationService: RefreshIntegrationService
  ) {}

  @ActivityMethod()
  async getIntegrationsById(id: string, orgId: string) {
    return this._integrationService.getIntegrationById(orgId, id);
  }

  async refreshToken(integration: Integration) {
    return this._refreshIntegrationService.refresh(integration);
  }

  @ActivityMethod()
  async getChannelsForInformationRefresh() {
    return this._integrationService.getChannelsForInformationRefresh();
  }

  // One failing channel must not stop the others, it is retried next cycle
  @ActivityMethod()
  async refreshChannelInformation(orgId: string, id: string) {
    try {
      return await this._integrationService.refreshChannelInformation(orgId, id);
    } catch (err) {
      console.log('Failed to refresh channel information:', id, err);
      return false;
    }
  }

  @ActivityMethod()
  async eraseDeletedChannels() {
    return this._integrationService.eraseDeletedChannels();
  }
}
