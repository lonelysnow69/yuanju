import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { cn } from '@/lib/utils';

type PagodaRotation = { x: number; y: number };
type Pagoda3DProps = { levels: number; labels?: string[]; autoRotate?: boolean; compact?: boolean; rotation?: PagodaRotation; className?: string; ariaLabel?: string };
type PagodaMaterials = {
  gold: THREE.MeshPhysicalMaterial; brightGold: THREE.MeshPhysicalMaterial; antiqueGold: THREE.MeshStandardMaterial;
  roof: THREE.MeshPhysicalMaterial; stone: THREE.MeshPhysicalMaterial; window: THREE.MeshStandardMaterial;
  carving: THREE.MeshStandardMaterial; door: THREE.MeshStandardMaterial; glow: THREE.MeshBasicMaterial;
  compact: boolean; textures: THREE.Texture[]; disposableMaterials: THREE.Material[];
};

function canvasTexture(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return null;
  draw(context);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function labelTexture(label: string, compact: boolean) {
  return canvasTexture(compact ? 256 : 512, compact ? 96 : 176, context => {
    const { width, height } = context.canvas;
    const gradient = context.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, '#061a22'); gradient.addColorStop(.48, '#0a5b61'); gradient.addColorStop(1, '#061720');
    context.fillStyle = gradient; context.fillRect(0, 0, width, height);
    context.strokeStyle = '#f3c764'; context.lineWidth = compact ? 5 : 9; context.strokeRect(9, 9, width - 18, height - 18);
    context.strokeStyle = 'rgba(255,240,177,.55)'; context.lineWidth = compact ? 2 : 4; context.strokeRect(18, 18, width - 36, height - 36);
    context.fillStyle = '#fff0bd'; context.textAlign = 'center'; context.textBaseline = 'middle';
    context.font = `700 ${compact ? 28 : 44}px "Microsoft YaHei", serif`; context.shadowColor = '#000'; context.shadowBlur = 8;
    const clean = label.trim(); context.fillText(clean.length > 8 ? `${clean.slice(0, 8)}…` : clean, width / 2, height / 2);
  });
}

function windowTexture(compact: boolean) {
  return canvasTexture(compact ? 256 : 512, compact ? 128 : 256, context => {
    const { width, height } = context.canvas;
    const gradient = context.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, '#071c25'); gradient.addColorStop(.5, '#07515a'); gradient.addColorStop(1, '#03151d');
    context.fillStyle = gradient; context.fillRect(0, 0, width, height);
    context.strokeStyle = '#c99136'; context.lineWidth = compact ? 5 : 8; context.strokeRect(10, 10, width - 20, height - 20);
    context.strokeStyle = 'rgba(255,216,111,.72)'; context.lineWidth = compact ? 2 : 4; context.strokeRect(22, 22, width - 44, height - 44);
    context.strokeStyle = 'rgba(215,158,61,.65)'; context.lineWidth = compact ? 2 : 3;
    for (let x = width * .19; x < width * .86; x += width * .17) { context.beginPath(); context.moveTo(x, height * .2); context.lineTo(x, height * .8); context.stroke(); }
    for (let y = height * .32; y < height * .78; y += height * .22) { context.beginPath(); context.moveTo(width * .08, y); context.lineTo(width * .92, y); context.stroke(); }
    const lantern = context.createRadialGradient(width * .72, height * .34, 0, width * .72, height * .34, height * .18);
    lantern.addColorStop(0, 'rgba(255,242,159,.98)'); lantern.addColorStop(.25, 'rgba(255,161,45,.7)'); lantern.addColorStop(1, 'rgba(255,120,22,0)');
    context.fillStyle = lantern; context.fillRect(0, 0, width, height);
    context.lineCap = 'round'; context.lineWidth = compact ? 5 : 9; context.shadowColor = '#74f9e8'; context.shadowBlur = compact ? 8 : 18;
    const light = context.createLinearGradient(width * .15, 0, width * .88, 0);
    light.addColorStop(0, 'rgba(83,225,216,0)'); light.addColorStop(.35, '#8bfff2'); light.addColorStop(.65, '#d4fff7'); light.addColorStop(1, 'rgba(92,230,221,0)');
    context.strokeStyle = light; context.beginPath(); context.moveTo(width * .12, height * .7);
    context.bezierCurveTo(width * .36, height * .12, width * .58, height * .92, width * .9, height * .3); context.stroke();
  });
}

function carvingTexture(compact: boolean) {
  return canvasTexture(compact ? 192 : 384, compact ? 128 : 256, context => {
    const { width, height } = context.canvas;
    const gradient = context.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, '#6f3a12'); gradient.addColorStop(.5, '#d6922d'); gradient.addColorStop(1, '#4d250b');
    context.fillStyle = gradient; context.fillRect(0, 0, width, height);
    context.strokeStyle = '#ffe09a'; context.lineWidth = compact ? 4 : 7; context.strokeRect(10, 10, width - 20, height - 20);
    context.translate(width / 2, height / 2); context.strokeStyle = 'rgba(255,224,142,.84)'; context.lineWidth = compact ? 3 : 6;
    context.shadowColor = '#5e2805'; context.shadowBlur = compact ? 3 : 7;
    for (let turn = 0; turn < 4; turn += 1) {
      context.rotate(Math.PI / 2); context.beginPath(); context.moveTo(0, 0);
      context.bezierCurveTo(width * .12, -height * .04, width * .24, -height * .2, width * .13, -height * .34);
      context.bezierCurveTo(width * .02, -height * .45, -width * .05, -height * .31, width * .02, -height * .2); context.stroke();
    }
  });
}

function doorTexture(compact: boolean) {
  return canvasTexture(compact ? 256 : 512, compact ? 256 : 512, context => {
    const { width, height } = context.canvas;
    const gradient = context.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, '#2d1709'); gradient.addColorStop(.5, '#8a4b15'); gradient.addColorStop(1, '#1b0c05');
    context.fillStyle = gradient; context.fillRect(0, 0, width, height);
    context.strokeStyle = '#f1bd58'; context.lineWidth = compact ? 8 : 14; context.strokeRect(12, 12, width - 24, height - 24);
    context.beginPath(); context.moveTo(width / 2, 14); context.lineTo(width / 2, height - 14); context.stroke();
    context.lineWidth = compact ? 4 : 8; context.strokeStyle = 'rgba(255,220,133,.9)';
    for (const side of [-1, 1]) {
      context.save(); context.translate(width * (side < 0 ? .25 : .75), height * .5); context.scale(side, 1); context.beginPath(); context.moveTo(0, height * .28);
      context.bezierCurveTo(width * .14, height * .15, width * .13, -height * .05, 0, -height * .15);
      context.bezierCurveTo(-width * .08, -height * .23, -width * .06, -height * .31, width * .03, -height * .36); context.stroke(); context.restore();
    }
    context.fillStyle = '#ffd977'; context.beginPath(); context.arc(width * .46, height * .52, compact ? 8 : 14, 0, Math.PI * 2);
    context.arc(width * .54, height * .52, compact ? 8 : 14, 0, Math.PI * 2); context.fill();
  });
}

function glowTexture() {
  return canvasTexture(256, 256, context => {
    const gradient = context.createRadialGradient(128, 128, 0, 128, 128, 128);
    gradient.addColorStop(0, 'rgba(255,241,179,.82)'); gradient.addColorStop(.26, 'rgba(255,188,70,.42)');
    gradient.addColorStop(.62, 'rgba(255,145,32,.13)'); gradient.addColorStop(1, 'rgba(255,130,22,0)');
    context.fillStyle = gradient; context.fillRect(0, 0, 256, 256);
  });
}

function radialPanel(material: THREE.Material, width: number, height: number, radius: number, angle: number, y: number, depth = .055) {
  const panel = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  panel.position.set(Math.sin(angle) * radius, y, Math.cos(angle) * radius); panel.rotation.y = angle; return panel;
}

function cylinderBetween(start: THREE.Vector3, end: THREE.Vector3, radius: number, material: THREE.Material, segments = 8) {
  const direction = end.clone().sub(start);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, direction.length(), segments), material);
  beam.position.copy(start).add(end).multiplyScalar(.5); beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()); return beam;
}

function addBell(parent: THREE.Group, position: THREE.Vector3, gold: THREE.Material, compact: boolean) {
  const bell = new THREE.Group();
  const cap = new THREE.Mesh(new THREE.SphereGeometry(compact ? .055 : .072, 12, 8, 0, Math.PI * 2, 0, Math.PI * .58), gold);
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(compact ? .035 : .046, compact ? .07 : .09, compact ? .07 : .1, 12, 1, true), gold); skirt.position.y = compact ? -.06 : -.085;
  const drop = new THREE.Mesh(new THREE.ConeGeometry(compact ? .025 : .034, compact ? .085 : .12, 9), gold); drop.position.y = compact ? -.13 : -.18;
  bell.add(cap, skirt, drop); bell.position.copy(position); parent.add(bell);
}

function curvedEave(angle: number, radius: number, y: number, gold: THREE.Material, compact: boolean) {
  const sin = Math.sin(angle), cos = Math.cos(angle), tangentX = Math.cos(angle), tangentZ = -Math.sin(angle);
  const start = new THREE.Vector3(sin * radius * .68, y + .07, cos * radius * .68);
  const middle = new THREE.Vector3(sin * radius * .92, y - .03, cos * radius * .92);
  const end = new THREE.Vector3(sin * radius * 1.11 + tangentX * .08, y + .28, cos * radius * 1.11 + tangentZ * .08);
  const curve = new THREE.CatmullRomCurve3([start, middle, end]);
  return { beam: new THREE.Mesh(new THREE.TubeGeometry(curve, compact ? 8 : 18, compact ? .028 : .045, 8, false), gold), tip: end };
}

function addRoofTiles(parent: THREE.Group, roofRadius: number, roofY: number, materials: PagodaMaterials) {
  const tileCount = materials.compact ? 16 : 40;
  for (let tile = 0; tile < tileCount; tile += 1) {
    const angle = Math.PI * 2 * tile / tileCount, sin = Math.sin(angle), cos = Math.cos(angle);
    const start = new THREE.Vector3(sin * roofRadius * .2, roofY + .31, cos * roofRadius * .2);
    const middle = new THREE.Vector3(sin * roofRadius * .62, roofY + .15, cos * roofRadius * .62);
    const end = new THREE.Vector3(sin * roofRadius * .96, roofY + .015, cos * roofRadius * .96);
    const curve = new THREE.CatmullRomCurve3([start, middle, end]);
    parent.add(new THREE.Mesh(new THREE.TubeGeometry(curve, materials.compact ? 5 : 10, materials.compact ? .012 : .018, 5, false), materials.brightGold));
    if (!materials.compact || tile % 2 === 0) { const bead = new THREE.Mesh(new THREE.SphereGeometry(materials.compact ? .027 : .042, 8, 6), materials.brightGold); bead.position.copy(end); parent.add(bead); }
  }
  const rowCount = materials.compact ? 1 : 3;
  const ornaments = new THREE.InstancedMesh(new THREE.SphereGeometry(materials.compact ? .038 : .052, 8, 6), materials.brightGold, tileCount * rowCount);
  const dummy = new THREE.Object3D();
  let instance = 0;
  for (let row = 0; row < rowCount; row += 1) {
    const progress = materials.compact ? .82 : .48 + row * .19;
    const radius = roofRadius * progress;
    const height = roofY + THREE.MathUtils.lerp(.25, .04, progress);
    for (let tile = 0; tile < tileCount; tile += 1) {
      const angle = Math.PI * 2 * tile / tileCount;
      dummy.position.set(Math.sin(angle) * radius, height, Math.cos(angle) * radius);
      dummy.rotation.set(0, angle, 0); dummy.scale.set(.72, .38, 1.35); dummy.updateMatrix();
      ornaments.setMatrixAt(instance, dummy.matrix); instance += 1;
    }
  }
  ornaments.instanceMatrix.needsUpdate = true; parent.add(ornaments);
}

function addBrackets(parent: THREE.Group, radius: number, y: number, materials: PagodaMaterials) {
  const sideCount = materials.compact ? 8 : 16;
  for (let bracket = 0; bracket < sideCount; bracket += 1) {
    const angle = Math.PI * 2 * bracket / sideCount;
    const outer = new THREE.Vector3(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
    const inner = new THREE.Vector3(Math.sin(angle) * radius * .78, y - .11, Math.cos(angle) * radius * .78);
    parent.add(cylinderBetween(inner, outer, materials.compact ? .025 : .035, materials.antiqueGold, 6));
    if (!materials.compact) parent.add(radialPanel(materials.gold, .18, .13, radius * .82, angle, y - .1, .13));
  }
}

function curvedRoofGeometry(innerRadius: number, outerRadius: number, underside = false) {
  const geometry = new THREE.BufferGeometry();
  const positions: number[] = [], indices: number[] = [];
  const ringProfile = underside
    ? [[0, .27], [.28, .2], [.6, .02], [.86, -.11], [1, .02]]
    : [[0, .46], [.28, .39], [.6, .2], [.86, .02], [1, .16]];
  const sides = 8;
  for (let side = 0; side <= sides; side += 1) {
    const angle = Math.PI * 2 * side / sides + Math.PI / 8;
    for (const [progress, height] of ringProfile) {
      const radius = THREE.MathUtils.lerp(innerRadius, outerRadius, progress);
      positions.push(Math.sin(angle) * radius, height, Math.cos(angle) * radius);
    }
  }
  const rings = ringProfile.length;
  for (let side = 0; side < sides; side += 1) {
    for (let ring = 0; ring < rings - 1; ring += 1) {
      const a = side * rings + ring, b = (side + 1) * rings + ring, c = b + 1, d = a + 1;
      indices.push(a, b, d, b, c, d);
    }
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  return geometry;
}

function pagodaFloor(index: number, total: number, label: string, materials: PagodaMaterials) {
  const floor = new THREE.Group(); floor.name = `pagoda-floor-${index + 1}`;
  const taper = total <= 1 ? 0 : index / (total - 1), width = 5.18 - taper * 1.82, bodyRadius = width * .37;
  const bodyHeight = index === 0 ? 1.02 : .8, roofRadius = width * .65;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(bodyRadius * .97, bodyRadius, bodyHeight, 8), materials.stone);
  body.rotation.y = Math.PI / 8; body.castShadow = true; body.receiveShadow = true; floor.add(body);
  const lowerPlinth = new THREE.Mesh(new THREE.CylinderGeometry(bodyRadius * 1.06, bodyRadius * 1.1, .13, 8), materials.antiqueGold);
  lowerPlinth.rotation.y = Math.PI / 8; lowerPlinth.position.y = -bodyHeight / 2 - .045;
  const upperPlinth = new THREE.Mesh(new THREE.CylinderGeometry(bodyRadius * 1.08, bodyRadius * 1.1, .11, 8), materials.brightGold);
  upperPlinth.rotation.y = Math.PI / 8; upperPlinth.position.y = bodyHeight / 2 + .015; floor.add(lowerPlinth, upperPlinth);

  const columnGeometry = new THREE.CylinderGeometry(materials.compact ? .045 : .06, materials.compact ? .055 : .075, bodyHeight + .17, 10);
  for (let corner = 0; corner < 8; corner += 1) {
    const angle = Math.PI * 2 * corner / 8 + Math.PI / 8, column = new THREE.Mesh(columnGeometry, materials.brightGold);
    column.position.set(Math.sin(angle) * bodyRadius * .96, 0, Math.cos(angle) * bodyRadius * .96); floor.add(column);
  }
  for (let side = 0; side < 8; side += 1) {
    const angle = Math.PI * 2 * side / 8, primary = side % 2 === 0, entrance = index === 0 && primary;
    const material = entrance ? materials.door : (primary ? materials.window : materials.carving);
    const panelWidth = entrance ? width * .23 : (primary ? width * .22 : width * .135), panelHeight = entrance ? bodyHeight * .72 : bodyHeight * .49, panelY = entrance ? -.03 : .02;
    floor.add(radialPanel(material, panelWidth, panelHeight, bodyRadius + .035, angle, panelY, .065));
    floor.add(radialPanel(materials.brightGold, panelWidth + .13, .032, bodyRadius + .075, angle, panelY + panelHeight / 2 + .025, .045));
    floor.add(radialPanel(materials.brightGold, panelWidth + .13, .032, bodyRadius + .075, angle, panelY - panelHeight / 2 - .025, .045));
  }
  if (label.trim()) {
    const texture = labelTexture(label, materials.compact);
    if (texture) {
      materials.textures.push(texture);
      const signMaterial = new THREE.MeshStandardMaterial({ map: texture, metalness: .35, roughness: .34, emissive: 0x063d42, emissiveIntensity: .55 });
      materials.disposableMaterials.push(signMaterial);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(width * .31, .25, .08), signMaterial); sign.position.set(0, bodyHeight * .27, bodyRadius + .095); floor.add(sign);
    }
  }

  const balcony = new THREE.Mesh(new THREE.CylinderGeometry(roofRadius * .79, roofRadius * .83, .13, 8), materials.brightGold);
  balcony.rotation.y = Math.PI / 8; balcony.position.y = bodyHeight / 2 + .08;
  const roofUnder = new THREE.Mesh(curvedRoofGeometry(bodyRadius * .47, roofRadius * 1.015, true), materials.roof); roofUnder.position.y = bodyHeight / 2 + .12;
  const roof = new THREE.Mesh(curvedRoofGeometry(bodyRadius * .45, roofRadius), materials.roof); roof.position.y = bodyHeight / 2 + .17; roof.castShadow = true;
  floor.add(balcony, roofUnder, roof);
  const roofEdge = new THREE.Mesh(new THREE.TorusGeometry(roofRadius * .97, materials.compact ? .05 : .07, 8, 8), materials.brightGold);
  roofEdge.rotation.x = Math.PI / 2; roofEdge.rotation.z = Math.PI / 8; roofEdge.position.y = bodyHeight / 2 + .33; floor.add(roofEdge);
  for (let edge = 0; edge < 8; edge += 1) {
    const firstAngle = Math.PI * 2 * edge / 8 + Math.PI / 8, secondAngle = Math.PI * 2 * (edge + 1) / 8 + Math.PI / 8;
    const first = new THREE.Vector3(Math.sin(firstAngle) * roofRadius, bodyHeight / 2 + .3, Math.cos(firstAngle) * roofRadius);
    const second = new THREE.Vector3(Math.sin(secondAngle) * roofRadius, bodyHeight / 2 + .3, Math.cos(secondAngle) * roofRadius);
    floor.add(cylinderBetween(first, second, materials.compact ? .035 : .055, materials.brightGold, 8));
  }
  addRoofTiles(floor, roofRadius, bodyHeight / 2 + .315, materials); addBrackets(floor, bodyRadius * 1.2, bodyHeight / 2 + .03, materials);

  const railRadius = bodyRadius * 1.06, railY = bodyHeight / 2 + .17;
  const railRing = new THREE.Mesh(new THREE.TorusGeometry(railRadius, materials.compact ? .012 : .018, 6, 8), materials.antiqueGold);
  railRing.rotation.x = Math.PI / 2; railRing.rotation.z = Math.PI / 8; railRing.position.y = railY + .08; floor.add(railRing);
  const postCount = materials.compact ? 4 : 8;
  for (let postIndex = 0; postIndex < postCount; postIndex += 1) {
    const angle = Math.PI * 2 * postIndex / postCount + Math.PI / 8, post = new THREE.Mesh(new THREE.CylinderGeometry(.02, .027, .27, 7), materials.gold);
    post.scale.y = .68; post.position.set(Math.sin(angle) * railRadius, railY, Math.cos(angle) * railRadius); floor.add(post);
  }
  for (let corner = 0; corner < 8; corner += 1) {
    const angle = Math.PI * 2 * corner / 8 + Math.PI / 8, eave = curvedEave(angle, roofRadius, bodyHeight / 2 + .31, materials.brightGold, materials.compact); floor.add(eave.beam);
    if (!materials.compact) { const curl = new THREE.Mesh(new THREE.TorusGeometry(.16, .032, 8, 24, Math.PI * 1.72), materials.brightGold); curl.position.copy(eave.tip); curl.rotation.y = angle; curl.rotation.z = -.25; floor.add(curl); }
    addBell(floor, new THREE.Vector3(eave.tip.x, eave.tip.y - .24, eave.tip.z), materials.brightGold, materials.compact);
  }
  floor.position.y = index * 1.06; return floor;
}

function addLotusBase(root: THREE.Group, materials: PagodaMaterials) {
  const base = new THREE.Group();
  const lower = new THREE.Mesh(new THREE.CylinderGeometry(2.58, 2.9, .32, 8), materials.antiqueGold); lower.rotation.y = Math.PI / 8; lower.position.y = -.74;
  const middle = new THREE.Mesh(new THREE.CylinderGeometry(2.42, 2.68, .26, 8), materials.brightGold); middle.rotation.y = Math.PI / 8; middle.position.y = -.46;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(2.28, 2.44, .22, 16), materials.carving); band.position.y = -.22; base.add(lower, middle, band);
  if (!materials.compact) {
    for (let petalIndex = 0; petalIndex < 16; petalIndex += 1) {
      const angle = Math.PI * 2 * petalIndex / 16, petal = new THREE.Mesh(new THREE.SphereGeometry(.22, 10, 7), materials.stone);
      petal.scale.set(.55, .23, 1.35); petal.position.set(Math.sin(angle) * 2.08, -.96, Math.cos(angle) * 2.08); petal.rotation.y = angle; petal.rotation.x = -.35; base.add(petal);
    }
    const underside = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 2.08, .25, 16), materials.gold); underside.position.y = -1.08; base.add(underside);
  }
  root.add(base);
}

function addFinial(root: THREE.Group, height: number, materials: PagodaMaterials) {
  const finial = new THREE.Group(); finial.position.y = height;
  finial.add(new THREE.Mesh(new THREE.CylinderGeometry(.48, .7, .2, 16), materials.brightGold));
  const petalCount = materials.compact ? 8 : 16;
  for (let index = 0; index < petalCount; index += 1) {
    const angle = Math.PI * 2 * index / petalCount, petal = new THREE.Mesh(new THREE.SphereGeometry(.16, 10, 7), materials.gold);
    petal.scale.set(.7, 1.55, .3); petal.position.set(Math.sin(angle) * .42, .18, Math.cos(angle) * .42); petal.rotation.y = angle; petal.rotation.x = -.5; finial.add(petal);
  }
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(.06, .11, 1.55, 12), materials.brightGold); mast.position.y = 1.18; finial.add(mast);
  for (let index = 0; index < 6; index += 1) { const ring = new THREE.Mesh(new THREE.TorusGeometry(.34 - index * .03, .035, 7, 28), materials.brightGold); ring.rotation.x = Math.PI / 2; ring.position.y = .52 + index * .15; finial.add(ring); }
  const pearl = new THREE.Mesh(new THREE.SphereGeometry(.24, 20, 14), materials.stone); pearl.position.y = 1.75;
  const pearlHalo = new THREE.Mesh(new THREE.TorusGeometry(.38, .025, 7, 40), materials.glow); pearlHalo.position.y = 1.75; pearlHalo.rotation.x = Math.PI / 2.7;
  const flame = new THREE.Mesh(new THREE.ConeGeometry(.16, .6, 10), materials.brightGold); flame.position.y = 2.15; flame.rotation.z = -.12;
  const flameInner = new THREE.Mesh(new THREE.ConeGeometry(.08, .4, 9), materials.stone); flameInner.position.set(.03, 2.1, .02); flameInner.rotation.z = .18;
  finial.add(pearl, pearlHalo, flame, flameInner); root.add(finial);
}

function addSpiralAura(root: THREE.Group, levels: number, materials: PagodaMaterials) {
  const height = levels * 1.06 + 1.7, turns = levels > 3 ? 3.2 : 1.8;
  for (let strand = 0; strand < 2; strand += 1) {
    const points: THREE.Vector3[] = [], count = materials.compact ? 80 : 180;
    for (let index = 0; index <= count; index += 1) {
      const progress = index / count, angle = progress * Math.PI * 2 * turns + strand * Math.PI, radius = 2.55 - progress * .65 + Math.sin(progress * Math.PI * 3) * .12;
      points.push(new THREE.Vector3(Math.sin(angle) * radius, -.35 + progress * height, Math.cos(angle) * radius));
    }
    const helix = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), count, materials.compact ? .018 : .028, 6, false), materials.glow); helix.renderOrder = 4; root.add(helix);
  }
}

function buildPagoda(levels: number, labels: string[], compact: boolean) {
  const root = new THREE.Group(), textures: THREE.Texture[] = [], disposableMaterials: THREE.Material[] = [];
  const windowMap = windowTexture(compact), carvingMap = carvingTexture(compact), doorMap = doorTexture(compact), haloMap = glowTexture();
  [windowMap, carvingMap, doorMap, haloMap].forEach(texture => { if (texture) textures.push(texture); });
  const gold = new THREE.MeshPhysicalMaterial({ color: 0xd99a30, metalness: .84, roughness: .2, clearcoat: .72, clearcoatRoughness: .16, emissive: 0x5c2403, emissiveIntensity: .15 });
  const brightGold = new THREE.MeshPhysicalMaterial({ color: 0xffcf5d, metalness: .9, roughness: .14, clearcoat: .9, clearcoatRoughness: .1, emissive: 0x8c3a04, emissiveIntensity: .23 });
  const antiqueGold = new THREE.MeshStandardMaterial({ color: 0x8b4b18, metalness: .68, roughness: .3, emissive: 0x341301, emissiveIntensity: .18, side: THREE.DoubleSide });
  const roof = new THREE.MeshPhysicalMaterial({ color: 0xe6a73a, metalness: .78, roughness: .2, clearcoat: .82, clearcoatRoughness: .12, emissive: 0x6b2c03, emissiveIntensity: .23, side: THREE.DoubleSide });
  const stone = new THREE.MeshPhysicalMaterial({ color: 0xfff0d0, metalness: .06, roughness: .44, clearcoat: .35, clearcoatRoughness: .32 });
  const windowMaterial = new THREE.MeshStandardMaterial({ map: windowMap ?? undefined, color: windowMap ? 0xffffff : 0x42d9ce, emissive: 0x0d7774, emissiveIntensity: .86, metalness: .2, roughness: .24 });
  const carvingMaterial = new THREE.MeshStandardMaterial({ map: carvingMap ?? undefined, color: carvingMap ? 0xffffff : 0xc9862c, metalness: .56, roughness: .3, emissive: 0x4d1b02, emissiveIntensity: .18 });
  const doorMaterial = new THREE.MeshStandardMaterial({ map: doorMap ?? undefined, color: doorMap ? 0xffffff : 0x71320e, metalness: .55, roughness: .31 });
  const glow = new THREE.MeshBasicMaterial({ color: 0xffd270, transparent: true, opacity: compact ? .32 : .54, blending: THREE.AdditiveBlending, depthWrite: false });
  const materials: PagodaMaterials = { gold, brightGold, antiqueGold, roof, stone, window: windowMaterial, carving: carvingMaterial, door: doorMaterial, glow, compact, textures, disposableMaterials };
  const storeys: THREE.Group[] = [];
  for (let index = 0; index < levels; index += 1) { const floor = pagodaFloor(index, levels, labels[index] || '', materials); storeys.push(floor); root.add(floor); }
  addLotusBase(root, materials); addFinial(root, levels * 1.06 + .3, materials); addSpiralAura(root, levels, materials);
  if (haloMap && !compact) {
    const haloMaterial = new THREE.SpriteMaterial({ map: haloMap, transparent: true, opacity: .78, blending: THREE.AdditiveBlending, depthWrite: false }); disposableMaterials.push(haloMaterial);
    const halo = new THREE.Sprite(haloMaterial); halo.scale.set(12, 14.5, 1); halo.position.set(0, levels * .5, -1.5); halo.renderOrder = -2; root.add(halo);
  }
  const totalHeight = levels * 1.06 + 3.2; root.position.y = -totalHeight * .39;
  return { root, storeys, textures, materials: [gold, brightGold, antiqueGold, roof, stone, windowMaterial, carvingMaterial, doorMaterial, glow, ...disposableMaterials], totalHeight };
}

export function Pagoda3D({ levels, labels = [], autoRotate = false, compact = false, rotation = { x: -4, y: -16 }, className, ariaLabel = '三维宝塔模型' }: Pagoda3DProps) {
  const hostRef = useRef<HTMLDivElement>(null), animationRef = useRef({ autoRotate, rotation });
  animationRef.current = { autoRotate, rotation };
  const count = Math.max(1, Math.min(9, Math.round(levels)));
  useEffect(() => {
    const host = hostRef.current;
    if (!host || typeof window.WebGLRenderingContext === 'undefined') return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); }
    catch { host.dataset.webgl = 'unavailable'; return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, compact ? 1.2 : 1.75)); renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.16;
    renderer.shadowMap.enabled = !compact; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.domElement.className = 'pagoda-3d-canvas'; renderer.domElement.setAttribute('aria-hidden', 'true'); host.appendChild(renderer.domElement);
    const scene = new THREE.Scene(), fieldOfView = compact ? 34 : 28, camera = new THREE.PerspectiveCamera(fieldOfView, 1, .1, 120), pagoda = buildPagoda(count, labels, compact); scene.add(pagoda.root);
    const ambient = new THREE.HemisphereLight(0xfff0c9, 0x041d28, compact ? 2.5 : 3.2);
    const key = new THREE.DirectionalLight(0xffd27a, compact ? 4.8 : 6.4); key.position.set(5, 8, 7); key.castShadow = !compact;
    const cyanLight = new THREE.PointLight(0x5ff8e5, compact ? 4 : 7.5, 17); cyanLight.position.set(-2.4, count * .5, 4.5);
    const rim = new THREE.DirectionalLight(0xffbc55, 3.2); rim.position.set(-5, 5, -4);
    const lowerGlow = new THREE.PointLight(0xffa52f, compact ? 2.5 : 5.5, 12); lowerGlow.position.set(0, -2, 2); scene.add(ambient, key, cyanLight, rim, lowerGlow);
    const framingDistance = pagoda.totalHeight / (2 * Math.tan(THREE.MathUtils.degToRad(fieldOfView / 2)) * .82);
    const distance = compact ? Math.max(10.5, framingDistance) : Math.max(15.6, framingDistance * .95);
    camera.position.set(compact ? distance * .16 : 0, compact ? .5 : 2.1, distance); camera.lookAt(0, -.35, 0);
    let frame = 0, previous = performance.now(), elapsed = 0;
    const resize = () => { const width = Math.max(1, host.clientWidth), height = Math.max(1, host.clientHeight); renderer.setSize(width, height, false); camera.aspect = width / height; camera.updateProjectionMatrix(); };
    const observer = new ResizeObserver(resize); observer.observe(host); resize();
    const render = (time: number) => {
      const delta = Math.min(.05, (time - previous) / 1000); previous = time; elapsed += delta;
      const state = animationRef.current; pagoda.root.rotation.x = THREE.MathUtils.degToRad(state.rotation.x); pagoda.root.rotation.y = THREE.MathUtils.degToRad(state.rotation.y) + (state.autoRotate ? elapsed * .09 : 0);
      pagoda.storeys.forEach((storey, index) => { if (state.autoRotate) storey.rotation.y += delta * (index % 2 === 0 ? 1 : -1) * (.11 + index * .008); });
      renderer.render(scene, camera); frame = requestAnimationFrame(render);
    };
    frame = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(frame); observer.disconnect();
      scene.traverse(object => { if (object instanceof THREE.Mesh) { object.geometry.dispose(); (Array.isArray(object.material) ? object.material : [object.material]).forEach(material => material.dispose()); } if (object instanceof THREE.Sprite) object.material.dispose(); });
      pagoda.textures.forEach(texture => texture.dispose()); pagoda.materials.forEach(material => material.dispose()); renderer.dispose(); renderer.domElement.remove();
    };
  }, [compact, count, labels.join('\u0001')]);
  return <div ref={hostRef} className={cn('pagoda-3d', compact && 'is-compact', className)} data-levels={count} data-auto-rotate={autoRotate ? 'true' : 'false'} data-detail-tier={compact ? 'archive' : 'cinematic'} role="img" aria-label={ariaLabel}><div className="pagoda-3d-fallback" aria-hidden="true"><i /><i /><i /></div></div>;
}
