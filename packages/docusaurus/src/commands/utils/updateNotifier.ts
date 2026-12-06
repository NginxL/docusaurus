/**
 * Copyright (c) Facebook, Inc. and its affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from 'node:path';
import {spawn} from 'node:child_process';
import {execa} from 'execa';
import semver from 'semver';
import {logger} from '@docusaurus/logger';
import {pathExists, readJSON} from '@docusaurus/fs';
import {DOCUSAURUS_VERSION} from '@docusaurus/utils';
import {getUpdateSuggestion} from './updateSuggestion';

type SitePackageJson = {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};

export type UpdateCheckCache = {
  lastCheck: number;
  latestVersion: string;
  canaryVersion?: string;
};

const CheckIntervalMs = 24 * 60 * 60 * 1000;

// Next to the bundler cache, so that `docusaurus clear` removes it
const CacheFilePath = path.resolve(
  process.versions.pnp ? '.yarn/.cache' : 'node_modules/.cache',
  'docusaurus/update-notifier.json',
);

/**
 * Notify user if `@docusaurus` packages are outdated
 */
export async function notifyUpdate(sitePkg: SitePackageJson): Promise<void> {
  if (isUpdateNotifierDisabled()) {
    return;
  }

  const cache = await getUpdateCheckCache();
  const suggestion = cache
    ? getUpdateSuggestion(DOCUSAURUS_VERSION, {
        latest: cache.latestVersion,
        canary: cache.canaryVersion,
      })
    : undefined;
  if (suggestion) {
    const upgradeCommand = await getUpgradeCommand(sitePkg, suggestion.tag);
    logger.info`Update available ${logger.dim(
      DOCUSAURUS_VERSION,
    )} → ${logger.green(suggestion.version)}

To upgrade Docusaurus packages with the ${suggestion.tag} version, run the following command:
code=${upgradeCommand}`;
    logger.newLine();
  }
}

function isUpdateNotifierDisabled(): boolean {
  return (
    'NO_UPDATE_NOTIFIER' in process.env ||
    process.env.NODE_ENV === 'test' ||
    Boolean(process.env.CI) ||
    !process.stdout.isTTY
  );
}

/**
 * Note: this is a 2-step process to avoid delaying cli usage by awaiting a
 * response:
 * - 1st run: trigger background job to check releases + store result
 * - 2nd run: display potential update to users
 *
 * cache data is stored in `node_modules/.cache/docusaurus/update-notifier.json`
 */
async function getUpdateCheckCache(): Promise<UpdateCheckCache | undefined> {
  const cache = await readCache();
  if (!cache || Date.now() - cache.lastCheck > CheckIntervalMs) {
    checkLatestVersionInBackground();
  }
  return cache;
}

async function readCache(): Promise<UpdateCheckCache | undefined> {
  try {
    const cache = (await readJSON(CacheFilePath)) as UpdateCheckCache;
    if (!semver.valid(cache.latestVersion)) {
      return undefined;
    }
    if (cache.canaryVersion && !semver.valid(cache.canaryVersion)) {
      delete cache.canaryVersion;
    }
    return cache;
  } catch {
    return undefined;
  }
}

// Not in-process: a fetch() blocked by a firewall keeps the CLI process alive
// until the 10s connect timeout, even once aborted
function checkLatestVersionInBackground(): void {
  spawn(
    process.execPath,
    [path.join(__dirname, 'updateNotifierCheck.js'), CacheFilePath],
    {detached: true, stdio: 'ignore'},
  ).unref();
}

async function getUpgradeCommand(
  sitePkg: SitePackageJson,
  tag: 'latest' | 'canary',
): Promise<string> {
  const siteDocusaurusPackagesForUpdate = Object.keys({
    ...sitePkg.dependencies,
    ...sitePkg.devDependencies,
  })
    .filter((p) => p.startsWith('@docusaurus'))
    .map((p) => p.concat(`@${tag}`))
    .join(' ');

  const yarnVersion = await getYarnVersion();
  if (!yarnVersion) {
    return `npm i ${siteDocusaurusPackagesForUpdate}`;
  }
  return yarnVersion >= 2
    ? `yarn up ${siteDocusaurusPackagesForUpdate}`
    : `yarn upgrade ${siteDocusaurusPackagesForUpdate}`;
}

async function getYarnVersion(): Promise<number | undefined> {
  if (!(await pathExists(path.resolve('yarn.lock')))) {
    return undefined;
  }

  const yarnVersionResult = await execa`yarn --version`;
  const majorVersion = parseInt(
    yarnVersionResult.stdout?.trim().split('.')[0] ?? '',
    10,
  );
  if (!Number.isNaN(majorVersion)) {
    return majorVersion;
  }

  return undefined;
}
