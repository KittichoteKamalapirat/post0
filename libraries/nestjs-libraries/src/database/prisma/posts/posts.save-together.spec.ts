import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PostsRepository } from './posts.repository';

const failure = (code: string) =>
  new Prisma.PrismaClientKnownRequestError(code, {
    code,
    clientVersion: '6.5.0',
  });

const makeRepository = ($transaction: jest.Mock) =>
  new PostsRepository(
    {} as never, {} as never, {} as never, {} as never,
    {} as never, {} as never, { model: { $transaction } } as never
  );

describe('saving posts together', () => {
  it('runs again when another save got in the way', async () => {
    const transaction = jest
      .fn()
      .mockRejectedValueOnce(failure('P2034'))
      .mockResolvedValue('saved');
    await expect(
      makeRepository(transaction).saveTogether(async () => 'saved')
    ).resolves.toBe('saved');
    expect(transaction).toHaveBeenCalledTimes(2);
  });

  it('gives up with a conflict after three more tries', async () => {
    const transaction = jest.fn().mockRejectedValue(failure('P2034'));
    await expect(
      makeRepository(transaction).saveTogether(async () => 'saved')
    ).rejects.toThrow(ConflictException);
    expect(transaction).toHaveBeenCalledTimes(4);
  });

  it('does not run again when the post was edited somewhere else', async () => {
    const transaction = jest.fn().mockRejectedValue(failure('P2025'));
    await expect(
      makeRepository(transaction).saveTogether(async () => 'saved')
    ).rejects.toThrow(ConflictException);
    expect(transaction).toHaveBeenCalledTimes(1);
  });
});
