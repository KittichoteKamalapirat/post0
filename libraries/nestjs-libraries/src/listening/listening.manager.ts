import { Injectable } from '@nestjs/common';
import { DataforseoService } from '@post0/nestjs-libraries/dataforseo/dataforseo.service';
import { ListeningSource } from '@post0/nestjs-libraries/listening/listening.source.interface';
import { DataforseoWebSearch } from '@post0/nestjs-libraries/listening/sources/dataforseo.web-search';
import { TavilyWebSearch } from '@post0/nestjs-libraries/listening/sources/tavily.web-search';
import { WebSearchSource } from '@post0/nestjs-libraries/listening/sources/web-search.source';

@Injectable()
export class ListeningManager {
  // A new source is one class and one entry here
  private _sources: ListeningSource[];

  constructor(dataforseoService: DataforseoService) {
    this._sources = [
      // the first search service that has its key is the one asked
      new WebSearchSource([
        new DataforseoWebSearch(dataforseoService),
        new TavilyWebSearch(),
      ]),
    ];
  }

  getSources() {
    return this._sources.filter((source) => source.isEnabled());
  }

  nameOf(identifier: string) {
    return (
      this._sources.find((source) => source.identifier === identifier)?.name ??
      identifier
    );
  }
}
