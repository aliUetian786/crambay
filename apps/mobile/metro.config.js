// Metro config for the monorepo: lets the app import the shared package from ../../packages/shared.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');
const sharedEntry = path.resolve(monorepoRoot, 'packages/shared/src/index.ts');

const config = getDefaultConfig(projectRoot);
config.watchFolders = [path.resolve(monorepoRoot, 'packages/shared')];
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, 'node_modules'), path.resolve(monorepoRoot, 'node_modules')];
// Bundle @noteloop/shared from its TypeScript source: npm installs the file: dependency as a Windows
// junction (which Metro does not follow), and packages/shared/dist is not built on EAS build servers.
const defaultResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === '@noteloop/shared') return { type: 'sourceFile', filePath: sharedEntry };
  return (defaultResolve ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
