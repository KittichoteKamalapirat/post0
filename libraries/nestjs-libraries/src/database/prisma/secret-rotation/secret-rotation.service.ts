import { Injectable, Logger } from '@nestjs/common';
import { AuthService } from '@post0/helpers/auth/auth.service';
import {
  ENCRYPTED_COLUMNS,
  EncryptedModel,
  SecretRotationRepository,
} from '@post0/nestjs-libraries/database/prisma/secret-rotation/secret-rotation.repository';

@Injectable()
export class SecretRotationService {
  constructor(private _secretRotationRepository: SecretRotationRepository) {}

  // Runs on every boot while JWT_SECRET_PREVIOUS is set. Values that already
  // use the current secret are skipped, so running it again is safe.
  async rotate() {
    const previous = process.env.JWT_SECRET_PREVIOUS;
    if (!previous || previous === process.env.JWT_SECRET) {
      return;
    }

    for (const model of Object.keys(ENCRYPTED_COLUMNS) as EncryptedModel[]) {
      for (const column of ENCRYPTED_COLUMNS[model]) {
        const { moved, skipped } = await this.rotateColumn(
          model,
          column,
          previous
        );
        Logger.log(
          `${model}.${column}: ${moved} moved, ${skipped} skipped`,
          'JWT_SECRET rotation'
        );
      }
    }
  }

  private async rotateColumn(
    model: EncryptedModel,
    column: string,
    previous: string
  ) {
    let moved = 0;
    let skipped = 0;
    let after: string | undefined;

    while (true) {
      const rows = await this._secretRotationRepository.getPage(
        model,
        column,
        after
      );
      if (!rows.length) {
        return { moved, skipped };
      }

      for (const row of rows) {
        const value = AuthService.reencrypt(row[column], previous);
        if (!value) {
          skipped++;
          continue;
        }
        const { count } = await this._secretRotationRepository.replace(
          model,
          column,
          row,
          value
        );
        moved += count;
      }

      after = rows[rows.length - 1].id;
    }
  }
}
