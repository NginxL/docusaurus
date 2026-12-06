/**
 * Copyright (c) Facebook, Inc. and its affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {describe, expect, it} from 'vitest';
import {getUpdateSuggestion} from '../updateSuggestion';

describe('getUpdateSuggestion', () => {
  it('suggests a newer stable release', () => {
    expect(
      getUpdateSuggestion('4.0.0', {latest: '4.1.0', canary: '4.1.0-canary-9000'}),
    ).toEqual({version: '4.1.0', tag: 'latest'});
  });

  it('does not suggest an older stable release or a canary', () => {
    expect(
      getUpdateSuggestion('4.1.0', {latest: '4.0.0', canary: '4.2.0-canary-9000'}),
    ).toBeUndefined();
  });

  it('suggests stable to prerelease users only when it is newer', () => {
    expect(
      getUpdateSuggestion('4.0.0-beta.1', {latest: '4.0.0'}),
    ).toEqual({version: '4.0.0', tag: 'latest'});
    expect(
      getUpdateSuggestion('4.1.0-beta.1', {latest: '4.0.0'}),
    ).toBeUndefined();
  });

  it('does not suggest stable older than a canary base version', () => {
    expect(
      getUpdateSuggestion('4.0.0-canary-7182', {
        latest: '4.0.0',
        canary: '4.0.0-canary-7400',
      }),
    ).toEqual({version: '4.0.0-canary-7400', tag: 'canary'});
  });

  it('compares canary commit counts numerically', () => {
    expect(
      getUpdateSuggestion('4.0.0-canary-9999', {
        latest: '4.0.0',
        canary: '4.0.0-canary-10000',
      }),
    ).toEqual({version: '4.0.0-canary-10000', tag: 'canary'});
  });

  it('prefers a stable release newer than the canary base', () => {
    expect(
      getUpdateSuggestion('4.0.0-canary-10000', {
        latest: '4.1.0',
        canary: '4.1.0-canary-11000',
      }),
    ).toEqual({version: '4.1.0', tag: 'latest'});
  });

  it('does not suggest the same or an older canary build', () => {
    expect(
      getUpdateSuggestion('4.0.0-canary-10000', {
        latest: '4.0.0',
        canary: '4.0.0-canary-10000',
      }),
    ).toBeUndefined();
    expect(
      getUpdateSuggestion('4.0.0-canary-10000', {
        latest: '4.0.0',
        canary: '4.0.0-canary-9999',
      }),
    ).toBeUndefined();
  });

  it('ignores canary tags for a different base version', () => {
    expect(
      getUpdateSuggestion('4.0.0-canary-10000', {
        latest: '4.0.0',
        canary: '4.1.0-canary-11000',
      }),
    ).toBeUndefined();
  });
});
