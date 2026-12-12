// Vercel serverless function: every request is rewritten here (see vercel.json).
// `npm run build` compiles the Nest app to dist/ before Vercel bundles this file.
module.exports = require('../dist/serverless').default;
