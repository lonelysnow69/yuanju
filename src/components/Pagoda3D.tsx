import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import pagodaModelUrl from '@/assets/models/celestial-pagoda.glb?url';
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

const BLENDER_STOREYS = 7;
const BLENDER_STOREY_SPACING = 1.63;
const LAYER_SPIN_SPEED = .48;
let pagodaTemplatePromise: Promise<THREE.Group> | null = null;

function loadPagodaTemplate() {
  if (pagodaTemplatePromise) return pagodaTemplatePromise;
  pagodaTemplatePromise = new Promise((resolve, reject) => {
    const draco = new DRACOLoader();
    draco.setDecoderPath(new URL('draco/', document.baseURI).href);
    const loader = new GLTFLoader();
    loader.setDRACOLoader(draco);
    loader.load(
      pagodaModelUrl,
      gltf => { draco.dispose(); resolve(gltf.scene); },
      undefined,
      error => { draco.dispose(); pagodaTemplatePromise = null; reject(error); }
    );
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

  const points = Array.from({ length: 181 }, (_, index) => {
    const progress = index / 180;
    const angle = progress * Math.PI * 4.6;
    const breathing = .96 + Math.sin(progress * Math.PI * 5) * .04;
    return new THREE.Vector3(
      Math.cos(angle) * size.x * .56 * breathing,
      (progress - .5) * size.y * .84,
      Math.sin(angle) * size.x * .34
    );
  });
  const curve = new THREE.CatmullRomCurve3(points);
  const geometry = new THREE.TubeGeometry(curve, 220, Math.max(.018, size.x * .008), 7, false);
  const material = new THREE.MeshBasicMaterial({
    color: 0xffe5a1,
    transparent: true,
    opacity: .72,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const ribbon = new THREE.Mesh(geometry, material);
  ribbon.renderOrder = 6;
  ribbon.userData.generatedAura = true;
  aura.add(ribbon);
  return aura;
}

function prepareModel(template: THREE.Group, levels: number, compact: boolean): ModelState {
  const model = template.clone(true);
  const firstVisibleStorey = BLENDER_STOREYS - levels + 1;
  const baseLift = (firstVisibleStorey - 1) * BLENDER_STOREY_SPACING;
  const animatedParts: AnimatedPart[] = [];
  const compactOmissions = /book spines|fine gold engraving|transverse tile joints|Orbiting golden particles|Soft volumetric ribbon/i;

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
        currentModel.pivot.rotation.x = THREE.MathUtils.degToRad(state.rotation.x);
        currentModel.pivot.rotation.y = THREE.MathUtils.degToRad(state.rotation.y) + spinElapsed * .22;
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
        currentModel.aura.traverse(object => {
          if (!(object instanceof THREE.Mesh)) return;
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
      data-layer-spin-speed={LAYER_SPIN_SPEED}
      data-layer-spin-parity="equal"
      data-aura-fit="visible-bounds"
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
