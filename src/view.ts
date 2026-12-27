import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { battleship, aircraft } from './ship'
import { sea } from './sea'
import { clamp, FULL_SPEED, type World, type Boat } from './sim'

export function view(
  canvas: HTMLCanvasElement,
  act: (k: string, v?: unknown) => void,
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(43, 1, 0.06, 1900)
  const orbit = new OrbitControls(camera, canvas)
  orbit.enablePan = false
  orbit.minDistance = 4
  orbit.maxDistance = 800
  orbit.maxPolarAngle = 1.51
  let wide = false,
    initialized = false
  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(1.6, devicePixelRatio))
    renderer.setSize(innerWidth, innerHeight)
    if (initialized) reset(wide)
  }
  window.addEventListener('resize', resize)
  resize()
  function reset(overhead = false) {
    wide = overhead
    const r = Math.max(1, 1.62 / camera.aspect)
    camera.position
      .set(
        ...((wide
          ? [0.01, Math.min(800, 595 * Math.max(1, 1 / camera.aspect)), 1]
          : [-16 * r, 8.85 * r, 29 * r]) as [number, number, number]),
      )
      .add(orbit.target)
    orbit.update()
  }
  reset()
  initialized = true
  const water = sea(scene, renderer)
  const templates = [battleship(), battleship(1)]
  const scout = aircraft()
  const ships = Array.from({ length: 8 }, (_, i) => {
    const source = templates[i ? 1 : 0]
    const root = source.root.clone()
    const turrets = source.turrets.map(
      (t) => root.children[source.root.children.indexOf(t)],
    )
    const plane = scout.clone()
    root.traverse((child) => child.layers.enable(1))
    scene.add(root, plane)
    return { root, turrets, plane }
  })
  const buoys = Array.from({ length: 5 }, () => {
    const o = new T.Group()
    for (const [y, h, r, c] of [
      [0.61, 2.78, 3.3, 0xe34723],
      [2.3, 0.7, 2, 0xffedbe],
      [3.4, 1.6, 1.3, 0xef4126],
      [5.2, 2, 0.21, 0xfff9e9],
      [6.4, 0.48, 0.51, 0xffba29],
    ]) {
      const part = new T.Mesh(
        new T.CylinderGeometry(r * 0.8, r, h, 14),
        new T.MeshStandardMaterial({ color: c }),
      )
      part.position.y = y
      o.add(part)
    }
    scene.add(o)
    return o
  })
  const marker = (c: number) => {
    const o = new T.Mesh(
      new T.RingGeometry(3.5, 3.8, 60),
      new T.MeshBasicMaterial({ color: c, side: T.DoubleSide }),
    )
    o.rotation.x = -Math.PI / 2
    scene.add(o)
    return o
  }
  const goal = marker(0x72ffdc),
    aim = marker(0xffbd5e)
  const shots = ships.map(() => {
    const shell = new T.Mesh(
      new T.SphereGeometry(0.65),
      new T.MeshBasicMaterial({ color: 0xffd06a }),
    )
    const splash = new T.Mesh(
      new T.ConeGeometry(3, 10, 12),
      new T.MeshBasicMaterial({ color: 0xdaffff, transparent: true }),
    )
    const flash = new T.Mesh(
      new T.IcosahedronGeometry(1, 1),
      new T.MeshBasicMaterial({ color: 0xffc13b }),
    )
    scene.add(shell, splash, flash)
    return { shell, splash, flash }
  })
  const ray = new T.Raycaster(),
    mouse = new T.Vector2(),
    plane = new T.Plane(new T.Vector3(0, 1, 0), 0)
  let down = [0, 0],
    drag = false,
    active = 0
  canvas.onpointerdown = (e) => {
    down = [e.clientX, e.clientY]
    drag = !e.isPrimary
  }
  canvas.onpointerup = (e) => {
    if (drag || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return
    mouse.set(
      (e.clientX / innerWidth) * 2 - 1,
      1 - (e.clientY / innerHeight) * 2,
    )
    ray.setFromCamera(mouse, camera)
    for (let i = 0; i < 5; i++)
      if (buoys[i].visible && ray.intersectObject(buoys[i]).length) {
        act('aim', i)
        return
      }
    if (ray.intersectObject(ships[active].root).length) {
      act('book')
      return
    }
    const hit = ray.ray.intersectPlane(plane, new T.Vector3())
    if (hit) act('sail', [clamp(hit.x, 210), clamp(hit.z, 210)])
  }
  function draw(
    w: World,
    b: Boat,
    target: number,
    dusk: boolean,
    focus: number,
  ) {
    active = b.slot
    const t = w.time
    ships.forEach((s) => {
      s.root.visible = s.plane.visible = false
    })
    const mark = w.targets[target]
    for (const p of w.boats) {
      const { root, turrets, plane } = ships[p.slot]
      root.visible = plane.visible = true
      root.position.set(p.x, 0.1 * Math.sin(t * 1.2), p.z)
      const heel = -0.12 * p.yawRate * (p.speed / FULL_SPEED)
      root.rotation.set(
        0.022 * Math.cos(t) + heel,
        -p.yaw,
        0.009 * Math.sin(t),
        'YXZ',
      )
      const firing = w.shots.find((s) => s.from === p.slot)
      const dx = (firing?.tx ?? mark.x) - p.x,
        dz = (firing?.tz ?? mark.z) - p.z
      const a = p.yaw - Math.atan2(dz, dx)
      turrets.forEach((g, i) => {
        const offset = i === 2 ? Math.PI : 0
        g.rotation.y =
          offset +
          clamp(Math.atan2(Math.sin(a - offset), Math.cos(a - offset)), 1.92)
      })
      if (!p.flight) {
        root.updateMatrix()
        plane.position.set(-14, 2.045, 0.59).applyMatrix4(root.matrix)
        plane.quaternion.copy(root.quaternion)
        plane.rotateY(Math.PI)
      } else {
        const u = (16 - p.flight) / 16
        const r = Math.sin(u * Math.PI)
        root.updateMatrix()
        plane.position
          .set(
            -14 - 37 * Math.sin(2 * Math.PI * u),
            2.045 + 11 * r,
            0.59 - 34 * r * r,
          )
          .applyMatrix4(root.matrix)
        plane.rotation.x = 0
        plane.rotation.y =
          -p.yaw +
          Math.atan2(
            34 * Math.sin(2 * Math.PI * u),
            -74 * Math.cos(2 * Math.PI * u),
          )
        plane.rotation.z = 0.12 * Math.cos(Math.PI * u)
      }
    }
    buoys.forEach((o, i) => {
      const v = w.targets[i]
      o.visible = v.hp > 0
      o.position.set(v.x, 0.22 * Math.cos(i + t), v.z)
    })
    shots.forEach(({ shell, splash, flash }, i) => {
      const s = w.shots[i]
      flash.visible = !!s && s.age < 0.36
      shell.visible = !!s && s.age < 1.8
      splash.visible = !!s && s.age >= 1.8
      if (!s) return
      const u = s.age / 1.8
      const firing = ships[s.from].turrets[0]
      firing.localToWorld(flash.position.set(3.76, 0.999, 0))
      flash.scale.setScalar(1.45 * Math.max(0, 1 - s.age / 0.36))
      shell.position.set(
        s.x + (s.tx - s.x) * u,
        3 + 54 * u * (1 - u),
        s.z + (s.tz - s.z) * u,
      )
      const v = (s.age - 1.8) / 1.2
      splash.position.set(s.tx, 2, s.tz)
      splash.scale.set(1 + v, 1.7 * Math.sin(Math.PI * v), 1 + v)
      splash.material.opacity = 1 - v
    })
    goal.visible = !!b.goal
    if (b.goal) goal.position.set(b.goal[0], 0.39, b.goal[1])
    aim.visible = !!mark.hp
    aim.position.set(mark.x, 0.5, mark.z)
    aim.scale.setScalar(1.54 + 0.12 * Math.sin(t * 3))
    const offset = focus === 1 ? 8 : focus === 2 ? 1.8 : focus === 3 ? -14 : 0
    const center =
      wide && !focus
        ? new T.Vector3(0, 0, 0)
        : new T.Vector3(
            b.x + Math.cos(b.yaw) * offset,
            focus === 2 ? 3.3 : 1.65,
            b.z + Math.sin(b.yaw) * offset,
          )
    camera.position.add(center.clone().sub(orbit.target))
    orbit.target.copy(center)
    orbit.update()
    water(t, b, dusk, camera)
    renderer.render(scene, camera)
  }
  return {
    draw,
    reset,
    focus: (id: number) => {
      if (!id) return reset()
      camera.position.copy(orbit.target).add(new T.Vector3(-3, 4, 8))
      orbit.update()
    },
  }
}
