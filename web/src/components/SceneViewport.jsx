import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { resolveShaderFlags } from '../lib/shaderFlags.js'
import { getSceneTextures } from '../lib/sceneTextures.js'

const shaderFlags = resolveShaderFlags(import.meta.env)

export default function SceneViewport({ parts, selectedId, onSelect, className = '' }) {
  const containerRef = useRef(null)
  const groupRef = useRef(null)
  const onSelectRef = useRef(onSelect)
  const [viewportError, setViewportError] = useState('')

  useEffect(() => {
    onSelectRef.current = onSelect
  }, [onSelect])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return undefined

    let renderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true })
    } catch {
      window.setTimeout(() => {
        if (container.isConnected) setViewportError('This browser could not start a WebGL viewport.')
      }, 0)
      return undefined
    }

    renderer.debug.checkShaderErrors = shaderFlags.FFlagStudioShaderDiagnostics
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.15
    renderer.domElement.setAttribute('aria-label', 'Interactive 3D world viewport')
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#141a20')
    scene.fog = new THREE.Fog('#141a20', 28, 90)

    const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 250)
    camera.position.set(12, 10, 14)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.target.set(0, 1, 0)
    controls.maxPolarAngle = Math.PI * 0.48
    controls.minDistance = 4
    controls.maxDistance = 50

    scene.add(new THREE.HemisphereLight('#d9efff', '#3a463a', 2.2))
    const keyLight = new THREE.DirectionalLight('#fff0d5', 3)
    keyLight.position.set(8, 14, 7)
    keyLight.castShadow = true
    keyLight.shadow.mapSize.set(1024, 1024)
    keyLight.shadow.camera.left = -30
    keyLight.shadow.camera.right = 30
    keyLight.shadow.camera.top = 30
    keyLight.shadow.camera.bottom = -30
    scene.add(keyLight)

    const groundTextures = getSceneTextures('ground')
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.MeshStandardMaterial({
        color: '#8fa28a',
        map: groundTextures.map,
        bumpMap: shaderFlags.FFlagStudioShaderBumpMaps ? groundTextures.bumpMap : null,
        bumpScale: 0.08,
        roughness: 0.96,
      }),
    )
    ground.rotation.x = -Math.PI / 2
    ground.position.y = -0.035
    ground.receiveShadow = true
    scene.add(ground)

    const grid = new THREE.GridHelper(80, 80, '#657d70', '#394540')
    grid.position.y = 0.01
    scene.add(grid)

    const objects = new THREE.Group()
    scene.add(objects)
    groupRef.current = objects

    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    const handleClick = (event) => {
      const bounds = renderer.domElement.getBoundingClientRect()
      pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1
      pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      const [hit] = raycaster.intersectObjects(objects.children)
      if (hit?.object.userData.partId) onSelectRef.current?.(hit.object.userData.partId)
    }
    renderer.domElement.addEventListener('click', handleClick)

    const resizeObserver = new ResizeObserver(() => {
      const { width, height } = container.getBoundingClientRect()
      if (!width || !height) return
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setSize(width, height)
    })
    resizeObserver.observe(container)
    const initialSize = container.getBoundingClientRect()
    renderer.setSize(initialSize.width || 640, initialSize.height || 420)
    camera.aspect = (initialSize.width || 640) / (initialSize.height || 420)
    camera.updateProjectionMatrix()

    let animationFrame
    const render = () => {
      animationFrame = window.requestAnimationFrame(render)
      controls.update()
      renderer.render(scene, camera)
    }
    render()

    return () => {
      window.cancelAnimationFrame(animationFrame)
      resizeObserver.disconnect()
      renderer.domElement.removeEventListener('click', handleClick)
      controls.dispose()
      scene.traverse((object) => {
        if (object.geometry) object.geometry.dispose()
        if (object.material) {
          for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.dispose()
        }
      })
      renderer.dispose()
      renderer.domElement.remove()
      groupRef.current = null
    }
  }, [])

  useEffect(() => {
    const group = groupRef.current
    if (!group) return

    for (const object of group.children) {
      object.geometry.dispose()
      object.material.dispose()
    }
    group.clear()

    for (const part of parts) {
      const geometry = part.shape === 'sphere'
        ? new THREE.SphereGeometry(0.5, 28, 20)
        : new THREE.BoxGeometry(1, 1, 1)
      const textures = getSceneTextures(part.shape)
      const material = new THREE.MeshStandardMaterial({
        color: part.color,
        map: textures.map,
        bumpMap: shaderFlags.FFlagStudioShaderBumpMaps ? textures.bumpMap : null,
        bumpScale: part.shape === 'sphere' ? 0.025 : 0.04,
        roughness: part.shape === 'sphere' ? 0.48 : 0.74,
        metalness: part.shape === 'sphere' ? 0.08 : 0.02,
        emissive: part.id === selectedId ? '#1b4730' : '#000000',
        emissiveIntensity: 0.7,
      })
      const mesh = new THREE.Mesh(geometry, material)
      mesh.position.set(part.x, part.y, part.z)
      mesh.scale.set(part.scaleX, part.scaleY, part.scaleZ)
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.userData.partId = part.id
      group.add(mesh)
    }
  }, [parts, selectedId])

  return (
    <div className={`relative min-h-70 overflow-hidden bg-[#141a20] ${className}`} ref={containerRef}>
      {viewportError && <p className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-amber-200" role="alert">{viewportError}</p>}
      {!viewportError && <span className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-md bg-black/45 px-2.5 py-1.5 text-[10px] font-semibold text-zinc-300">Drag to orbit · scroll to zoom</span>}
    </div>
  )
}
