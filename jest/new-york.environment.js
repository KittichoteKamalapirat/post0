// A spec that names this in its docblock runs west of UTC, where a date with no
// time reads as the day before. Jest gives a spec a copy of process.env, so the
// zone has to be set out here
const { TestEnvironment } = require('jest-environment-node');

module.exports = class extends TestEnvironment {
  async setup() {
    this.zone = process.env.TZ;
    process.env.TZ = 'America/New_York';
    await super.setup();
  }

  async teardown() {
    await super.teardown();
    if (this.zone === undefined) {
      delete process.env.TZ;
    } else {
      process.env.TZ = this.zone;
    }
  }
};
