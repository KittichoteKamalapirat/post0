import { Injectable } from '@nestjs/common';
import { ListeningSource } from '@post0/nestjs-libraries/listening/listening.source.interface';
import { TavilyWebSearch } from '@post0/nestjs-libraries/listening/sources/tavily.web-search';
import { WebSearchSource } from '@post0/nestjs-libraries/listening/sources/web-search.source';

// A new source is one class and one entry here
const sources: ListeningSource[] = [new WebSearchSource(new TavilyWebSearch())];

@Injectable()
export class ListeningManager {
  getSources() {
    return sources.filter((source) => source.isEnabled());
  }

  nameOf(identifier: string) {
    return (
      sources.find((source) => source.identifier === identifier)?.name ??
      identifier
    );
  }
}
