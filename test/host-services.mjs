// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import test from 'node:test'

const workspace = process.env.GEASTACK_ROOT || resolve(import.meta.dirname, '../..')
const target = resolve(import.meta.dirname, '../packages/geastack-pebble/targets/pebble')
const services = resolve(target, 'runtime/pebble_services.cpp')
const host = resolve(workspace, 'core/packages/host/include')
const core = resolve(workspace, 'core/packages/core/include')

test('Pebble implements the e-paper operations declared by the workspace Host', () => {
  const compile = (...args) =>
    execFileSync(process.env.CXX || 'c++', [
      '-std=c++20', '-fno-rtti', '-fno-threadsafe-statics',
      '-include', resolve(target, 'include/pebble_prelude.h'),
      '-I', host, '-I', core, '-x', 'c++', ...args
    ], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 })

  // Host 0.1.43 and 0.1.44 predate the optional pixel-drive API.
  const macros = compile('-E', '-dM', '-include', 'host/backends.h', '/dev/null')
  const methods = ['setEpaperRefreshConfig', 'epaperFullRefresh', 'setEpaperGrayscale', 'setEpaperFullOnCover']
  if (/^#define GEA_HOST_HAS_EPAPER_PIXEL_DRIVE 1$/m.test(macros)) {
    methods.push('setEpaperPixelDrive', 'setEpaperPixelDriveCleaning')
  }

  // Compiling checks signatures. A declaration with no definition also
  // compiles, so check the function labels GCC and Clang emit on Linux
  // and macOS. No SDK, shell implementation or object file is needed.
  const assembly = compile('-S', '-o', '-', services)
  for (const method of methods) {
    const label = new RegExp('^_+ZN3gea9framework7display14DisplayBackend' + method.length + method + 'E[^\\s:]*:', 'm')
    assert.ok(label.test(assembly), 'Missing DisplayBackend::' + method + ' definition')
  }
})
