/**
 * Copyright (c) Facebook, Inc. and its affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import semver from 'semver';

export type UpdateDistTags = {
  latest?: string;
  canary?: string;
};

export type UpdateSuggestion = {
  version: string;
  tag: 'latest' | 'canary';
};

const CanaryVersionPattern = /^(.+)-canary-(\d+)$/;

function parseCanaryVersion(
  version: string,
): {base: string; commitCount: number} | undefined {
  const match = CanaryVersionPattern.exec(version);
  if (!match || !semver.valid(match[1])) {
    return undefined;
  }
  return {base: match[1]!, commitCount: Number(match[2])};
}

/**
 * Choose the release channel and version an installation should upgrade to.
 * Stable and prerelease users only follow `latest`; canary users can also
 * follow newer canary builds when stable is not newer than their base version.
 */
export function getUpdateSuggestion(
  currentVersion: string,
  distTags: UpdateDistTags,
): UpdateSuggestion | undefined {
  const latest = semver.valid(distTags.latest ?? '') ?? undefined;
  const currentCanary = parseCanaryVersion(currentVersion);

  if (currentCanary) {
    if (latest && semver.gt(latest, currentCanary.base)) {
      return {version: latest, tag: 'latest'};
    }

    const canary = semver.valid(distTags.canary ?? '') ?? undefined;
    const nextCanary = canary ? parseCanaryVersion(canary) : undefined;
    if (
      canary &&
      nextCanary?.base === currentCanary.base &&
      nextCanary.commitCount > currentCanary.commitCount
    ) {
      return {version: canary, tag: 'canary'};
    }
    return undefined;
  }

  if (latest && semver.gt(latest, currentVersion)) {
    return {version: latest, tag: 'latest'};
  }
  return undefined;
}
