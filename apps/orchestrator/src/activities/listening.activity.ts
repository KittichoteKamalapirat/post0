import { Injectable } from '@nestjs/common';
import { Activity, ActivityMethod } from 'nestjs-temporal-core';
import { ListenerService } from '@post0/nestjs-libraries/database/prisma/listeners/listener.service';

// An activity on main can never change its parameters, so each takes at most
// one object of ids: what a run has done is on its rows
@Injectable()
@Activity()
export class ListeningActivity {
  constructor(private _listenerService: ListenerService) {}

  @ActivityMethod()
  async startDueListeners() {
    return this._listenerService.startDue();
  }

  @ActivityMethod()
  async runListener({ runId }: { runId: string }) {
    return this._listenerService.run(runId);
  }

  @ActivityMethod()
  async failListenerRun({ runId }: { runId: string }) {
    return this._listenerService.failRun(runId);
  }
}
