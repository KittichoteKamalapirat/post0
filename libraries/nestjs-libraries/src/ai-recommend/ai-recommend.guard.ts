import { ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { isIPv6 } from 'net';
import { ThrottlerRealIpGuard } from '@post0/nestjs-libraries/throttler/throttler.provider';
import { AiRecommendService } from '@post0/nestjs-libraries/ai-recommend/ai-recommend.service';

// An IPv6 visitor has a whole /64 of addresses, so that network is the visitor.
// An IPv4 address written as IPv6 stays itself
const visitorOf = (address: string) => {
  const ip = address.split('%')[0];
  if (!isIPv6(ip)) {
    return ip;
  }
  // one spelling: lower case, no leading zeros, "::" once, no dotted end
  const [head, tail] = new URL(`http://[${ip}]`).hostname
    .slice(1, -1)
    .split('::');
  const groupsOf = (part?: string) => (part ? part.split(':') : []);
  const left = groupsOf(head);
  const right = groupsOf(tail);
  const groups = [
    ...left,
    ...Array<string>(8 - left.length - right.length).fill('0'),
    ...right,
  ];
  if (groups.slice(0, 6).join(':') === '0:0:0:0:0:ffff') {
    return groups
      .slice(6)
      .flatMap((group) => [
        parseInt(group, 16) >> 8,
        parseInt(group, 16) & 255,
      ])
      .join('.');
  }
  return `${groups.slice(0, 4).join(':')}::/64`;
};

@Injectable()
export class AiRecommendThrottlerGuard extends ThrottlerRealIpGuard {
  @Inject(AiRecommendService)
  private _aiRecommendService: AiRecommendService;

  // reading a result that is already kept is not one of the day's checks
  protected override shouldSkip(context: ExecutionContext) {
    return this._aiRecommendService.keeps(
      context.switchToHttp().getRequest().body
    );
  }

  protected override async getTracker(req: Record<string, any>) {
    return visitorOf(await super.getTracker(req));
  }
}
