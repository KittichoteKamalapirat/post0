// isomorphic-dompurify pulls in a jsdom whose dependencies are ESM-only, which
// jest cannot load. It is only imported for its side effects at module load, so
// specs get an inert stand-in. A spec that sanitizes HTML must mock it itself.
const unavailable = () => {
  throw new Error(
    'isomorphic-dompurify is stubbed in jest; mock it in the spec'
  );
};

const DOMPurify = { addHook: () => undefined, sanitize: unavailable };

module.exports = { __esModule: true, default: DOMPurify, ...DOMPurify };
