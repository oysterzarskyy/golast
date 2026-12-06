import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolveShaderFlags } from './shaderFlags.js'

test('shader flags preserve the existing renderer defaults', () => {
  assert.deepEqual(resolveShaderFlags(), {
    FFlagStudioShaderBumpMaps: true,
    FFlagStudioShaderDiagnostics: true,
  })
})

test('only allowlisted literal boolean values override shader flags', () => {
  assert.deepEqual(resolveShaderFlags({
    VITE_FFLAG_STUDIO_SHADER_BUMP_MAPS: 'false',
    VITE_FFLAG_STUDIO_SHADER_DIAGNOSTICS: 'true',
    VITE_FFLAG_UNKNOWN_SHADER: 'false',
  }), {
    FFlagStudioShaderBumpMaps: false,
    FFlagStudioShaderDiagnostics: true,
  })
})

test('malformed shader flag values fall back to defaults', () => {
  assert.deepEqual(resolveShaderFlags({
    VITE_FFLAG_STUDIO_SHADER_BUMP_MAPS: 'false; alert(1)',
    VITE_FFLAG_STUDIO_SHADER_DIAGNOSTICS: '1',
  }), {
    FFlagStudioShaderBumpMaps: true,
    FFlagStudioShaderDiagnostics: true,
  })
})
