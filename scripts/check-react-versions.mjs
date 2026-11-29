import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const react = require('react/package.json').version;
const reactDom = require('react-dom/package.json').version;
if (react !== reactDom) {
  throw new Error(`React version mismatch: react=${react}, react-dom=${reactDom}. Install matching versions before deploying.`);
}
console.log(`React runtime versions match: ${react}`);
