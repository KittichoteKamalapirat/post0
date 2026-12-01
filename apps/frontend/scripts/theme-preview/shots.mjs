const desktop = { width: 1440, height: 900 };
const phone = { width: 390, height: 844 };

export const shots = [
  { name: 'ios-connect-accounts', title: 'Connect accounts (opened from iOS)', path: '/provider/add', viewport: phone, auth: true },
  { name: 'ios-sign-in', title: 'Sign in (opened from iOS)', path: '/auth/login', viewport: phone, auth: false },
  { name: 'calendar', title: 'Calendar', path: '/launches', viewport: desktop, auth: true },
  { name: 'calendar-month', title: 'Calendar, month', path: '/launches', viewport: desktop, auth: true, steps: ['Month'] },
  { name: 'calendar-list', title: 'Calendar, list', path: '/launches', viewport: desktop, auth: true, steps: ['List view'] },
  { name: 'add-channel', title: 'Add channel modal', path: '/launches', viewport: desktop, auth: true, steps: ['Add Channel'] },
  { name: 'create-post', title: 'Create post', path: '/launches', viewport: desktop, auth: true, steps: ['Create Post'] },
  {
    name: 'create-post-filled',
    title: 'Create post, channel selected and text typed',
    path: '/launches',
    viewport: desktop,
    auth: true,
    steps: ['Create Post', { role: 'switch', name: 'Maya Bakes' }, { type: 'Fresh sourdough out of the oven this morning.' }],
  },
  { name: 'sign-in', title: 'Sign in', path: '/auth/login', viewport: desktop, auth: false },
];
