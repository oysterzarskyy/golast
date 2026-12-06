const DEFAULTS = Object.freeze({
  FFlagStudioShaderBumpMaps: true,
  FFlagStudioShaderDiagnostics: true,
})

function readBoolean(value, fallback) {
  if (value === 'true') return true
  if (value === 'false') return false
  return fallback
}

export function resolveShaderFlags(environment = {}) {
  return {
    FFlagStudioShaderBumpMaps: readBoolean(
      environment.VITE_FFLAG_STUDIO_SHADER_BUMP_MAPS,
      DEFAULTS.FFlagStudioShaderBumpMaps,
    ),
    FFlagStudioShaderDiagnostics: readBoolean(
      environment.VITE_FFLAG_STUDIO_SHADER_DIAGNOSTICS,
      DEFAULTS.FFlagStudioShaderDiagnostics,
    ),
  }
}
