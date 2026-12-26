import { UsersController } from './users.controller';

describe('deleting an account with a web subscription', () => {
  const make = (plan: () => Promise<string>, orgs = [{ id: 'org-1', subscription: null }]) => {
    const controller = Object.create(UsersController.prototype);
    controller.post0Access = { enabled: () => true, revenueCatPlan: jest.fn(plan) };
    controller._userService = {
      getOrgsToDeleteForAccount: jest.fn().mockResolvedValue(orgs),
      deleteAccount: jest.fn(),
    };
    controller._paymentService = { cancelAllSubscriptions: jest.fn() };
    return controller;
  };
  const remove = (controller: any) =>
    controller.deleteAccount({ id: 'user-1' }, { cookies: {}, headers: {}, body: {} }, {});

  it('refuses while a card subscription billed by RevenueCat is active', async () => {
    const controller = make(async () => 'stripe');
    await expect(remove(controller)).rejects.toMatchObject({ status: 409 });
    expect(controller._userService.deleteAccount).not.toHaveBeenCalled();
  });

  it('refuses when the subscription cannot be checked', async () => {
    const controller = make(async () => {
      throw new Error('down');
    });
    await expect(remove(controller)).rejects.toMatchObject({ status: 409 });
  });

  it('still deletes with an App Store subscription, which Apple bills', async () => {
    const controller = make(async () => 'apple');
    controller.logout = jest.fn();
    await remove(controller);
    expect(controller._userService.deleteAccount).toHaveBeenCalledWith('user-1');
  });

  it('does not ask RevenueCat about a workspace that has its own subscription row', async () => {
    const controller = make(async () => 'stripe', [{ id: 'org-1', subscription: { id: 's' } } as any]);
    controller.logout = jest.fn();
    await remove(controller);
    expect(controller.post0Access.revenueCatPlan).not.toHaveBeenCalled();
  });
});
