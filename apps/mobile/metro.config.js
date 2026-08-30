// Metro config for a pnpm workspace: pnpm's symlinked node_modules needs Metro to watch the
// workspace root too, so it can resolve @velo/shared and @velo/geo. Current Expo/Metro
// versions handle pnpm's symlinks out of the box, so this only adds `watchFolders` on top
// of expo/metro-config's defaults — see `expo-doctor`'s advice against overriding the
// resolver settings it flags.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('node:path');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

config.watchFolders = [workspaceRoot];

module.exports = config;
