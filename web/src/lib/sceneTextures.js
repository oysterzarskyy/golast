import * as THREE from 'three'

const textureCache = new Map()

function createPatternCanvas(type) {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Could not create a canvas for scene textures.')

  const baseColor = type === 'ground' ? '#cbd3bd' : type === 'sphere' ? '#d0d5da' : '#d4d0c8'
  context.fillStyle = baseColor
  context.fillRect(0, 0, canvas.width, canvas.height)

  if (type === 'block') {
    context.lineWidth = 2
    for (let row = 0; row < 4; row += 1) {
      const y = row * 32
      context.strokeStyle = 'rgba(25, 30, 34, 0.16)'
      context.beginPath()
      context.moveTo(0, y)
      context.lineTo(128, y)
      context.stroke()
      context.strokeStyle = 'rgba(255, 255, 255, 0.2)'
      context.beginPath()
      context.moveTo(0, y + 2)
      context.lineTo(128, y + 2)
      context.stroke()
      for (let column = row % 2 ? -32 : 0; column < 128; column += 32) {
        context.beginPath()
        context.moveTo(column, y)
        context.lineTo(column, y + 32)
        context.stroke()
      }
    }
  }

  let seed = type === 'ground' ? 0x31a5 : type === 'sphere' ? 0x51f3 : 0x2d19
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 0x100000000
  }
  const detailCount = type === 'ground' ? 220 : 160
  for (let index = 0; index < detailCount; index += 1) {
    const x = random() * canvas.width
    const y = random() * canvas.height
    const radius = type === 'ground' ? 1 + random() * 4 : 0.5 + random() * 2.5
    const alpha = 0.035 + random() * 0.1
    context.fillStyle = random() > 0.5
      ? `rgba(255,255,255,${alpha})`
      : `rgba(20,25,30,${alpha})`
    context.beginPath()
    context.ellipse(x, y, radius, radius * (type === 'ground' ? 0.45 : 1), random() * Math.PI, 0, Math.PI * 2)
    context.fill()
  }

  if (type === 'ground') {
    for (let index = 0; index < 70; index += 1) {
      const x = random() * canvas.width
      const y = random() * canvas.height
      context.strokeStyle = `rgba(49, 88, 59, ${0.08 + random() * 0.12})`
      context.lineWidth = 1
      context.beginPath()
      context.moveTo(x, y)
      context.lineTo(x + random() * 5 - 2.5, y - 2 - random() * 5)
      context.stroke()
    }
  }

  return canvas
}

function makeTexture(canvas, colorSpace, type) {
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = colorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  const repeat = type === 'ground' ? 48 : 1
  texture.repeat.set(repeat, repeat)
  texture.anisotropy = 4
  return texture
}

export function getSceneTextures(type) {
  let textures = textureCache.get(type)
  if (!textures) {
    const canvas = createPatternCanvas(type)
    textures = {
      map: makeTexture(canvas, THREE.SRGBColorSpace, type),
      bumpMap: makeTexture(canvas, THREE.NoColorSpace, type),
    }
    textureCache.set(type, textures)
  }
  return textures
}
