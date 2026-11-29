import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { cn } from '@/lib/utils';

type PagodaRotation = { x: number; y: number };

type Pagoda3DProps = {
  levels: number;
  labels?: string[];
  autoRotate?: boolean;
  compact?: boolean;
  rotation?: PagodaRotation;
  className?: string;
  ariaLabel?: string;
};

function labelTexture(label: string, compact: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = compact ? 256 : 512;
  canvas.height = compact ? 96 : 176;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const gradient = context.createLinearGradient(0, 0, canvas.width, canvas.height);
  gradient.addColorStop(0, '#061c25');
  gradient.addColorStop(.46, '#0a6266');
  gradient.addColorStop(1, '#071922');
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = '#e7b654';
  context.lineWidth = compact ? 5 : 8;
  context.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
  context.fillStyle = '#fff1c5';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = `700 ${compact ? 28 : 44}px "Microsoft YaHei", serif`;
  const clean = label.trim() || '问道';
  const shown = clean.length > 8 ? `${clean.slice(0, 8)}…` : clean;
  context.shadowColor = '#000';
  context.shadowBlur = 8;
  context.fillText(shown, canvas.width / 2, canvas.height / 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function addBell(parent: THREE.Group, position: THREE.Vector3, gold: THREE.Material) {
  const bell = new THREE.Group();
  const cap = new THREE.Mesh(new THREE.SphereGeometry(.075, 10, 8, 0, Math.PI * 2, 0, Math.PI * .58), gold);
  const drop = new THREE.Mesh(new THREE.ConeGeometry(.055, .13, 8), gold);
  drop.position.y = -.105;
  bell.add(cap, drop);
  bell.position.copy(position);
  parent.add(bell);
}

function curvedEave(start: THREE.Vector3, end: THREE.Vector3, gold: THREE.Material, thickness = .045) {
  const middle = start.clone().lerp(end, .58);
  middle.y -= .08;
  const tip = end.clone();
  tip.y += .23;
  const curve = new THREE.CatmullRomCurve3([start, middle, tip]);
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 14, thickness, 8, false), gold);
}

type PagodaMaterials = {
  gold: THREE.MeshStandardMaterial;
  brightGold: THREE.MeshStandardMaterial;
  darkGold: THREE.MeshStandardMaterial;
  roof: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  cyan: THREE.MeshStandardMaterial;
  compact: boolean;
  textures: THREE.Texture[];
};

function pagodaFloor(index: number, total: number, label: string, materials: PagodaMaterials) {
  const floor = new THREE.Group();
  floor.name = `pagoda-floor-${index + 1}`;
  const taper = total <= 1 ? 0 : index / (total - 1);
  const width = 4.7 - taper * 1.7;
  const bodyRadius = width * .345;
  const bodyHeight = .64;
  const roofRadius = width * .6;

  const body = new THREE.Mesh(new THREE.CylinderGeometry(bodyRadius * .96, bodyRadius, bodyHeight, 8), materials.stone);
  body.castShadow = true;
  body.receiveShadow = true;
  floor.add(body);

  const columnGeometry = new THREE.CylinderGeometry(.065, .08, bodyHeight + .18, 10);
  for (let side = 0; side < 8; side += 1) {
    const angle = Math.PI * 2 * side / 8 + Math.PI / 8;
    const column = new THREE.Mesh(columnGeometry, materials.brightGold);
    column.position.set(Math.sin(angle) * bodyRadius * .93, 0, Math.cos(angle) * bodyRadius * .93);
    floor.add(column);
  }

  for (let side = 0; side < 8; side += 1) {
    const angle = Math.PI * 2 * side / 8;
    const panelWidth = side % 2 === 0 ? width * .2 : width * .15;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(panelWidth, .27, .055), materials.cyan);
    panel.position.set(Math.sin(angle) * (bodyRadius + .025), .015, Math.cos(angle) * (bodyRadius + .025));
    panel.rotation.y = angle;
    floor.add(panel);
    const topFrame = new THREE.Mesh(new THREE.BoxGeometry(panelWidth + .12, .035, .075), materials.gold);
    topFrame.position.copy(panel.position).setY(.175);
    topFrame.rotation.y = angle;
    const bottomFrame = topFrame.clone();
    bottomFrame.position.y = -.145;
    floor.add(topFrame, bottomFrame);
  }

  if (label.trim()) {
    const texture = labelTexture(label, materials.compact);
    if (texture) {
      materials.textures.push(texture);
      const signMaterial = new THREE.MeshStandardMaterial({ map: texture, metalness: .28, roughness: .42, emissive: 0x063d42, emissiveIntensity: .55 });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(width * .38, .27, .08), signMaterial);
      sign.position.set(0, .02, bodyRadius + .08);
      floor.add(sign);
    }
  }

  const lowerTrim = new THREE.Mesh(new THREE.CylinderGeometry(bodyRadius * 1.14, bodyRadius * 1.18, .12, 8), materials.gold);
  lowerTrim.position.y = -bodyHeight / 2 - .045;
  const balcony = new THREE.Mesh(new THREE.CylinderGeometry(roofRadius * .79, roofRadius * .83, .12, 8), materials.brightGold);
  balcony.position.y = bodyHeight / 2 + .02;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(roofRadius, .38, 8), materials.roof);
  roof.position.y = bodyHeight / 2 + .25;
  roof.castShadow = true;
  const roofEdge = new THREE.Mesh(new THREE.TorusGeometry(roofRadius * .94, .065, 8, 8), materials.brightGold);
  roofEdge.position.y = bodyHeight / 2 + .07;
  roofEdge.rotation.x = Math.PI / 2;
  floor.add(lowerTrim, balcony, roof, roofEdge);

  const railRadius = bodyRadius * 1.16;
  const railY = bodyHeight / 2 + .19;
  for (let side = 0; side < 8; side += 1) {
    const angle = Math.PI * 2 * side / 8 + Math.PI / 8;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.025, .035, .3, 7), materials.gold);
    post.position.set(Math.sin(angle) * railRadius, railY, Math.cos(angle) * railRadius);
    floor.add(post);
  }
  const railRing = new THREE.Mesh(new THREE.TorusGeometry(railRadius, .025, 6, 8), materials.gold);
  railRing.position.y = railY + .13;
  railRing.rotation.x = Math.PI / 2;
  floor.add(railRing);

  const roofY = bodyHeight / 2 + .15;
  for (let corner = 0; corner < 8; corner += 1) {
    const angle = Math.PI * 2 * corner / 8 + Math.PI / 8;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    const start = new THREE.Vector3(sin * roofRadius * .66, roofY, cos * roofRadius * .66);
    const end = new THREE.Vector3(sin * roofRadius * 1.08, roofY + .03, cos * roofRadius * 1.08);
    floor.add(curvedEave(start, end, materials.brightGold, .04));
    if (corner % 2 === 0) addBell(floor, new THREE.Vector3(end.x, roofY - .2, end.z), materials.brightGold);

    const bracket = new THREE.Mesh(new THREE.BoxGeometry(.18, .15, .3), materials.darkGold);
    bracket.position.set(sin * bodyRadius * 1.02, bodyHeight / 2 + .03, cos * bodyRadius * 1.02);
    bracket.rotation.y = angle;
    floor.add(bracket);
  }

  floor.position.y = index * 1.02;
  return floor;
}

function buildPagoda(levels: number, labels: string[], compact: boolean) {
  const root = new THREE.Group();
  const textures: THREE.Texture[] = [];
  const gold = new THREE.MeshStandardMaterial({ color: 0xd99224, metalness: .76, roughness: .26, emissive: 0x5f2603, emissiveIntensity: .18 });
  const brightGold = new THREE.MeshStandardMaterial({ color: 0xffcf59, metalness: .82, roughness: .19, emissive: 0x8f3d05, emissiveIntensity: .24 });
  const darkGold = new THREE.MeshStandardMaterial({ color: 0x6c2c0c, metalness: .62, roughness: .34, emissive: 0x250b01, emissiveIntensity: .14 });
  const roof = new THREE.MeshStandardMaterial({ color: 0xa95213, metalness: .5, roughness: .42, emissive: 0x341003, emissiveIntensity: .12 });
  const stone = new THREE.MeshStandardMaterial({ color: 0xf5dfb5, metalness: .12, roughness: .58 });
  const cyan = new THREE.MeshStandardMaterial({ color: 0x79f7e7, emissive: 0x18bfae, emissiveIntensity: 1.8, metalness: .2, roughness: .22 });
  const storeys: THREE.Group[] = [];
  for (let index = 0; index < levels; index += 1) {
    const floor = pagodaFloor(index, levels, labels[index] || '', { gold, brightGold, darkGold, roof, stone, cyan, compact, textures });
    storeys.push(floor);
    root.add(floor);
  }

  const base = new THREE.Group();
  const baseLower = new THREE.Mesh(new THREE.CylinderGeometry(2.45, 2.68, .3, 8), darkGold);
  const baseUpper = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.48, .28, 8), brightGold);
  baseLower.position.y = -.56;
  baseUpper.position.y = -.25;
  base.add(baseLower, baseUpper);
  const door = new THREE.Mesh(new THREE.BoxGeometry(.82, .72, .08), darkGold);
  door.position.set(0, -.02, 1.72);
  base.add(door);
  root.add(base);

  const finial = new THREE.Group();
  finial.position.y = levels * 1.02 + .12;
  const lotus = new THREE.Mesh(new THREE.CylinderGeometry(.44, .58, .22, 12), gold);
  const pearl = new THREE.Mesh(new THREE.SphereGeometry(.26, 18, 12), stone);
  pearl.position.y = .42;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(.08, .13, 1.2, 10), gold);
  mast.position.y = 1.02;
  const flame = new THREE.Mesh(new THREE.ConeGeometry(.16, .6, 9), gold);
  flame.position.y = 1.82;
  const halo = new THREE.Mesh(new THREE.TorusGeometry(.52, .035, 8, 64), gold);
  halo.position.y = 1.18;
  halo.rotation.x = Math.PI / 2.7;
  const lotusUpper = new THREE.Mesh(new THREE.ConeGeometry(.42, .34, 12), brightGold);
  lotusUpper.position.y = .24;
  lotusUpper.rotation.x = Math.PI;
  finial.add(lotus, lotusUpper, pearl, mast, flame, halo);
  root.add(finial);

  const orbitMaterials: THREE.MeshBasicMaterial[] = [];
  const orbits: THREE.Mesh[] = [];
  [Math.max(1.2, levels * .35), Math.max(2.2, levels * .68)].forEach((height, index) => {
    const material = new THREE.MeshBasicMaterial({ color: index ? 0xffd979 : 0x6ff9e2, transparent: true, opacity: .48, blending: THREE.AdditiveBlending, depthWrite: false });
    orbitMaterials.push(material);
    const orbit = new THREE.Mesh(new THREE.TorusGeometry(2.65 - index * .28, .025, 7, 96), material);
    orbit.position.y = height;
    orbit.rotation.x = Math.PI / 2.25;
    root.add(orbit);
    orbits.push(orbit);
  });

  const totalHeight = levels * 1.02 + 2.25;
  root.position.y = -totalHeight * .43;
  return { root, storeys, orbits, textures, materials: [gold, brightGold, darkGold, roof, stone, cyan, ...orbitMaterials], totalHeight };
}

export function Pagoda3D({ levels, labels = [], autoRotate = false, compact = false, rotation = { x: -5, y: -16 }, className, ariaLabel = '三维宝塔模型' }: Pagoda3DProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const animationRef = useRef({ autoRotate, rotation });
  animationRef.current = { autoRotate, rotation };
  const count = Math.max(1, Math.min(9, Math.round(levels)));

  useEffect(() => {
    const host = hostRef.current;
    if (!host || typeof window.WebGLRenderingContext === 'undefined') return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      host.dataset.webgl = 'unavailable';
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, compact ? 1.25 : 1.8));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !compact;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.className = 'pagoda-3d-canvas';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const fieldOfView = compact ? 34 : 30;
    const camera = new THREE.PerspectiveCamera(fieldOfView, 1, .1, 100);
    const pagoda = buildPagoda(count, labels, compact);
    scene.add(pagoda.root);
    const ambient = new THREE.HemisphereLight(0xffe8b0, 0x04242e, compact ? 2.4 : 2.8);
    const key = new THREE.DirectionalLight(0xffd27a, compact ? 4.2 : 5.2);
    key.position.set(5, 7, 7);
    key.castShadow = !compact;
    const cyanLight = new THREE.PointLight(0x57f4df, compact ? 5 : 8, 16);
    cyanLight.position.set(-2, 1.5, 4);
    const rim = new THREE.DirectionalLight(0x8ccfff, 2.2);
    rim.position.set(-5, 4, -4);
    scene.add(ambient, key, cyanLight, rim);

    const framingDistance = pagoda.totalHeight / (2 * Math.tan(THREE.MathUtils.degToRad(fieldOfView / 2)) * .82);
    const distance = compact ? Math.max(8.8, framingDistance) : Math.max(14.5, framingDistance * 1.06);
    camera.position.set(compact ? distance * .22 : distance * .2, compact ? .45 : .7, distance);
    camera.lookAt(0, 0, 0);
    let frame = 0;
    let previous = performance.now();
    const resize = () => {
      const width = Math.max(1, host.clientWidth);
      const height = Math.max(1, host.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    const render = (time: number) => {
      const delta = Math.min(.05, (time - previous) / 1000);
      previous = time;
      const state = animationRef.current;
      pagoda.root.rotation.x = THREE.MathUtils.degToRad(state.rotation.x);
      pagoda.root.rotation.y = THREE.MathUtils.degToRad(state.rotation.y);
      if (state.autoRotate) {
        pagoda.storeys.forEach((storey, index) => {
          const direction = index % 2 === 0 ? 1 : -1;
          storey.rotation.y += delta * direction * (.42 + index * .035);
        });
      }
      pagoda.orbits.forEach((orbit, index) => { orbit.rotation.z += delta * (index ? -.32 : .42); });
      renderer.render(scene, camera);
      frame = requestAnimationFrame(render);
    };
    frame = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      scene.traverse(object => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
          objectMaterials.forEach(material => material.dispose());
        }
      });
      pagoda.textures.forEach(texture => texture.dispose());
      pagoda.materials.forEach(material => material.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [compact, count, labels.join('\u0001')]);

  return <div ref={hostRef} className={cn('pagoda-3d', compact && 'is-compact', className)} data-levels={count} data-auto-rotate={autoRotate ? 'true' : 'false'} role="img" aria-label={ariaLabel}><div className="pagoda-3d-fallback" aria-hidden="true"><i /><i /><i /></div></div>;
}
