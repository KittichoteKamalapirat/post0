import { UsersController } from './users.controller';

describe('workspace rename', () => {
  const renameWorkspace = jest.fn();
  const controller = Object.assign(Object.create(UsersController.prototype), {
    _orgService: { renameWorkspace },
  });
  const rename = (name: unknown, id = 'current', guest = false) =>
    controller.renameWorkspace({ id: 'owner', post0Guest: guest }, { id: 'current' }, id, name);

  beforeEach(() => renameWorkspace.mockReset());

  it('only saves the trimmed name in the active workspace', async () => {
    renameWorkspace.mockResolvedValue({ count: 1 });
    await expect(rename('  ทีม Shane  ')).resolves.toEqual({ id: 'current', name: 'ทีม Shane' });
    expect(renameWorkspace).toHaveBeenCalledWith('current', 'owner', 'ทีม Shane');
  });

  it('rejects guest and stale workspace requests before writing', async () => {
    await expect(rename('name', 'other')).rejects.toMatchObject({ status: 409 });
    await expect(rename('name', 'current', true)).rejects.toMatchObject({ status: 409 });
    expect(renameWorkspace).not.toHaveBeenCalled();
  });

  it.each(['  ', null, 'x'.repeat(81), 'a\nb'])('rejects invalid names', async value => {
    await expect(rename(value)).rejects.toMatchObject({ status: 400 });
    expect(renameWorkspace).not.toHaveBeenCalled();
  });

  it('rejects a missing active owner membership', async () => {
    renameWorkspace.mockResolvedValue({ count: 0 });
    await expect(rename('name')).rejects.toMatchObject({ status: 403 });
  });
});
