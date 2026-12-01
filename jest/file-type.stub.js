// file-type is ESM-only and jest runs CommonJS, so specs load this stand-in.
// Specs that need real detection must mock file-type themselves.
module.exports = {
  fileTypeFromBuffer: async () => undefined,
  fileTypeStream: async (stream) => stream,
};
