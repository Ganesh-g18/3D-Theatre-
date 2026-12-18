import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import {
  AISLE_GAP,
  BOX_CLUSTERS,
  BOX_ROWS,
  BOX_TABLE_Z_OFFSET,
  FIRST_CLASS_ROWS,
  SEATS,
  getRowLayout,
} from './seating.js'

const FLOOR_Y = 0.02
const VIEW_FOV = 34
const STAGE_TOP = 1.046

const VIEWS = {
  three: {
    target: new THREE.Vector3(0, 1.1, 0.15),
    direction: new THREE.Vector3(0.52, 0.68, -0.95),
    up: new THREE.Vector3(0, 1, 0),
  },
  stage: {
    target: new THREE.Vector3(0, 2.05, 2.0),
    direction: new THREE.Vector3(0, 0.26, -1),
    up: new THREE.Vector3(0, 1, 0),
  },
  top: {
    target: new THREE.Vector3(0, 0, 0.3),
    direction: new THREE.Vector3(0, 1, 0),
    up: new THREE.Vector3(0, 0, -1),
  },
}

function rounded(width, height, depth, radius = 0.05, segments = 2) {
  const safeRadius = Math.min(radius, Math.min(width, height, depth) / 2 - 0.001)
  return new RoundedBoxGeometry(width, height, depth, segments, Math.max(safeRadius, 0.001))
}

function createCurtainGeometry(width, height, pleats) {
  const geometry = new THREE.PlaneGeometry(width, height, 140, 12)
  const position = geometry.attributes.position

  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i)
    const y = position.getY(i)
    const u = x / width + 0.5
    const v = y / height + 0.5
    const primary = Math.sin(u * Math.PI * 2 * pleats)
    const secondary = Math.sin(u * Math.PI * 2 * (pleats / 4) + 0.6)
    position.setZ(i, (primary * 0.095 + secondary * 0.025) * (0.72 + 0.28 * v))
  }

  position.needsUpdate = true
  geometry.computeVertexNormals()
  return geometry
}

function drawSpacedText(ctx, text, centerX, centerY, spacing) {
  if ('letterSpacing' in ctx) {
    ctx.letterSpacing = `${spacing}px`
    ctx.textAlign = 'center'
    ctx.fillText(text, centerX + spacing / 2, centerY)
    return
  }

  ctx.textAlign = 'left'
  const characters = [...text]
  const widths = characters.map((character) => ctx.measureText(character).width + spacing)
  const total = widths.reduce((sum, value) => sum + value, 0) - spacing
  let cursor = centerX - total / 2

  characters.forEach((character, index) => {
    ctx.fillText(character, cursor, centerY)
    cursor += widths[index]
  })
}

export function createTheatre(canvas, callbacks = {}) {
  const parent = canvas.parentElement
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const maxAnisotropy = 8

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  })
  renderer.setClearColor(0x000000, 0)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.06
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(VIEW_FOV, 1, 0.1, 320)

  const controls = new OrbitControls(camera, canvas)
  controls.enableDamping = true
  controls.dampingFactor = 0.075
  controls.rotateSpeed = 0.62
  controls.zoomSpeed = 0.8
  controls.panSpeed = 0.72
  controls.minDistance = 8
  controls.maxDistance = 190
  controls.minPolarAngle = 0
  controls.maxPolarAngle = Math.PI * 0.475
  controls.target.copy(VIEWS.three.target)
  controls.update()

  const anisotropy = Math.min(maxAnisotropy, renderer.capabilities.getMaxAnisotropy())

  // ---------------------------------------------------------------------------
  // Materials
  // ---------------------------------------------------------------------------

  const std = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...options })

  function makeTexture(width, height, draw, repeatX = 1, repeatY = 1) {
    const textureCanvas = document.createElement('canvas')
    textureCanvas.width = width
    textureCanvas.height = height
    const ctx = textureCanvas.getContext('2d')
    draw(ctx, width, height)

    const texture = new THREE.CanvasTexture(textureCanvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = anisotropy
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    texture.repeat.set(repeatX, repeatY)
    return texture
  }

  // Red cinema carpet with round swirls, like the reference photos.
  function drawCarpet(ctx, width, height) {
    ctx.fillStyle = '#7c101c'
    ctx.fillRect(0, 0, width, height)

    const glow = ctx.createRadialGradient(width / 2, height / 2, 8, width / 2, height / 2, width * 0.72)
    glow.addColorStop(0, 'rgba(255, 110, 90, 0.16)')
    glow.addColorStop(1, 'rgba(40, 0, 8, 0.28)')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, width, height)

    ctx.lineWidth = 3
    for (const radius of [26, 50, 74, 98]) {
      ctx.strokeStyle = `rgba(240, 150, 110, ${0.42 - radius * 0.0026})`
      for (const [cx, cy] of [[0, 0], [width, 0], [0, height], [width, height], [width / 2, height / 2]]) {
        ctx.beginPath()
        ctx.arc(cx, cy, radius, 0, Math.PI * 2)
        ctx.stroke()
      }
    }
  }

  // Crimson wall panels with a gold diamond lattice, like the reference cinema.
  function drawWallPanel(ctx, width, height) {
    const gradient = ctx.createLinearGradient(0, 0, 0, height)
    gradient.addColorStop(0, '#95172a')
    gradient.addColorStop(1, '#5f0c17')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, width, height)

    ctx.strokeStyle = 'rgba(233, 176, 96, 0.5)'
    ctx.lineWidth = 2.5
    const step = 64
    for (let start = -height; start < width + height; start += step) {
      ctx.beginPath()
      ctx.moveTo(start, 0)
      ctx.lineTo(start + height, height)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(start, 0)
      ctx.lineTo(start - height, height)
      ctx.stroke()
    }
  }

  const floorCarpet = makeTexture(256, 256, drawCarpet, 6, 6)
  const deckCarpet = makeTexture(256, 256, drawCarpet, 4, 0.5)
  const wallTexture = makeTexture(256, 256, drawWallPanel, 4, 2)

  const pvrTexture = makeTexture(256, 128, (ctx, width, height) => {
    ctx.clearRect(0, 0, width, height)
    ctx.font = 'italic 800 78px "Trebuchet MS", "Segoe UI", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#f6d79a'
    ctx.fillText('PVR', width / 2, height / 2 + 6)
  })

  const vLogoTexture = makeTexture(256, 320, (ctx, width, height) => {
    ctx.clearRect(0, 0, width, height)
    ctx.font = '800 250px "Trebuchet MS", "Segoe UI", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = 'rgba(255, 238, 214, 0.95)'
    ctx.fillText('V', width / 2, height / 2 + 10)
  })

  const screenTexture = makeTexture(512, 256, (ctx, width, height) => {
    const gradient = ctx.createRadialGradient(width * 0.5, height * 0.45, 20, width * 0.5, height * 0.5, width * 0.62)
    gradient.addColorStop(0, '#f7fbfb')
    gradient.addColorStop(0.55, '#dfeaf0')
    gradient.addColorStop(1, '#b3c6d4')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, width, height)
  })

  const M = {
    plinthTop: std(0x2c2227, { roughness: 0.8 }),
    plinthBottom: std(0x8c1524, { roughness: 0.6, emissive: 0x4a0810, emissiveIntensity: 0.6 }),
    floor: std(0xffffff, { map: floorCarpet, roughness: 0.97 }),
    wall: std(0xffffff, { map: wallTexture, roughness: 0.88 }),
    wallShade: std(0xbda6a6, { map: wallTexture, roughness: 0.9 }),
    deck: std(0xcab6b6, { map: deckCarpet, roughness: 0.94 }),
    deckLight: std(0xe4cfcf, { map: deckCarpet, roughness: 0.94 }),
    rug: std(0x4c0b14, { roughness: 0.98 }),
    stage: std(0x221b21, { roughness: 0.7 }),
    stageTop: std(0x5e111c, { roughness: 0.9 }),
    stageDark: std(0x1b161b, { roughness: 0.72 }),
    curtain: std(0x8d1121, { roughness: 0.85, side: THREE.DoubleSide }),
    drape: std(0x6d0c18, { roughness: 0.86, side: THREE.DoubleSide }),
    screen: std(0xffffff, { map: screenTexture, roughness: 0.32, emissive: 0xbcd2df, emissiveIntensity: 0.7 }),
    bezel: std(0x15121a, { roughness: 0.55 }),
    brass: std(0xd0a25c, { roughness: 0.34, metalness: 0.72 }),
    steel: std(0x2d2b33, { roughness: 0.56, metalness: 0.24 }),
    seatDark: std(0x1d1a20, { roughness: 0.62 }),
    boxBase: std(0x2a2228, { roughness: 0.66 }),
    tableTop: std(0x1f1a20, { roughness: 0.45 }),
    bulb: std(0xffdca4, { roughness: 0.35, emissive: 0xffc46a, emissiveIntensity: 3.0 }),
    stepGlow: std(0xff5566, { roughness: 0.4, emissive: 0xff2438, emissiveIntensity: 2.6 }),
    sconce: std(0xffcf8a, { roughness: 0.4, emissive: 0xff9f4a, emissiveIntensity: 1.5 }),
    logo: new THREE.MeshBasicMaterial({
      map: pvrTexture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      opacity: 0.92,
    }),
    vLogo: new THREE.MeshBasicMaterial({
      map: vLogoTexture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      opacity: 0.9,
    }),
    pick: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }),
  }

  // ---------------------------------------------------------------------------
  // Small helpers
  // ---------------------------------------------------------------------------

  const architecture = new THREE.Group()
  architecture.name = 'Architecture'
  scene.add(architecture)

  function addStatic(parent, geometry, material, x, y, z, options = {}) {
    const { cast = true, receive = true, rx = 0, ry = 0, rz = 0 } = options
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    mesh.rotation.set(rx, ry, rz)
    mesh.castShadow = cast
    mesh.receiveShadow = receive
    parent.add(mesh)
    return mesh
  }

  function addFloorLabel(text, { width, height, x, y, z, font, color, spacing, vertical = false }) {
    const textureCanvas = document.createElement('canvas')
    textureCanvas.width = 1024
    textureCanvas.height = 256
    const ctx = textureCanvas.getContext('2d')

    ctx.clearRect(0, 0, textureCanvas.width, textureCanvas.height)
    ctx.font = font
    ctx.fillStyle = color
    ctx.textBaseline = 'middle'
    drawSpacedText(ctx, text, textureCanvas.width / 2, textureCanvas.height / 2 + 8, spacing)

    const texture = new THREE.CanvasTexture(textureCanvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = anisotropy

    const material = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      opacity: 0.86,
    })

    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material)
    mesh.position.set(x, y, z)
    if (vertical) {
      mesh.rotation.y = Math.PI
    } else {
      mesh.rotation.x = -Math.PI / 2
    }
    mesh.renderOrder = 3
    architecture.add(mesh)
    return mesh
  }

  // Own materials for the walls and curtain so they can fade to see-through
  // when the camera moves behind them. The rest of the model keeps M.*.
  const SHELL = {
    stage: {
      wall: M.wall.clone(),
      wallShade: M.wallShade.clone(),
      brass: M.brass.clone(),
      curtain: M.curtain.clone(),
      drape: M.drape.clone(),
      screen: M.screen.clone(),
      bezel: M.bezel.clone(),
      vLogo: M.vLogo.clone(),
    },
    sides: { wallShade: M.wallShade.clone(), wall: M.wall.clone(), deck: M.deck.clone(), vLogo: M.vLogo.clone(), sconce: M.sconce.clone() },
    rear: { wallShade: M.wallShade.clone(), deck: M.deck.clone() },
  }

  // ---------------------------------------------------------------------------
  // Room shell and stage
  // ---------------------------------------------------------------------------

  // Plinth, floor and low cutaway walls.
  addStatic(architecture, rounded(26.2, 0.18, 24.7, 0.09, 4), M.plinthBottom, 0, -0.51, 0.55, {
    cast: false,
  })
  addStatic(architecture, rounded(25.8, 0.36, 24.3, 0.12, 4), M.plinthTop, 0, -0.24, 0.55, {
    cast: false,
  })
  addStatic(architecture, rounded(24.9, 0.1, 23.2, 0.04, 2), M.floor, 0, -0.03, 0.55, {
    cast: false,
  })

  // House walls: low so the seating stays visible from above.
  for (const side of [-1, 1]) {
    addStatic(architecture, rounded(0.3, 0.58, 16.5, 0.055, 2), SHELL.sides.wallShade, side * 11.56, 0.31, -2.75)
    addStatic(architecture, rounded(0.3, 4.43, 6.3, 0.055, 2), SHELL.sides.wall, side * 11.56, 2.235, 8.65)
    addStatic(architecture, rounded(0.36, 0.1, 6.34, 0.035, 2), SHELL.sides.deck, side * 11.56, 4.48, 8.65)
  }

  addStatic(architecture, rounded(23.12, 0.93, 0.3, 0.06, 2), SHELL.rear.wallShade, 0, 0.485, -11.0)
  addStatic(architecture, rounded(23.2, 0.08, 0.4, 0.035, 2), SHELL.rear.deck, 0, 0.97, -11.0)

  // Proscenium wall, pillars and top beam.
  for (const side of [-1, 1]) {
    addStatic(architecture, rounded(4.15, 7.43, 0.5, 0.055, 2), SHELL.stage.wall, side * 9.325, 3.735, 12.05)
  }
  addStatic(architecture, rounded(14.56, 0.93, 0.5, 0.055, 2), SHELL.stage.wall, 0, 6.985, 12.05)
  addStatic(architecture, rounded(23.2, 0.14, 0.66, 0.05, 2), SHELL.stage.wallShade, 0, 7.42, 12.05)

  // Brass inner frame around the stage opening.
  for (const side of [-1, 1]) {
    addStatic(architecture, rounded(0.12, 6.52, 0.16, 0.035, 2), SHELL.stage.brass, side * 7.16, 3.28, 11.55, {
      cast: false,
    })
  }
  addStatic(architecture, rounded(14.44, 0.12, 0.16, 0.035, 2), SHELL.stage.brass, 0, 6.46, 11.55, {
    cast: false,
  })

  // Pleated red curtain, valance and side drapes.
  const curtain = new THREE.Mesh(createCurtainGeometry(14.06, 5.5, 24), SHELL.stage.curtain)
  curtain.position.set(0, 3.77, 11.72)
  curtain.castShadow = false
  curtain.receiveShadow = true
  architecture.add(curtain)

  addStatic(architecture, rounded(14.24, 0.56, 0.3, 0.14, 4), SHELL.stage.curtain, 0, 6.29, 11.43, {
    cast: false,
  })
  addStatic(architecture, rounded(14.0, 0.03, 0.045, 0.014, 2), SHELL.stage.brass, 0, 6.025, 11.27, {
    cast: false,
  })

  for (const side of [-1, 1]) {
    addStatic(architecture, rounded(0.62, 5.38, 0.3, 0.13, 4), SHELL.stage.drape, side * 6.77, 3.75, 11.4, {
      cast: false,
    })
    addStatic(architecture, rounded(0.68, 0.075, 0.34, 0.03, 2), SHELL.stage.brass, side * 6.77, 2.58, 11.39, {
      cast: false,
    })
  }

  // Cinema screen: bright white panel in a dark frame, set in front of the curtain.
  const screenWidth = 11.8
  const screenHeight = 5.0
  const screenY = 3.68
  const screenZ = 11.46
  addStatic(architecture, rounded(screenWidth, screenHeight, 0.12, 0.04, 2), SHELL.stage.screen, 0, screenY, screenZ, {
    cast: false,
  })
  addStatic(architecture, rounded(screenWidth + 0.34, 0.17, 0.2, 0.05, 2), SHELL.stage.bezel, 0, screenY + screenHeight / 2 + 0.085, screenZ + 0.03, {
    cast: false,
  })
  addStatic(architecture, rounded(screenWidth + 0.34, 0.17, 0.2, 0.05, 2), SHELL.stage.bezel, 0, screenY - screenHeight / 2 - 0.085, screenZ + 0.03, {
    cast: false,
  })
  for (const side of [-1, 1]) {
    addStatic(architecture, rounded(0.17, screenHeight + 0.34, 0.2, 0.05, 2), SHELL.stage.bezel, side * (screenWidth / 2 + 0.085), screenY, screenZ + 0.03, {
      cast: false,
    })
  }

  // Stage platform, inset floor, brass lip and steps.
  addStatic(architecture, rounded(14.7, 0.99, 4.9, 0.07, 3), M.stage, 0, 0.525, 9.4)
  addStatic(architecture, rounded(13.9, 0.028, 4.14, 0.014, 2), M.stageTop, 0, 1.034, 9.34, {
    cast: false,
  })
  addStatic(architecture, rounded(14.73, 0.055, 0.08, 0.025, 2), M.brass, 0, 0.985, 6.93, {
    cast: false,
  })

  const stageSteps = [
    { top: 0.28, z: 6.09 },
    { top: 0.535, z: 6.43 },
    { top: 0.79, z: 6.77 },
  ]

  for (const step of stageSteps) {
    const height = step.top - FLOOR_Y
    addStatic(
      architecture,
      rounded(5.9, height, 0.34, 0.035, 2),
      M.stageDark,
      0,
      FLOOR_Y + height / 2,
      step.z,
    )
    addStatic(architecture, rounded(5.9, 0.03, 0.055, 0.013, 2), M.brass, 0, step.top - 0.006, step.z + 0.152, {
      cast: false,
    })
  }

  // Footlights along the stage lip.
  for (const x of [-5.8, -3.867, -1.933, 0, 1.933, 3.867, 5.8]) {
    addStatic(architecture, new THREE.CylinderGeometry(0.07, 0.088, 0.075, 16), M.steel, x, 1.066, 7.08, {
      cast: false,
    })
    addStatic(architecture, new THREE.SphereGeometry(0.044, 16, 10), M.bulb, x, 1.074, 7.002, {
      cast: false,
      receive: false,
    })
  }

  // Overhead lighting bar, cables and fixtures.
  addStatic(architecture, new THREE.CylinderGeometry(0.035, 0.035, 13.8, 12), M.steel, 0, 5.82, 10.5, {
    rz: Math.PI / 2,
  })

  for (const side of [-1, 1]) {
    addStatic(architecture, new THREE.CylinderGeometry(0.012, 0.012, 0.9, 8), M.steel, side * 6.42, 6.29, 10.5, {
      cast: false,
    })
  }

  for (const x of [-4.8, -2.4, 0, 2.4, 4.8]) {
    const fixture = new THREE.Group()
    fixture.position.set(x, 5.69, 10.46)
    fixture.rotation.x = 0.55

    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.19, 0.34, 16), M.steel)
    housing.castShadow = true
    fixture.add(housing)

    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.028, 16), M.bulb)
    lens.position.y = -0.18
    fixture.add(lens)

    architecture.add(fixture)
  }

  // Cinema name on the beam above the screen.
  const stageSign = addFloorLabel('PVR', {
    width: 4.4,
    height: 1.1,
    x: 0,
    y: 6.98,
    z: 11.78,
    font: 'italic 800 150px "Trebuchet MS", "Segoe UI", sans-serif',
    color: '#f3cf8e',
    spacing: 12,
    vertical: true,
  })

  // "V" logo panels and glowing sconces on the walls, as in the references.
  function addWallLogo(material, width, height, x, y, z, ry) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material)
    mesh.position.set(x, y, z)
    mesh.rotation.y = ry
    mesh.renderOrder = 2
    architecture.add(mesh)
    return mesh
  }

  for (const side of [-1, 1]) {
    addWallLogo(SHELL.stage.vLogo, 2.2, 2.75, side * 9.35, 4.25, 11.79, 0)
    addWallLogo(SHELL.sides.vLogo, 2.6, 3.25, side * 11.4, 2.7, 7.3, side * -Math.PI / 2)

    for (const z of [9.7, 10.9]) {
      addStatic(architecture, rounded(0.09, 2.2, 0.32, 0.04, 2), SHELL.sides.sconce, side * 11.36, 2.75, z, {
        cast: false,
        receive: false,
      })
    }
  }

  // ---------------------------------------------------------------------------
  // See-through walls: fade a wall or the curtain when it hides the seats
  // ---------------------------------------------------------------------------

  // Aim the check at the middle of the seating block.
  const seatFocus = new THREE.Vector3()
  for (const seat of SEATS) seatFocus.add(new THREE.Vector3(seat.x, seat.baseY + 0.7, seat.z))
  seatFocus.multiplyScalar(1 / SEATS.length)

  // Returns where the line from the camera to the seats crosses a plane.
  // t is the fraction of the way from the camera (0) to the seat focus (1).
  function crossing(cameraPosition, axis, planePosition) {
    const span = seatFocus[axis] - cameraPosition[axis]
    if (Math.abs(span) < 0.0001) return null
    const t = (planePosition - cameraPosition[axis]) / span
    return t > 0.0001 && t < 0.9999 ? t : null
  }

  function crossingPoint(cameraPosition, axis, t) {
    return cameraPosition[axis] + (seatFocus[axis] - cameraPosition[axis]) * t
  }

  function stageBlocks(cameraPosition) {
    const t = crossing(cameraPosition, 'z', 11.42)
    if (t === null || crossingPoint(cameraPosition, 'y', t) > 7.5) return false
    const x = crossingPoint(cameraPosition, 'x', t)
    return x > -11.8 && x < 11.8
  }

  function rearBlocks(cameraPosition) {
    const t = crossing(cameraPosition, 'z', -10.82)
    if (t === null || crossingPoint(cameraPosition, 'y', t) > 1.0) return false
    const x = crossingPoint(cameraPosition, 'x', t)
    return x > -11.6 && x < 11.6
  }

  function sideBlocks(cameraPosition) {
    for (const side of [-1, 1]) {
      const t = crossing(cameraPosition, 'x', side * 11.4)
      if (t === null) continue
      const z = crossingPoint(cameraPosition, 'z', t)
      if (z < -11.1 || z > 11.8) continue
      const top = z > 5.4 ? 7.5 : 0.65
      if (crossingPoint(cameraPosition, 'y', t) <= top) return true
    }
    return false
  }

  const FADE_OPACITY = 0.12
  const fadeSets = [
    {
      blocks: stageBlocks,
      materials: [
        SHELL.stage.wall,
        SHELL.stage.wallShade,
        SHELL.stage.brass,
        SHELL.stage.curtain,
        SHELL.stage.drape,
        SHELL.stage.screen,
        SHELL.stage.bezel,
        SHELL.stage.vLogo,
        stageSign.material,
      ],
    },
    { blocks: sideBlocks, materials: [SHELL.sides.wallShade, SHELL.sides.wall, SHELL.sides.deck, SHELL.sides.vLogo, SHELL.sides.sconce] },
    { blocks: rearBlocks, materials: [SHELL.rear.wallShade, SHELL.rear.deck] },
  ]
  for (const set of fadeSets) {
    set.value = 1
    set.base = set.materials.map((material) => ({
      opacity: material.opacity,
      transparent: material.transparent,
      depthWrite: material.depthWrite,
    }))
  }

  function applyFade(set) {
    const faded = set.value < 0.999
    set.materials.forEach((material, index) => {
      const base = set.base[index]
      material.opacity = base.opacity * set.value
      if (faded) {
        if (!material.transparent) {
          material.transparent = true
          material.needsUpdate = true
        }
        material.depthWrite = false
      } else if (material.transparent !== base.transparent || material.depthWrite !== base.depthWrite) {
        material.transparent = base.transparent
        material.depthWrite = base.depthWrite
        material.needsUpdate = true
      }
    })
  }

  function updateFades(deltaSeconds) {
    for (const set of fadeSets) {
      const target = set.blocks(camera.position) ? FADE_OPACITY : 1
      if (Math.abs(target - set.value) < 0.0005) continue
      const blend = reduceMotion ? 1 : 1 - Math.exp(-deltaSeconds * 10)
      set.value += (target - set.value) * blend
      if (Math.abs(target - set.value) < 0.002) set.value = target
      applyFade(set)
    }
  }

  // ---------------------------------------------------------------------------
  // Lighting
  // ---------------------------------------------------------------------------

  scene.add(new THREE.HemisphereLight(0xffe8e0, 0x4a2024, 1.28))

  const keyLight = new THREE.DirectionalLight(0xfff0e2, 2.35)
  keyLight.position.set(13, 23, -12)
  keyLight.target.position.set(0, 0, 0.5)
  keyLight.castShadow = true
  keyLight.shadow.mapSize.set(2048, 2048)
  keyLight.shadow.camera.left = -17.5
  keyLight.shadow.camera.right = 17.5
  keyLight.shadow.camera.top = 17.5
  keyLight.shadow.camera.bottom = -17.5
  keyLight.shadow.camera.near = 4
  keyLight.shadow.camera.far = 72
  keyLight.shadow.bias = -0.00035
  keyLight.shadow.normalBias = 0.035
  keyLight.shadow.radius = 3.5
  scene.add(keyLight, keyLight.target)

  const fillLight = new THREE.DirectionalLight(0xff8f96, 0.8)
  fillLight.position.set(-12, 10, 13)
  fillLight.target.position.set(0, 1, 2)
  scene.add(fillLight, fillLight.target)

  const spotTargets = [
    { x: -3.5, targetX: -2.8 },
    { x: 0, targetX: 0 },
    { x: 3.5, targetX: 2.8 },
  ]
  for (const spot of spotTargets) {
    const light = new THREE.SpotLight(0xfff1dc, 46, 16, 0.36, 0.8, 2)
    light.position.set(spot.x, 5.62, 10.25)
    light.target.position.set(spot.targetX, STAGE_TOP, 7.65)
    scene.add(light, light.target)
  }

  // ---------------------------------------------------------------------------
  // Seating decks, landings, aisle runners and step lights
  // ---------------------------------------------------------------------------

  const seatingGroup = new THREE.Group()
  seatingGroup.name = 'Seating'
  scene.add(seatingGroup)

  for (const config of FIRST_CLASS_ROWS) {
    const layout = getRowLayout(config.split)
    const deckHeight = config.baseY - FLOOR_Y
    const deckWidth = layout.total + 0.62

    addStatic(
      seatingGroup,
      rounded(deckWidth, deckHeight, 0.96, 0.06, 2),
      M.deck,
      0,
      FLOOR_Y + deckHeight / 2,
      config.z + 0.02,
      { cast: false },
    )

    for (const aisle of layout.aisles) {
      addStatic(
        seatingGroup,
        rounded(AISLE_GAP - 0.18, 0.024, 0.84, 0.012, 2),
        M.rug,
        aisle.center,
        config.baseY + 0.012,
        config.z + 0.02,
        { cast: false },
      )
    }

    if (deckHeight > 0.16) {
      for (const aisle of layout.aisles) {
        for (const offset of [-0.34, 0.34]) {
          addStatic(
            seatingGroup,
            new THREE.BoxGeometry(0.16, 0.035, 0.025),
            M.stepGlow,
            aisle.center + offset,
            config.baseY - 0.095,
            config.z + 0.512,
            { cast: false, receive: false },
          )
        }
      }
    }
  }

  function addLanding(z, width, depth, top) {
    const height = top - FLOOR_Y
    addStatic(seatingGroup, rounded(width, height, depth, 0.05, 2), M.deck, 0, FLOOR_Y + height / 2, z, {
      cast: false,
    })
    addStatic(
      seatingGroup,
      rounded(width - 1.1, 0.022, depth * 0.46, 0.011, 2),
      M.rug,
      0,
      top + 0.011,
      z,
      { cast: false },
    )

    for (let x = -width / 2 + 1.1; x < width / 2 - 0.7; x += 1.6) {
      addStatic(
        seatingGroup,
        new THREE.BoxGeometry(0.2, 0.035, 0.025),
        M.stepGlow,
        x,
        top - 0.075,
        z + depth / 2 + 0.012,
        { cast: false, receive: false },
      )
    }
  }

  // Cross aisles between the three banks. Each landing is an intermediate step.
  addLanding(2.9, 18.1, 0.48, 0.3)
  addLanding(1.12, 18.25, 0.56, 0.46)

  // Floor label behind the First Class rows.
  addFloorLabel('FIRST CLASS', {
    width: 5.0,
    height: 1.25,
    x: 0,
    y: FLOOR_Y + 0.016,
    z: -2.56,
    font: '700 86px "Trebuchet MS", "Segoe UI", sans-serif',
    color: '#f1d3a0',
    spacing: 13,
  })

  // ---------------------------------------------------------------------------
  // Box platforms, railings, stairs and tables
  // ---------------------------------------------------------------------------

  const furnitureGroup = new THREE.Group()
  furnitureGroup.name = 'Box furniture'
  seatingGroup.add(furnitureGroup)

  const PLATFORM_TOP = BOX_ROWS[0].baseY
  const BOX_PLATFORM_Z = -6.05
  const BOX_PLATFORM_DEPTH = 4.6
  const BOX_PLATFORM_WIDTH = 5.3

  const tableTopGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.045, 24)
  const tableStemGeo = new THREE.CylinderGeometry(0.03, 0.034, 0.54, 14)
  const tableFootGeo = new THREE.CylinderGeometry(0.12, 0.14, 0.025, 20)
  const candleGeo = new THREE.CylinderGeometry(0.03, 0.034, 0.07, 14)
  const flameGeo = new THREE.SphereGeometry(0.02, 12, 8)
  const postGeo = new THREE.CylinderGeometry(0.026, 0.03, 0.55, 12)

  for (const cluster of BOX_CLUSTERS) {
    const cx = cluster.centerX
    const platformHeight = PLATFORM_TOP - FLOOR_Y

    addStatic(
      furnitureGroup,
      rounded(BOX_PLATFORM_WIDTH, platformHeight, BOX_PLATFORM_DEPTH, 0.08, 3),
      M.deck,
      cx,
      FLOOR_Y + platformHeight / 2,
      BOX_PLATFORM_Z,
    )

    // A fine brass line marks the platform front.
    addStatic(
      furnitureGroup,
      rounded(5.22, 0.065, 0.04, 0.018, 2),
      M.brass,
      cx,
      0.79,
      BOX_PLATFORM_Z + BOX_PLATFORM_DEPTH / 2 + 0.012,
      { cast: false },
    )

    // Rear riser for the second Box row.
    addStatic(
      furnitureGroup,
      rounded(4.72, 0.14, 1.0, 0.04, 2),
      M.deck,
      cx,
      PLATFORM_TOP + 0.07,
      BOX_ROWS[1].z,
      { cast: false },
    )

    const rearZ = BOX_PLATFORM_Z - BOX_PLATFORM_DEPTH / 2 + 0.04
    const frontZ = BOX_PLATFORM_Z + BOX_PLATFORM_DEPTH / 2 - 0.04
    const outerX = cx + cluster.outer * (BOX_PLATFORM_WIDTH / 2 - 0.07)
    const railY = PLATFORM_TOP + 0.55

    // Rear rail.
    for (const x of [cx - 2.56, cx, cx + 2.56]) {
      addStatic(furnitureGroup, postGeo, M.brass, x, PLATFORM_TOP + 0.275, rearZ)
    }
    addStatic(furnitureGroup, rounded(5.22, 0.055, 0.075, 0.024, 2), M.brass, cx, railY, rearZ)
    addStatic(furnitureGroup, rounded(5.22, 0.025, 0.035, 0.012, 2), M.brass, cx, PLATFORM_TOP + 0.3, rearZ, {
      cast: false,
    })

    // Outer side rail.
    for (const z of [rearZ, BOX_PLATFORM_Z, frontZ]) {
      addStatic(furnitureGroup, postGeo, M.brass, outerX, PLATFORM_TOP + 0.275, z)
    }
    addStatic(furnitureGroup, rounded(0.075, 0.055, 4.58, 0.024, 2), M.brass, outerX, railY, BOX_PLATFORM_Z)
    addStatic(furnitureGroup, rounded(0.035, 0.025, 4.58, 0.012, 2), M.brass, outerX, PLATFORM_TOP + 0.3, BOX_PLATFORM_Z, {
      cast: false,
    })

    // Small central stairs on the inner front corner.
    const stairX = cx + cluster.outer * -1.8
    const stairSteps = [
      { top: 0.19, z: -2.91 },
      { top: 0.36, z: -3.15 },
      { top: 0.53, z: -3.39 },
      { top: 0.7, z: -3.63 },
    ]

    for (const step of stairSteps) {
      const height = step.top - FLOOR_Y
      addStatic(
        furnitureGroup,
        rounded(1.24, height, 0.25, 0.035, 2),
        M.deckLight,
        stairX,
        FLOOR_Y + height / 2,
        step.z,
      )
      addStatic(
        furnitureGroup,
        rounded(0.68, 0.022, 0.17, 0.011, 2),
        M.rug,
        stairX,
        step.top + 0.011,
        step.z,
        { cast: false },
      )
      addStatic(
        furnitureGroup,
        new THREE.BoxGeometry(0.18, 0.035, 0.025),
        M.stepGlow,
        stairX,
        step.top - 0.075,
        step.z + 0.137,
        { cast: false, receive: false },
      )
    }

    // Tables sit between the two seat pairs in each Box row.
    for (const row of BOX_ROWS) {
      const table = new THREE.Group()
      table.position.set(cx, row.baseY, row.z + BOX_TABLE_Z_OFFSET)

      addStatic(table, tableTopGeo, M.tableTop, 0, 0.58, 0)
      addStatic(table, tableStemGeo, M.brass, 0, 0.305, 0)
      addStatic(table, tableFootGeo, M.brass, 0, 0.0325, 0, { cast: false })
      addStatic(table, candleGeo, M.boxBase, 0, 0.6375, 0, { cast: false })
      addStatic(table, flameGeo, M.bulb, 0, 0.687, 0, { cast: false, receive: false })

      furnitureGroup.add(table)
    }

    addFloorLabel('BOX', {
      width: 1.8,
      height: 0.45,
      x: cx,
      y: PLATFORM_TOP + 0.015,
      z: -8.0,
      font: '700 96px "Trebuchet MS", "Segoe UI", sans-serif',
      color: '#f1d3a0',
      spacing: 13,
    })
  }

  // ---------------------------------------------------------------------------
  // Seats: geometry, unique highlight materials and pick targets
  // ---------------------------------------------------------------------------

  const FC_GEOM = {
    pan: rounded(0.62, 0.11, 0.5, 0.055, 3),
    back: rounded(0.62, 0.66, 0.11, 0.055, 3),
    arm: rounded(0.065, 0.1, 0.5, 0.03, 2),
    armPost: rounded(0.055, 0.26, 0.075, 0.02, 2),
    pedestal: new THREE.CylinderGeometry(0.055, 0.072, 0.38, 14),
    foot: rounded(0.4, 0.045, 0.38, 0.02, 2),
    pick: new THREE.BoxGeometry(0.74, 1.05, 0.62),
  }

  const BOX_GEOM = {
    pan: rounded(0.74, 0.14, 0.6, 0.07, 4),
    back: rounded(0.74, 0.8, 0.16, 0.075, 4),
    arm: rounded(0.075, 0.125, 0.58, 0.038, 3),
    armPost: rounded(0.065, 0.3, 0.085, 0.025, 2),
    pedestal: new THREE.CylinderGeometry(0.075, 0.095, 0.38, 16),
    foot: rounded(0.46, 0.05, 0.44, 0.024, 2),
    pillow: rounded(0.38, 0.26, 0.09, 0.045, 3),
    pick: new THREE.BoxGeometry(0.88, 1.26, 0.72),
  }

  const FC_COLORS = { cushion: 0x9e1626, back: 0x911221, arm: 0x2c1c21 }
  const BOX_COLORS = { cushion: 0xb0192b, back: 0xa21426, arm: 0x2c1c21, pillow: 0xd8a95c }

  const seatRuntimes = new Map()
  const pickTargets = []
  const raycaster = new THREE.Raycaster()
  const pointer = new THREE.Vector2()

  const selectedIds = new Set()
  let hoveredId = null
  let multiSelect = false

  // A pool of selection rings: one ring under each selected seat.
  const ringGeometryInner = new THREE.RingGeometry(0.4, 0.455, 40)
  const ringGeometryOuter = new THREE.RingGeometry(0.52, 0.57, 40)
  const ringMaterialInner = new THREE.MeshBasicMaterial({
    color: 0xffd27a,
    transparent: true,
    opacity: 0.96,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  })
  const ringMaterialOuter = new THREE.MeshBasicMaterial({
    color: 0xffe6b0,
    transparent: true,
    opacity: 0.32,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  })
  const ringPool = []

  function getRing(index) {
    if (!ringPool[index]) {
      const ring = new THREE.Group()
      const innerRing = new THREE.Mesh(ringGeometryInner, ringMaterialInner)
      const outerRing = new THREE.Mesh(ringGeometryOuter, ringMaterialOuter)
      innerRing.renderOrder = 4
      outerRing.renderOrder = 4
      ring.add(innerRing, outerRing)
      ring.rotation.x = -Math.PI / 2
      ring.visible = false
      scene.add(ring)
      ringPool[index] = ring
    }
    return ringPool[index]
  }

  function createSeat(seat) {
    const isBox = seat.section === 'box'
    const colors = isBox ? BOX_COLORS : FC_COLORS
    const geometry = isBox ? BOX_GEOM : FC_GEOM
    const baseMaterial = isBox ? M.boxBase : M.seatDark

    const own = {
      cushion: std(colors.cushion, { roughness: 0.82 }),
      back: std(colors.back, { roughness: 0.86 }),
      arm: std(colors.arm, { roughness: 0.72 }),
    }
    if (isBox) own.pillow = std(colors.pillow, { roughness: 0.94 })

    const group = new THREE.Group()
    group.position.set(seat.x, seat.baseY, seat.z)

    const part = (meshGeometry, material, x, y, z, rx = 0) => {
      const mesh = new THREE.Mesh(meshGeometry, material)
      mesh.position.set(x, y, z)
      mesh.rotation.x = rx
      mesh.castShadow = true
      mesh.receiveShadow = true
      group.add(mesh)
      return mesh
    }

    if (isBox) {
      part(geometry.pan, own.cushion, 0, 0.52, 0)
      part(geometry.back, own.back, 0, 0.94, -0.31, -0.14)
      part(geometry.pillow, own.pillow, 0, 0.83, -0.185, -0.14)

      for (const side of [-1, 1]) {
        part(geometry.arm, own.arm, side * 0.39, 0.74, -0.005)
        part(geometry.armPost, own.arm, side * 0.39, 0.63, -0.23)
      }

      part(geometry.pedestal, baseMaterial, 0, 0.25, 0)
      part(geometry.foot, baseMaterial, 0, 0.035, 0)
    } else {
      part(geometry.pan, own.cushion, 0, 0.475, 0)
      part(geometry.back, own.back, 0, 0.84, -0.255, -0.11)

      for (const side of [-1, 1]) {
        part(geometry.arm, own.arm, side * 0.345, 0.655, -0.005)
        part(geometry.armPost, own.arm, side * 0.345, 0.53, -0.19)
      }

      part(geometry.pedestal, baseMaterial, 0, 0.24, 0)
      part(geometry.foot, baseMaterial, 0, 0.03, 0)
    }

    // Gold "PVR" mark on the backrest, as on the reference seats.
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(isBox ? 0.4 : 0.32, isBox ? 0.15 : 0.12), M.logo)
    if (isBox) {
      logo.position.set(0, 1.07, -0.242)
      logo.rotation.x = -0.14
    } else {
      logo.position.set(0, 0.945, -0.203)
      logo.rotation.x = -0.11
    }
    logo.renderOrder = 2
    group.add(logo)

    // Clear, generous hit area for touch and mouse input.
    const pick = new THREE.Mesh(geometry.pick, M.pick)
    pick.position.set(0, isBox ? 0.72 : 0.64, -0.04)
    pick.userData.seat = seat
    group.add(pick)
    pickTargets.push(pick)

    const runtime = {
      seat,
      group,
      pick,
      materials: Object.values(own),
    }
    seatRuntimes.set(seat.id, runtime)
    seatingGroup.add(group)
  }

  for (const seat of SEATS) createSeat(seat)

  // ---------------------------------------------------------------------------
  // Selection and hover state
  // ---------------------------------------------------------------------------

  function refreshVisual(runtime) {
    if (!runtime) return
    const isSelected = selectedIds.has(runtime.seat.id)
    const isHovered = runtime.seat.id === hoveredId && !isSelected

    for (const material of runtime.materials) {
      if (isSelected) {
        material.emissive.setHex(0xffd9a0)
        material.emissiveIntensity = 0.62
      } else if (isHovered) {
        material.emissive.setHex(0xfff0dd)
        material.emissiveIntensity = 0.22
      } else {
        material.emissive.setHex(0x000000)
        material.emissiveIntensity = 0
      }
    }
  }

  function updateRings() {
    let shown = 0
    for (const seat of SEATS) {
      if (!selectedIds.has(seat.id)) continue
      const ring = getRing(shown)
      ring.position.set(seat.x, seat.baseY + 0.036, seat.z - 0.02)
      ring.visible = true
      shown += 1
    }
    for (let index = shown; index < ringPool.length; index += 1) {
      ringPool[index].visible = false
    }
  }

  function setSelection(ids) {
    const next = new Set()
    for (const id of ids) {
      if (seatRuntimes.has(id)) next.add(id)
    }

    const touched = new Set([...selectedIds, ...next, hoveredId])
    selectedIds.clear()
    for (const id of next) selectedIds.add(id)

    for (const id of touched) refreshVisual(seatRuntimes.get(id))
    updateRings()

    callbacks.onSelect?.(SEATS.filter((seat) => selectedIds.has(seat.id)))
  }

  function toggleSeat(id) {
    const next = new Set(selectedIds)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelection([...next])
  }

  function setHovered(id) {
    if (id === hoveredId) return
    const previous = seatRuntimes.get(hoveredId)
    hoveredId = id
    const current = seatRuntimes.get(hoveredId)

    refreshVisual(previous)
    refreshVisual(current)

    if (!pointerState.down) {
      canvas.style.cursor = current ? 'pointer' : 'grab'
    }
  }

  function pickSeat(clientX, clientY) {
    const rect = canvas.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return null

    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1
    raycaster.setFromCamera(pointer, camera)

    const hits = raycaster.intersectObjects(pickTargets, false)
    return hits.length > 0 ? hits[0].object.userData.seat : null
  }

  // ---------------------------------------------------------------------------
  // Camera views and smooth changes
  // ---------------------------------------------------------------------------

  const fitCamera = new THREE.PerspectiveCamera(VIEW_FOV, 1, 0.1, 320)
  const fitPoints = []
  const projected = new THREE.Vector3()

  // Collect corners of the real model pieces, not an oversized bounding box.
  // This keeps the framing tight in every view and at every screen shape.
  function collectFitPoints() {
    scene.updateMatrixWorld(true)
    const corner = new THREE.Vector3()

    for (const root of [architecture, seatingGroup]) {
      root.traverse((object) => {
        if (!object.isMesh) return
        if (!object.material || object.material.transparent || object.material.colorWrite === false) return
        if (!object.geometry.boundingBox) object.geometry.computeBoundingBox()

        const box = object.geometry.boundingBox
        for (const x of [box.min.x, box.max.x]) {
          for (const y of [box.min.y, box.max.y]) {
            for (const z of [box.min.z, box.max.z]) {
              fitPoints.push(corner.set(x, y, z).applyMatrix4(object.matrixWorld).clone())
            }
          }
        }
      })
    }
  }

  const size = { width: 0, height: 0 }
  let activeView = null
  let transition = null

  // The wall sign sits edge-on to the Top camera and clips at the frame edge,
  // so show it only in the angled views and while the user orbits freely.
  function updateStageSign() {
    stageSign.visible = activeView !== 'top'
  }

  function fitMargins() {
    if (size.width < 720) return { x: 0.93, y: 0.68 }
    return { x: 0.92, y: 0.89 }
  }

  function fitDistance(direction, target, up, aspect) {
    const margins = fitMargins()
    const dir = direction.clone().normalize()
    fitCamera.aspect = aspect
    fitCamera.updateProjectionMatrix()

    let distance = 10
    for (let attempt = 0; attempt < 90; attempt += 1) {
      fitCamera.position.copy(target).addScaledVector(dir, distance)
      fitCamera.up.copy(up)
      fitCamera.lookAt(target)
      fitCamera.updateMatrixWorld(true)

      let fits = true
      for (const corner of fitPoints) {
        projected.copy(corner).project(fitCamera)
        if (Math.abs(projected.x) > margins.x || Math.abs(projected.y) > margins.y) {
          fits = false
          break
        }
      }

      if (fits) return distance
      distance *= 1.045
    }

    return distance
  }

  function snapTo(position, target, up) {
    const damping = controls.enableDamping
    controls.enableDamping = false
    controls.enabled = true
    controls.update()
    camera.up.copy(up)
    camera.position.copy(position)
    controls.target.copy(target)
    camera.lookAt(target)
    controls.update()
    controls.enableDamping = damping
  }

  function startView(name, { instant = false } = {}) {
    const definition = VIEWS[name]
    if (!definition) return

    activeView = name
    updateStageSign()
    const target = definition.target.clone()
    const up = definition.up.clone()
    const direction = definition.direction.clone().normalize()
    const distance = fitDistance(direction, target, up, camera.aspect)
    const endPosition = target.clone().addScaledVector(direction, distance)

    const duration = instant || reduceMotion ? 0 : 760
    if (duration === 0) {
      transition = null
      snapTo(endPosition, target, up)
      return
    }

    controls.enabled = false
    transition = {
      startPosition: camera.position.clone(),
      startTarget: controls.target.clone(),
      startUp: camera.up.clone(),
      endPosition,
      endTarget: target,
      endUp: up,
      startedAt: performance.now(),
      duration,
    }
  }

  function clearActiveView() {
    if (activeView && !transition) {
      activeView = null
      updateStageSign()
      callbacks.onViewOrbit?.()
    }
  }

  // ---------------------------------------------------------------------------
  // Pointer input
  // ---------------------------------------------------------------------------

  const pointerState = { down: null }
  const activePointers = new Set()
  let multiTouch = false

  canvas.style.cursor = 'grab'
  canvas.style.touchAction = 'none'

  canvas.addEventListener('pointerdown', (event) => {
    activePointers.add(event.pointerId)
    if (activePointers.size > 1) {
      multiTouch = true
      if (pointerState.down) pointerState.down.moved = true
    }

    if (!pointerState.down && event.button === 0) {
      pointerState.down = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        moved: false,
      }
    }

    if (!multiTouch) {
      setHovered(null)
      canvas.style.cursor = 'grabbing'
    }
  })

  canvas.addEventListener('pointermove', (event) => {
    const down = pointerState.down
    if (down && event.pointerId === down.id) {
      const dx = event.clientX - down.x
      const dy = event.clientY - down.y
      if (!down.moved && Math.hypot(dx, dy) > 5) {
        down.moved = true
        setHovered(null)
        canvas.style.cursor = 'grabbing'
        clearActiveView()
      }
    }

    if (event.pointerType === 'mouse' && !down) {
      const seat = pickSeat(event.clientX, event.clientY)
      setHovered(seat ? seat.id : null)
    }
  })

  function finishPointer(event, cancelled = false) {
    activePointers.delete(event.pointerId)
    const down = pointerState.down

    if (down && event.pointerId === down.id) {
      pointerState.down = null

      if (!cancelled && !down.moved && !multiTouch) {
        const seat = pickSeat(event.clientX, event.clientY)
        const addMode = multiSelect || event.shiftKey

        if (!seat) {
          // In multi-select mode a click on empty space keeps the chosen seats.
          if (!multiSelect) setSelection([])
          setHovered(null)
        } else if (addMode) {
          toggleSeat(seat.id)
          setHovered(event.pointerType === 'mouse' ? seat.id : null)
        } else if (selectedIds.size === 1 && selectedIds.has(seat.id)) {
          setSelection([])
          setHovered(event.pointerType === 'mouse' ? seat.id : null)
        } else {
          setSelection([seat.id])
          setHovered(event.pointerType === 'mouse' ? seat.id : null)
        }
      }
    }

    if (activePointers.size === 0) {
      multiTouch = false
      const seat = event.pointerType === 'mouse' && !cancelled ? pickSeat(event.clientX, event.clientY) : null
      setHovered(seat ? seat.id : null)
      canvas.style.cursor = seat ? 'pointer' : 'grab'
    }
  }

  canvas.addEventListener('pointerup', (event) => finishPointer(event))
  canvas.addEventListener('pointercancel', (event) => finishPointer(event, true))
  canvas.addEventListener('pointerleave', () => {
    if (!pointerState.down) setHovered(null)
  })
  canvas.addEventListener('wheel', clearActiveView, { passive: true })

  // ---------------------------------------------------------------------------
  // Resize, camera loop and public methods
  // ---------------------------------------------------------------------------

  function resize() {
    const rect = parent.getBoundingClientRect()
    const width = Math.max(1, Math.round(rect.width))
    const height = Math.max(1, Math.round(rect.height))
    if (width === size.width && height === size.height) return

    size.width = width
    size.height = height
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()

    if (activeView) startView(activeView, { instant: true })
  }

  function easeInOutCubic(value) {
    return value < 0.5 ? 4 * value * value * value : 1 - Math.pow(-2 * value + 2, 3) / 2
  }

  let lastFrameTime = performance.now()

  function tick() {
    const now = performance.now()
    const deltaSeconds = Math.min(0.05, (now - lastFrameTime) / 1000)
    lastFrameTime = now

    if (transition) {
      const elapsed = performance.now() - transition.startedAt
      const linear = Math.min(1, elapsed / transition.duration)
      const eased = easeInOutCubic(linear)

      camera.position.lerpVectors(transition.startPosition, transition.endPosition, eased)
      camera.up.copy(transition.startUp).lerp(transition.endUp, eased).normalize()
      controls.target.lerpVectors(transition.startTarget, transition.endTarget, eased)
      camera.lookAt(controls.target)

      if (linear >= 1) {
        const finished = transition
        transition = null
        snapTo(finished.endPosition, finished.endTarget, finished.endUp)
      }
    } else {
      controls.update()
    }

    updateFades(deltaSeconds)
    renderer.render(scene, camera)
  }

  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
  renderer.setPixelRatio(pixelRatio)
  collectFitPoints()
  resize()
  startView('three', { instant: true })

  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(parent)

  renderer.setAnimationLoop(tick)
  renderer.render(scene, camera)
  callbacks.onReady?.()

  return {
    setView(name) {
      startView(name)
    },
    clearSelection() {
      setSelection([])
    },
    setMultiSelect(enabled) {
      multiSelect = Boolean(enabled)
    },
    get seatCount() {
      return SEATS.length
    },
  }
}
