import { HttpException, Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

// Runs after AuthMiddleware on the controllers a guest workspace may not use.
// Not an HttpForbiddenException, HttpExceptionFilter turns that into a logout
@Injectable()
export class GuestMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    // @ts-ignore
    if (req.org?.post0Guest) {
      throw new HttpException('Guest accounts cannot use this feature', 403);
    }
    next();
  }
}
