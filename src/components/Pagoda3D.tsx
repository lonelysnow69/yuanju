import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
// 云函数单次响应上限 6MB，模型 6.42MB 会被截断（线上表现为塔不显示），因此拆成两段在前端合并。
const PAGODA_PART_FILES = ['pagoda/parts/celestial-pagoda.p0.bin', 'pagoda/parts/celestial-pagoda.p1.bin'];
import { cn } from '@/lib/utils';

type PagodaRotation = { x: number; y: number };
type Pagoda3DProps = {
  levels: number;
  labels?: string[];
  autoRotate?: boolean;
  rotationSpeed?: number;
  compact?: boolean;
  rotation?: PagodaRotation;
  className?: string;
  ariaLabel?: string;
};

type AnimatedPart = { object: THREE.Object3D; level: number; baseRotationY: number };
type ModelState = { pivot: THREE.Group; size: THREE.Vector3; animatedParts: AnimatedPart[]; aura: THREE.Group };
export type PagodaLibraryDetailRole = 'window-glass' | 'book-spines' | 'shelf-interior' | null;

const BLENDER_STOREYS = 7;
const BLENDER_STOREY_SPACING = 1.63;
const LAYER_SPIN_SPEED = .48;
let pagodaTemplatePromise: Promise<THREE.Group> | null = null;

export function auraRadiusEnvelope(progress: number) {
  const clamped = THREE.MathUtils.clamp(progress, 0, 1);
  const tipProgress = THREE.MathUtils.smoothstep(clamped, .8, 1);
  const lowerEnvelope = THREE.MathUtils.lerp(.68, .48, Math.min(1, clamped / .8));
  return lowerEnvelope * (1 - tipProgress);
}

export function pagodaLibraryDetailRole(name: string): PagodaLibraryDetailRole {
  if (/teal panels|turquoise enamel|protective turquoise glass|reading windows/i.test(name)) return 'window-glass';
  if (/book spines/i.test(name)) return 'book-spines';
  if (/recessed interior|deep shelves/i.test(name)) return 'shelf-interior';
  return null;
}

function enhancedLibraryMaterial(material: THREE.Material, role: Exclude<PagodaLibraryDetailRole, null>, compact: boolean) {
  const enhanced = material.clone();
  enhanced.depthTest = true;
  enhanced.side = THREE.DoubleSide;

  if (role === 'window-glass') {
    enhanced.transparent = true;
    enhanced.opacity = compact ? .24 : .14;
    enhanced.depthWrite = false;
    enhanced.blending = THREE.NormalBlending;
    enhanced.alphaTest = 0;
    if (enhanced instanceof THREE.MeshStandardMaterial) {
      enhanced.color.set(0x56cfc1);
      enhanced.metalness = .02;
      enhanced.roughness = .12;
      enhanced.emissive.set(0x063c39);
      enhanced.emissiveIntensity = compact ? .28 : .42;
    }
    if (enhanced instanceof THREE.MeshPhysicalMaterial) {
      enhanced.transmission = .38;
      enhanced.thickness = .08;
      enhanced.ior = 1.12;
    }
  } else if (role === 'book-spines') {
    enhanced.transparent = false;
    enhanced.opacity = 1;
    enhanced.depthWrite = true;
    if (enhanced instanceof THREE.MeshStandardMaterial) {
      enhanced.metalness = .16;
      enhanced.roughness = .42;
      enhanced.emissive.copy(enhanced.color).multiplyScalar(compact ? .18 : .24);
      enhanced.emissiveIntensity = compact ? .42 : .58;
    }
  } else if (enhanced instanceof THREE.MeshStandardMaterial) {
    enhanced.color.multiplyScalar(.74);
    enhanced.metalness = .08;
    enhanced.roughness = .62;
    enhanced.emissive.set(0x052f2d);
    enhanced.emissiveIntensity = compact ? .18 : .26;
  }

  enhanced.userData.generatedLibraryDetail = true;
  enhanced.needsUpdate = true;
  return enhanced;
}

function revealLibraryDetails(model: THREE.Object3D, compact: boolean) {
  model.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const role = pagodaLibraryDetailRole(`${object.name} ${Array.isArray(object.material) ? object.material.map(material => material.name).join(' ') : object.material.name}`);
    if (!role) return;
    object.visible = true;
    object.material = Array.isArray(object.material)
      ? object.material.map(material => enhancedLibraryMaterial(material, role, compact))
      : enhancedLibraryMaterial(object.material, role, compact);
    object.renderOrder = role === 'window-glass' ? 4 : role === 'book-spines' ? 3 : 2;
    object.userData.libraryDetailRole = role;
  });
}

async function fetchPagodaModel() {
  const chunks = await Promise.all(PAGODA_PART_FILES.map(async file => {
    const response = await fetch(new URL(file, document.baseURI).href);
    if (!response.ok) throw new Error(`pagoda part ${response.status}`);
    return response.arrayBuffer();
  }));
  return new Blob(chunks).arrayBuffer();
}

function loadPagodaTemplate() {
  if (pagodaTemplatePromise) return pagodaTemplatePromise;
  pagodaTemplatePromise = new Promise((resolve, reject) => {
    const draco = new DRACOLoader();
    draco.setDecoderPath(new URL('draco/', document.baseURI).href);
    const loader = new GLTFLoader();
    loader.setDRACOLoader(draco);
    const fail = (error: unknown) => { draco.dispose(); pagodaTemplatePromise = null; reject(error); };
    fetchPagodaModel()
      .then(buffer => loader.parse(
        buffer,
        new URL('pagoda/', document.baseURI).href,
        gltf => { draco.dispose(); resolve(gltf.scene); },
        fail
      ))
      .catch(fail);
  });
  return pagodaTemplatePromise;
}

function visibleBounds(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const bounds = new THREE.Box3();
  root.traverse(object => {
    if (!object.visible || !(object instanceof THREE.Mesh)) return;
    if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
    if (object.geometry.boundingBox) bounds.union(object.geometry.boundingBox.clone().applyMatrix4(object.matrixWorld));
  });
  return bounds;
}

function createFittedAura(size: THREE.Vector3, compact: boolean) {
  const aura = new THREE.Group();
  aura.userData.generatedAura = true;
  if (compact) return aura;

  const helixPoints = (phase: number, turns: number, radiusScale = 1) => Array.from({ length: 241 }, (_, index) => {
    const progress = index / 240;
    const angle = phase + progress * Math.PI * 2 * turns;
    const radiusEnvelope = auraRadiusEnvelope(progress) * radiusScale;
    return new THREE.Vector3(
      Math.cos(angle) * size.x * radiusEnvelope,
      THREE.MathUtils.lerp(-size.y * .47, size.y * .515, progress),
      Math.sin(angle) * Math.max(size.z * .7, size.x * .42) * radiusEnvelope
    );
  });
  const primaryCurve = new THREE.CatmullRomCurve3(helixPoints(0, 2.85));
  const secondaryCurve = new THREE.CatmullRomCurve3(helixPoints(Math.PI * .72, 2.3, 1.06));

  const glowGeometry = new THREE.TubeGeometry(primaryCurve, 240, Math.max(.035, size.x * .025), 8, false);
  const glowMaterial = new THREE.MeshBasicMaterial({
    color: 0xff8a24,
    transparent: true,
    opacity: .2,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false
  });
  const glowRibbon = new THREE.Mesh(glowGeometry, glowMaterial);
  glowRibbon.renderOrder = 5;
  glowRibbon.userData.generatedAura = true;

  const coreGeometry = new THREE.TubeGeometry(primaryCurve, 240, Math.max(.012, size.x * .006), 7, false);
  const coreMaterial = new THREE.MeshBasicMaterial({
    color: 0xffc85a,
    transparent: true,
    opacity: .9,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false
  });
  const coreRibbon = new THREE.Mesh(coreGeometry, coreMaterial);
  coreRibbon.renderOrder = 7;
  coreRibbon.userData.generatedAura = true;

  const secondaryGeometry = new THREE.TubeGeometry(secondaryCurve, 190, Math.max(.01, size.x * .0045), 6, false);
  const secondaryMaterial = new THREE.MeshBasicMaterial({
    color: 0xffa733,
    transparent: true,
    opacity: .62,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false
  });
  const secondaryRibbon = new THREE.Mesh(secondaryGeometry, secondaryMaterial);
  secondaryRibbon.renderOrder = 6;
  secondaryRibbon.userData.generatedAura = true;

  const particleCount = 90;
  const particlePositions = new Float32Array(particleCount * 3);
  for (let index = 0; index < particleCount; index += 1) {
    const progress = index / Math.max(1, particleCount - 1);
    const point = primaryCurve.getPoint(progress);
    const noiseA = Math.sin((index + 1) * 12.9898) * .5;
    const noiseB = Math.cos((index + 1) * 7.233) * .5;
    particlePositions[index * 3] = point.x + noiseA * size.x * .09;
    particlePositions[index * 3 + 1] = point.y + noiseB * size.y * .035;
    particlePositions[index * 3 + 2] = point.z + noiseB * size.x * .08;
  }
  const particleGeometry = new THREE.BufferGeometry();
  particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
  const particleMaterial = new THREE.PointsMaterial({
    color: 0xffdd88,
    size: Math.max(.035, size.x * .018),
    transparent: true,
    opacity: .82,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    sizeAttenuation: true
  });
  const particles = new THREE.Points(particleGeometry, particleMaterial);
  particles.renderOrder = 8;
  particles.userData.generatedAura = true;

  const tipGlowGeometry = new THREE.SphereGeometry(Math.max(.028, size.x * .018), 12, 8);
  const tipGlowMaterial = new THREE.MeshBasicMaterial({ color: 0xffe8a3, transparent: true, opacity: .95, depthTest: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const tipGlow = new THREE.Mesh(tipGlowGeometry, tipGlowMaterial);
  tipGlow.position.y = size.y * .515;
  tipGlow.renderOrder = 8;
  tipGlow.userData.generatedAura = true;

  aura.add(glowRibbon, coreRibbon, secondaryRibbon, particles, tipGlow);
  return aura;
}

function prepareModel(template: THREE.Group, levels: number, compact: boolean): ModelState {
  const model = template.clone(true);
  const firstVisibleStorey = BLENDER_STOREYS - levels + 1;
  const baseLift = (firstVisibleStorey - 1) * BLENDER_STOREY_SPACING;
  const animatedParts: AnimatedPart[] = [];
  const compactOmissions = /fine gold engraving|transverse tile joints|Orbiting golden particles|Soft volumetric ribbon/i;

  model.traverse(object => {
    const role = String(object.userData.pagodaRole || '');
    const level = Number(object.userData.pagodaLevel || 0);
    if (role === 'storey') {
      // Keep the crown and upper storeys fixed so a deeper keyword visibly
      // condenses into a new, wider foundation at the bottom of the tower.
      object.visible = level >= firstVisibleStorey;
      if (object.visible) animatedParts.push({ object, level, baseRotationY: object.rotation.y });
    }
    if (role === 'base') object.position.y += baseLift;
    // The Blender aura was authored for the full seven-storey tower. Hiding
    // lower storeys left that fixed ribbon floating below shorter towers, so
    // replace it with an aura fitted to the currently visible model bounds.
    if (role === 'aura') object.visible = false;
    if (compact && compactOmissions.test(object.name)) object.visible = false;
    if (object instanceof THREE.Mesh) {
      object.castShadow = false;
      object.receiveShadow = false;
      object.frustumCulled = true;
    }
  });

  // The GLB already contains physical shelves and hundreds of individual book
  // spines. Blender's custom glass node graph exports as an almost opaque teal
  // panel in WebGL, so explicitly restore transparent glass and lit interiors.
  revealLibraryDetails(model, compact);

  const bounds = visibleBounds(model);
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  model.position.sub(center);
  const pivot = new THREE.Group();
  pivot.add(model);
  const aura = createFittedAura(size, compact);
  pivot.add(aura);
  return { pivot, size, animatedParts, aura };
}

function frameCamera(camera: THREE.PerspectiveCamera, size: THREE.Vector3, aspect: number, compact: boolean) {
  const verticalFov = THREE.MathUtils.degToRad(camera.fov);
  const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * Math.max(.25, aspect));
  const distanceForHeight = size.y / (2 * Math.tan(verticalFov / 2));
  const distanceForWidth = size.x / (2 * Math.tan(horizontalFov / 2));
  const distance = Math.max(distanceForHeight, distanceForWidth) * (compact ? 1.08 : 1.03);
  camera.position.set(compact ? distance * .045 : 0, size.y * .025, distance);
  camera.near = Math.max(.05, distance / 100);
  camera.far = distance * 8;
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
}

export function Pagoda3D({
  levels,
  labels = [],
  autoRotate = false,
  rotationSpeed = 1,
  compact = false,
  rotation = { x: -4, y: -16 },
  className,
  ariaLabel = '三维宝塔模型'
}: Pagoda3DProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const animationRef = useRef({ autoRotate, rotation, rotationSpeed });
  const [status, setStatus] = useState<'loading' | 'ready' | 'fallback'>('loading');
  animationRef.current = { autoRotate, rotation, rotationSpeed };
  const count = Math.max(1, Math.min(BLENDER_STOREYS, Math.round(levels)));

  useEffect(() => {
    const host = hostRef.current;
    if (!host || typeof window.WebGLRenderingContext === 'undefined') {
      setStatus('fallback');
      return;
    }

    let disposed = false;
    let frame = 0;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: !compact, alpha: true, powerPreference: 'high-performance' });
    } catch {
      host.dataset.webgl = 'unavailable';
      setStatus('fallback');
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, compact ? 1 : 1.5));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = compact ? 1.22 : 1.34;
    renderer.domElement.className = 'pagoda-3d-canvas';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(compact ? 29 : 25, 1, .1, 200);
    const hemisphere = new THREE.HemisphereLight(0xfff3d2, 0x04252a, compact ? 2.7 : 3.4);
    const key = new THREE.DirectionalLight(0xffd27b, compact ? 4.1 : 5.6); key.position.set(7, 11, 9);
    const fill = new THREE.DirectionalLight(0x8ff7ec, compact ? 2 : 3.2); fill.position.set(-8, 5, 6);
    const rim = new THREE.DirectionalLight(0xffa73d, compact ? 2.8 : 4.2); rim.position.set(4, 9, -8);
    const lower = new THREE.PointLight(0xffa632, compact ? 2.2 : 4.5, 40); lower.position.set(0, -5, 4);
    scene.add(hemisphere, key, fill, rim, lower);

    let currentModel: ModelState | null = null;
    let previous = performance.now();
    let spinElapsed = 0;
    let auraElapsed = 0;
    const resize = () => {
      const width = Math.max(1, host.clientWidth);
      const height = Math.max(1, host.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      if (currentModel) frameCamera(camera, currentModel.size, camera.aspect, compact);
      else camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    loadPagodaTemplate().then(template => {
      if (disposed) return;
      currentModel = prepareModel(template, count, compact);
      scene.add(currentModel.pivot);
      frameCamera(camera, currentModel.size, camera.aspect, compact);
      setStatus('ready');
    }).catch(() => { if (!disposed) setStatus('fallback'); });

    const render = (time: number) => {
      const delta = Math.min(.05, (time - previous) / 1000);
      previous = time;
      if (currentModel) {
        const state = animationRef.current;
        if (state.autoRotate) spinElapsed += delta * Math.max(.1, state.rotationSpeed);
        auraElapsed += delta;
        currentModel.pivot.rotation.x = THREE.MathUtils.degToRad(state.rotation.x);
        currentModel.pivot.rotation.y = THREE.MathUtils.degToRad(state.rotation.y) + spinElapsed * .22;
        currentModel.aura.rotation.y = auraElapsed * .16;
        const auraPulse = 1 + Math.sin(auraElapsed * 1.8) * .025;
        currentModel.aura.scale.set(auraPulse, 1, auraPulse);
        currentModel.animatedParts.forEach(part => {
          const direction = part.level % 2 ? 1 : -1;
          part.object.rotation.y = part.baseRotationY + spinElapsed * direction * LAYER_SPIN_SPEED;
        });
      }
      renderer.render(scene, camera);
      frame = requestAnimationFrame(render);
    };
    frame = requestAnimationFrame(render);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      if (currentModel) {
        scene.remove(currentModel.pivot);
        currentModel.pivot.traverse(object => {
          if (!(object instanceof THREE.Mesh)) return;
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach(material => {
            if (material.userData.generatedLibraryDetail) material.dispose();
          });
        });
        currentModel.aura.traverse(object => {
          if (!(object instanceof THREE.Mesh) && !(object instanceof THREE.Points)) return;
          object.geometry.dispose();
          if (Array.isArray(object.material)) object.material.forEach(material => material.dispose());
          else object.material.dispose();
        });
      }
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [compact, count]);

  return (
    <div
      ref={hostRef}
      className={cn('pagoda-3d', compact && 'is-compact', className)}
      data-levels={count}
      data-auto-rotate={autoRotate ? 'true' : 'false'}
      data-rotation-speed={rotationSpeed}
      data-floor-growth="bottom"
      data-detail-tier={compact ? 'archive' : 'cinematic'}
      data-model-source="blender"
      data-window-details="physical-bookshelves"
      data-window-glass="transparent-depth-sorted"
      data-book-material="lit-individual-spines"
      data-layer-spin-speed={LAYER_SPIN_SPEED}
      data-layer-spin-parity="equal"
      data-aura-fit="visible-bounds"
      data-aura-style="divine-tapered-spire"
      data-aura-convergence="tower-tip"
      data-aura-occlusion="depth-tested"
      data-model-status={status}
      role="img"
      aria-label={ariaLabel}
    >
      <div className="pagoda-3d-fallback" aria-hidden="true"><i /><i /><i /></div>
      {status === 'loading' && <span className="pagoda-3d-loading" aria-hidden="true">灵塔显形中</span>}
      {labels.length > 0 && <div className="pagoda-3d-labels" aria-hidden="true">{labels.slice(0, count).map((label, index) => <i key={`${label}-${index}`}>{label}</i>)}</div>}
    </div>
  );
}
