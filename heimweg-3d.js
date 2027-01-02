// Spiel „Betrunken nach Hause“: Regeln (Lauf), 3D-Teile (TEILE) und Anzeige (BILD). heimweg.js lädt diese Datei erst, wenn jemand das Spiel öffnet.
import * as DREI from './three.module.min.js';
// ---------- RoundedBoxGeometry und mergeGeometries aus three.js (MIT-Lizenz, Copyright Three.js Authors) ----------
// node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js
import {
  BoxGeometry,
  Vector3
} from "./three.module.min.js";
var _tempNormal = new Vector3();
function getUv(faceDirVector, normal, uvAxis, projectionAxis, radius, sideLength) {
  const totArcLength = 2 * Math.PI * radius / 4;
  const centerLength = Math.max(sideLength - 2 * radius, 0);
  const halfArc = Math.PI / 4;
  _tempNormal.copy(normal);
  _tempNormal[projectionAxis] = 0;
  _tempNormal.normalize();
  const arcUvRatio = 0.5 * totArcLength / (totArcLength + centerLength);
  const arcAngleRatio = 1 - _tempNormal.angleTo(faceDirVector) / halfArc;
  if (Math.sign(_tempNormal[uvAxis]) === 1) {
    return arcAngleRatio * arcUvRatio;
  } else {
    const lenUv = centerLength / (totArcLength + centerLength);
    return lenUv + arcUvRatio + arcUvRatio * (1 - arcAngleRatio);
  }
}
var RoundedBoxGeometry = class _RoundedBoxGeometry extends BoxGeometry {
  /**
   * Constructs a new rounded box geometry.
   *
   * @param {number} [width=1] - The width. That is, the length of the edges parallel to the X axis.
   * @param {number} [height=1] - The height. That is, the length of the edges parallel to the Y axis.
   * @param {number} [depth=1] - The depth. That is, the length of the edges parallel to the Z axis.
   * @param {number} [segments=2] - Number of segments that form the rounded corners.
   * @param {number} [radius=0.1] - The radius of the rounded corners.
   */
  constructor(width = 1, height = 1, depth = 1, segments = 2, radius = 0.1) {
    const totalSegments = segments * 2 + 1;
    radius = Math.min(width / 2, height / 2, depth / 2, radius);
    super(1, 1, 1, totalSegments, totalSegments, totalSegments);
    this.type = "RoundedBoxGeometry";
    this.parameters = {
      width,
      height,
      depth,
      segments,
      radius
    };
    if (totalSegments === 1) return;
    const geometry2 = this.toNonIndexed();
    this.index = null;
    this.attributes.position = geometry2.attributes.position;
    this.attributes.normal = geometry2.attributes.normal;
    this.attributes.uv = geometry2.attributes.uv;
    const position = new Vector3();
    const normal = new Vector3();
    const box = new Vector3(width, height, depth).divideScalar(2).subScalar(radius);
    const positions = this.attributes.position.array;
    const normals = this.attributes.normal.array;
    const uvs = this.attributes.uv.array;
    const faceTris = positions.length / 6;
    const faceDirVector = new Vector3();
    const halfSegmentSize = 0.5 / totalSegments;
    for (let i = 0, j = 0; i < positions.length; i += 3, j += 2) {
      position.fromArray(positions, i);
      normal.copy(position);
      normal.x -= Math.sign(normal.x) * halfSegmentSize;
      normal.y -= Math.sign(normal.y) * halfSegmentSize;
      normal.z -= Math.sign(normal.z) * halfSegmentSize;
      normal.normalize();
      positions[i + 0] = box.x * Math.sign(position.x) + normal.x * radius;
      positions[i + 1] = box.y * Math.sign(position.y) + normal.y * radius;
      positions[i + 2] = box.z * Math.sign(position.z) + normal.z * radius;
      normals[i + 0] = normal.x;
      normals[i + 1] = normal.y;
      normals[i + 2] = normal.z;
      const side = Math.floor(i / faceTris);
      switch (side) {
        case 0:
          faceDirVector.set(1, 0, 0);
          uvs[j + 0] = getUv(faceDirVector, normal, "z", "y", radius, depth);
          uvs[j + 1] = 1 - getUv(faceDirVector, normal, "y", "z", radius, height);
          break;
        case 1:
          faceDirVector.set(-1, 0, 0);
          uvs[j + 0] = 1 - getUv(faceDirVector, normal, "z", "y", radius, depth);
          uvs[j + 1] = 1 - getUv(faceDirVector, normal, "y", "z", radius, height);
          break;
        case 2:
          faceDirVector.set(0, 1, 0);
          uvs[j + 0] = 1 - getUv(faceDirVector, normal, "x", "z", radius, width);
          uvs[j + 1] = getUv(faceDirVector, normal, "z", "x", radius, depth);
          break;
        case 3:
          faceDirVector.set(0, -1, 0);
          uvs[j + 0] = 1 - getUv(faceDirVector, normal, "x", "z", radius, width);
          uvs[j + 1] = 1 - getUv(faceDirVector, normal, "z", "x", radius, depth);
          break;
        case 4:
          faceDirVector.set(0, 0, 1);
          uvs[j + 0] = 1 - getUv(faceDirVector, normal, "x", "y", radius, width);
          uvs[j + 1] = 1 - getUv(faceDirVector, normal, "y", "x", radius, height);
          break;
        case 5:
          faceDirVector.set(0, 0, -1);
          uvs[j + 0] = getUv(faceDirVector, normal, "x", "y", radius, width);
          uvs[j + 1] = 1 - getUv(faceDirVector, normal, "y", "x", radius, height);
          break;
      }
    }
  }
  /**
   * Factory method for creating an instance of this class from the given
   * JSON object.
   *
   * @param {Object} data - A JSON object representing the serialized geometry.
   * @returns {RoundedBoxGeometry} A new instance.
   */
  static fromJSON(data) {
    return new _RoundedBoxGeometry(
      data.width,
      data.height,
      data.depth,
      data.segments,
      data.radius
    );
  }
};

// node_modules/three/examples/jsm/utils/BufferGeometryUtils.js
import {
  BufferAttribute,
  BufferGeometry,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  TriangleFanDrawMode,
  TriangleStripDrawMode,
  TrianglesDrawMode,
  Vector3 as Vector32
} from "./three.module.min.js";
function mergeGeometries(geometries, useGroups = false) {
  const isIndexed = geometries[0].index !== null;
  const attributesUsed = new Set(Object.keys(geometries[0].attributes));
  const morphAttributesUsed = new Set(Object.keys(geometries[0].morphAttributes));
  const attributes = {};
  const morphAttributes = {};
  const morphTargetsRelative = geometries[0].morphTargetsRelative;
  const mergedGeometry = new BufferGeometry();
  let offset = 0;
  for (let i = 0; i < geometries.length; ++i) {
    const geometry = geometries[i];
    let attributesCount = 0;
    if (isIndexed !== (geometry.index !== null)) {
      console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index " + i + ". All geometries must have compatible attributes; make sure index attribute exists among all geometries, or in none of them.");
      return null;
    }
    for (const name in geometry.attributes) {
      if (!attributesUsed.has(name)) {
        console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index " + i + '. All geometries must have compatible attributes; make sure "' + name + '" attribute exists among all geometries, or in none of them.');
        return null;
      }
      if (attributes[name] === void 0) attributes[name] = [];
      attributes[name].push(geometry.attributes[name]);
      attributesCount++;
    }
    if (attributesCount !== attributesUsed.size) {
      console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index " + i + ". Make sure all geometries have the same number of attributes.");
      return null;
    }
    if (morphTargetsRelative !== geometry.morphTargetsRelative) {
      console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index " + i + ". .morphTargetsRelative must be consistent throughout all geometries.");
      return null;
    }
    for (const name in geometry.morphAttributes) {
      if (!morphAttributesUsed.has(name)) {
        console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index " + i + ".  .morphAttributes must be consistent throughout all geometries.");
        return null;
      }
      if (morphAttributes[name] === void 0) morphAttributes[name] = [];
      morphAttributes[name].push(geometry.morphAttributes[name]);
    }
    if (useGroups) {
      let count;
      if (isIndexed) {
        count = geometry.index.count;
      } else if (geometry.attributes.position !== void 0) {
        count = geometry.attributes.position.count;
      } else {
        console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index " + i + ". The geometry must have either an index or a position attribute");
        return null;
      }
      mergedGeometry.addGroup(offset, count, i);
      offset += count;
    }
  }
  if (isIndexed) {
    let indexOffset = 0;
    const mergedIndex = [];
    for (let i = 0; i < geometries.length; ++i) {
      const index = geometries[i].index;
      for (let j = 0; j < index.count; ++j) {
        mergedIndex.push(index.getX(j) + indexOffset);
      }
      indexOffset += geometries[i].attributes.position.count;
    }
    mergedGeometry.setIndex(mergedIndex);
  }
  for (const name in attributes) {
    const mergedAttribute = mergeAttributes(attributes[name]);
    if (!mergedAttribute) {
      console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed while trying to merge the " + name + " attribute.");
      return null;
    }
    mergedGeometry.setAttribute(name, mergedAttribute);
  }
  for (const name in morphAttributes) {
    const numMorphTargets = morphAttributes[name][0].length;
    if (numMorphTargets === 0) break;
    mergedGeometry.morphAttributes = mergedGeometry.morphAttributes || {};
    mergedGeometry.morphAttributes[name] = [];
    for (let i = 0; i < numMorphTargets; ++i) {
      const morphAttributesToMerge = [];
      for (let j = 0; j < morphAttributes[name].length; ++j) {
        morphAttributesToMerge.push(morphAttributes[name][j][i]);
      }
      const mergedMorphAttribute = mergeAttributes(morphAttributesToMerge);
      if (!mergedMorphAttribute) {
        console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed while trying to merge the " + name + " morphAttribute.");
        return null;
      }
      mergedGeometry.morphAttributes[name].push(mergedMorphAttribute);
    }
  }
  return mergedGeometry;
}
function mergeAttributes(attributes) {
  let TypedArray;
  let itemSize;
  let normalized;
  let gpuType = -1;
  let arrayLength = 0;
  for (let i = 0; i < attributes.length; ++i) {
    const attribute = attributes[i];
    if (TypedArray === void 0) TypedArray = attribute.array.constructor;
    if (TypedArray !== attribute.array.constructor) {
      console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.array must be of consistent array types across matching attributes.");
      return null;
    }
    if (itemSize === void 0) itemSize = attribute.itemSize;
    if (itemSize !== attribute.itemSize) {
      console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.itemSize must be consistent across matching attributes.");
      return null;
    }
    if (normalized === void 0) normalized = attribute.normalized;
    if (normalized !== attribute.normalized) {
      console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.normalized must be consistent across matching attributes.");
      return null;
    }
    if (gpuType === -1) gpuType = attribute.gpuType;
    if (gpuType !== attribute.gpuType) {
      console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.gpuType must be consistent across matching attributes.");
      return null;
    }
    arrayLength += attribute.count * itemSize;
  }
  const array = new TypedArray(arrayLength);
  const result = new BufferAttribute(array, itemSize, normalized);
  let offset = 0;
  for (let i = 0; i < attributes.length; ++i) {
    const attribute = attributes[i];
    if (attribute.isInterleavedBufferAttribute) {
      const tupleOffset = offset / itemSize;
      for (let j = 0, l = attribute.count; j < l; j++) {
        for (let c = 0; c < itemSize; c++) {
          const value = attribute.getComponent(j, c);
          result.setComponent(j + tupleOffset, c, value);
        }
      }
    } else {
      array.set(attribute.array, offset);
    }
    offset += attribute.count * itemSize;
  }
  if (gpuType !== void 0) {
    result.gpuType = gpuType;
  }
  return result;
}
const THREE = { ...DREI, RoundedBoxGeometry, mergeGeometries };

// ---------- Regeln ----------
// Spielregeln von "Betrunken nach Hause", ohne Anzeige. x = links/rechts in Metern, z = Strecke nach vorn.
const WEG = {
  breite: 4.1,                 // so weit geht es nach links und rechts bis zum Bordstein
  viertel: ['Altstadt', 'Kneipenmeile', 'Marktplatz', 'Vorstadt'], viertelLang: 150,
  // hb/ht = halbe Breite/Tiefe, v = Tempo auf dich zu, fest = fliegt beim Treffer nicht weg
  dinge: {
    laterne: { hb: .17, ht: .17, fest: 1 }, tonne: { hb: .36, ht: .34 }, roller: { hb: .3, ht: .55 }, bake: { hb: .55, ht: .2 },
    saeule: { hb: .72, ht: .7, fest: 1 }, huetchen: { hb: .24, ht: .24 }, fahrer: { hb: .34, ht: .5, v: 4.2 }, kumpel: { hb: .36, ht: .3, v: 1.3 }, taxi: { hb: .98, ht: 2.1, v: 7, fest: 1 },
    doener: { hb: .55, ht: .5, gut: 1 }, wasser: { hb: .55, ht: .5, gut: 1 }, bier: { hb: .55, ht: .5, gut: 1 },
  },
};
class Lauf {
  constructor(o = {}) {
    this.m = o.start || 0; this.z = this.m; this.strecke = this.m; this.probe = !!o.start;
    this.x = 0; this.vx = 0; this.v = 0; this.t = 0; this.leben = 3; this.extra = 0; this.doppelt = 0; this.schutz = 0; this.bremse = 1;
    this.hicks = 5; this.hickskraft = 0; this.ruck = 0; this.dinge = []; this.reihe = this.z + 26; this.luecke = 0; this.sperre = []; this.seitGut = 0; this.ende = null; this.knapp = 0;
    this.phase = Math.random() * 99; this.ereignis = []; this.viertelNr = Math.floor(this.strecke / WEG.viertelLang);
  }
  get promille() { return Math.min(4, Math.max(.5, .9 + 2.1 * (1 - Math.exp(-this.strecke / 300)) + this.strecke * .0006 + this.extra)); }
  get stark() { return Math.min(1, Math.max(0, (this.promille - .6) / 2.9)); }      // 0 = fast nüchtern, 1 = Land unter
  get tempo() { return 6.6 + 6.2 * (1 - Math.exp(-this.strecke / 330)) + Math.min(10, this.strecke * .0048); }
  sag(art, mehr) { this.ereignis.push({ art, ...mehr }); }
  neu(art, x, z, mehr) { const d = WEG.dinge[art]; this.dinge.push({ art, x, z, x0: x, hb: d.hb, ht: d.ht, v: d.v || 0, p: Math.random() * 6, ...mehr }); }
  // Eine Reihe Hindernisse. Die Lücke wandert nur so weit, wie man es auch schaffen kann.
  setz() {
    const s = this.strecke + (this.reihe - this.z), schwer = 1 - Math.exp(-s / 230), R = WEG.breite - .5, z = this.reihe, zuf = Math.random;
    const weit = 1.5 + 1.1 * schwer, halb = 1.35 - .34 * schwer - Math.min(.2, s * .00016);
    let g = this.luecke + (zuf() * 2 - 1) * weit; if (Math.abs(g) > R - .3) g = Math.sign(g) * (R - .3) - Math.sign(g) * zuf() * 1.2; this.luecke = g;
    this.sperre = this.sperre.filter(q => q.bis > z);
    const frei = (x, hb) => Math.abs(x - g) > halb + hb && this.sperre.every(q => Math.abs(x - q.x) > q.hb + hb + .15);
    const liste = [['laterne', 3], ['tonne', 4], ['roller', 3], ['huetchen', s > 25 ? 2 : 0], ['bake', s > 50 ? 2 : 0], ['saeule', s > 80 ? 1.4 : 0], ['kumpel', s > 100 ? 1.3 : 0]];
    const zieh = () => { let w = zuf() * liste.reduce((a, b) => a + b[1], 0); for (const [n, q] of liste) if ((w -= q) < 0) return n; return 'tonne'; };
    const gross = s > 140 && zuf() < .2 ? 'taxi' : s > 55 && zuf() < .26 ? 'fahrer' : null;
    if (gross) {
      const d = WEG.dinge[gross], ab = z - this.z, xs = []; for (let x = -R + d.hb - .3; x <= R - d.hb + .3; x += .3) if (frei(x, d.hb)) xs.push(x);
      if (xs.length) { const x = xs[Math.floor(zuf() * xs.length)], lang = ab * d.v / this.tempo; this.neu(gross, x, z + lang); this.sperre.push({ x, hb: d.hb + .25, bis: z + lang + 4 }); this.dinge = this.dinge.filter(q => q.gut || q.v || q.z < z - 1 || Math.abs(q.x - x) > q.hb + d.hb + .3); }
    }
    const n = 1 + (zuf() < .45 + .4 * schwer) + (zuf() < .45 * schwer), da = [];
    for (let i = 0; i < n; i++) for (let k = 0; k < 8; k++) {
      const art = zieh(), hb = WEG.dinge[art].hb, x = (zuf() * 2 - 1) * (R + .3 - hb * .5);
      if (!frei(x, hb) || da.some(q => Math.abs(q[0] - x) < q[1] + hb + .2)) continue;
      da.push([x, hb]); this.neu(art, x, z + (zuf() - .5) * 1.6); break;
    }
    // Leckereien liegen neben der Lücke: erreichbar, aber ein Umweg
    if (++this.seitGut > 3 && zuf() < .36) {
      this.seitGut = 0; const r = zuf(), art = this.leben < 3 && r < .4 ? 'wasser' : r < .7 ? 'doener' : 'bier';
      this.neu(art, Math.max(-R, Math.min(R, g + (zuf() * 2 - 1) * .9)), z + 3.2);
    }
    this.reihe += this.tempo * (1.3 - .46 * schwer - Math.min(.16, s * .00013));
  }
  treffer(d) {
    d.weg = 1; const seite = Math.sign(this.x - d.x) || (Math.random() < .5 ? -1 : 1);
    this.leben--; this.schutz = 1.7; this.bremse = .35; this.vx = seite * 2.6; this.ruck = seite; this.knapp = 0;
    if (WEG.dinge[d.art].fest) this.x = d.x + seite * (d.hb + .34);
    this.sag('treffer', { ding: d, seite }); if (this.leben <= 0) { this.ende = d.art; this.v = 0; this.sag('ende', { ding: d, seite }); }
  }
  schritt(dt, ein) {
    if (this.ende) return; this.t += dt; const s = this.stark, t = this.t + this.phase;
    this.bremse += (1 - this.bremse) * Math.min(1, dt * 1.5); this.v += (this.tempo * this.bremse - this.v) * Math.min(1, dt * 5);
    this.schutz = Math.max(0, this.schutz - dt); this.doppelt = Math.max(0, this.doppelt - dt); this.extra -= this.extra * dt * .045;
    // Torkeln: ein langsames Ziehen, dazu der Hickser mit kurzer Vorwarnung
    const zieht = (Math.sin(t * 1.25) * .62 + Math.sin(t * .71 + 2) * .5 + Math.sin(t * 2.3 + 1) * .22) * (1 + 6.4 * s) * Math.min(1, this.t / 3); this.zieht = zieht;
    if ((this.hicks -= dt) <= 0) { this.hicks = 7.5 - 3.5 * s + Math.random() * 3; this.hickskraft = (Math.random() < .5 ? -1 : 1) * (1.1 + 2 * s); this.hickszeit = .35; this.sag('hicks', { seite: Math.sign(this.hickskraft) }); }
    if (this.hickszeit > 0 && (this.hickszeit -= dt) <= 0) this.vx += this.hickskraft;
    this.vx += (ein * (21 + 3 * s) + zieht) * dt; this.vx -= this.vx * (3.9 - 1.3 * s) * dt; this.x += this.vx * dt;
    const B = WEG.breite; if (Math.abs(this.x) > B) { const w = Math.sign(this.x); if (Math.abs(this.vx) > 2.4) this.sag('bordstein'); this.x = w * B; this.vx = -w * Math.min(2.2, Math.abs(this.vx) * .45); }
    const dz = this.v * dt; this.z += dz; this.strecke += dz; this.m += dz * (this.doppelt > 0 ? 2 : 1);
    while (this.reihe < this.z + 75) this.setz();
    for (const d of this.dinge) {
      if (d.v && !d.weg && d.z - this.z < 90) { d.z -= d.v * dt; if (d.art === 'kumpel') d.x = d.x0 + Math.sin(this.t * 1.7 + d.p) * .28; if (d.art === 'taxi' && !d.hup && d.z - this.z < 34) { d.hup = 1; this.sag('hupe'); } }
      if (d.weg || d.vorbei) continue; const az = d.z - this.z, ax = Math.abs(d.x - this.x) - d.hb - .27;
      if (Math.abs(az) < d.ht + .2 && ax < 0) {
        if (WEG.dinge[d.art].gut) {
          d.weg = 1; if (d.art === 'doener') this.extra = Math.max(-1.5, this.extra - .9); if (d.art === 'bier') { this.extra = Math.min(1.2, this.extra + .45); this.doppelt = 8; } if (d.art === 'wasser') { if (this.leben < 3) this.leben++; this.extra -= .3; }
          this.sag('gut', { ding: d });
        } else if (!this.schutz) this.treffer(d);
        if (this.ende) return;
      } else if (az < -d.ht - .2) { d.vorbei = 1; if (!WEG.dinge[d.art].gut && ax < .33 && !this.schutz) { this.knapp++; this.m += 5; this.sag('knapp', { n: this.knapp }); } }
    }
    this.dinge = this.dinge.filter(d => d.z > this.z - 9);
    const nr = Math.floor(this.strecke / WEG.viertelLang); if (nr !== this.viertelNr) { this.viertelNr = nr; this.sag('viertel', { nr, name: WEG.viertel[nr % 4], runde: nr % 4 === 0 }); if (nr % 4 === 0) this.m += 100; }
  }
}

// ---------- 3D-Teile ----------
// Alle 3D-Teile: Häuser, Hindernisse, Figuren. Jedes Teil ist EIN Netz mit Farbe, Leuchten und Glanz je Ecke.
const TEILE = (() => {
  const T = THREE, M4 = T.Matrix4, V = (x, y, z) => new T.Vector3(x, y, z);
  let saat = 7; const zuf = () => ((saat = (saat * 16807) % 2147483647) / 2147483647), zw = (a, b) => a + zuf() * (b - a), aus = a => a[Math.floor(zuf() * a.length)];

  // ---------- Schilder: alle Schriften liegen auf einem gemeinsamen Bild ----------
  const blatt = document.createElement('canvas'); blatt.width = blatt.height = 2048; const g = blatt.getContext('2d'); let px = 4, py = 4, ph = 0;
  const platz = (w, h) => { if (px + w > 2044) { px = 4; py += ph + 6; ph = 0; } const r = { x: px, y: py, w, h }; px += w + 6; ph = Math.max(ph, h); return r; };
  const uv = r => [r.x / 2048, 1 - (r.y + r.h) / 2048, (r.x + r.w) / 2048, 1 - r.y / 2048];
  const rund = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  const schrift = (t, x, y, w, px0, fam = 'Siegerschrift') => { let p = px0; do g.font = `400 ${p}px ${fam}, serif`; while (g.measureText(t).width > w && (p -= 2) > 10); g.textAlign = 'center'; g.textBaseline = 'middle'; return [t, x, y]; };
  // Leuchtschrift: Röhre mit hellem Kern
  function neon(t, w, h, farbe, grund = '#0b0614', rand) {
    const r = platz(w, h); g.save(); g.translate(r.x, r.y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); g.fillStyle = grund; g.fillRect(0, 0, w, h);
    const a = schrift(t, w / 2, h / 2 + 2, w - 44, h * .66); g.lineJoin = 'round';
    for (const [b, al] of [[16, .18], [9, .3]]) { g.strokeStyle = farbe; g.globalAlpha = al; g.lineWidth = b; g.strokeText(...a); } g.globalAlpha = 1; g.lineWidth = 4; g.strokeStyle = farbe; g.strokeText(...a); g.fillStyle = '#fff'; g.globalAlpha = .88; g.fillText(...a); g.globalAlpha = 1;
    g.strokeStyle = rand || farbe; g.lineWidth = 6; rund(9, 9, w - 18, h - 18, 16); g.stroke(); g.restore(); return uv(r);
  }
  function hoch(t, farbe, grund) {        // Buchstaben untereinander
    const z = 78, w = 104, h = z * t.length + 30, r = platz(w, h); g.save(); g.translate(r.x, r.y); g.fillStyle = grund; g.fillRect(0, 0, w, h); g.strokeStyle = farbe; g.lineWidth = 6; rund(7, 7, w - 14, h - 14, 14); g.stroke();
    [...t].forEach((c, i) => { const a = schrift(c, w / 2, 17 + z * (i + .5), 84, 68); g.strokeStyle = farbe; g.globalAlpha = .35; g.lineWidth = 12; g.strokeText(...a); g.globalAlpha = 1; g.lineWidth = 4; g.strokeText(...a); g.fillStyle = '#fff'; g.fillText(...a); }); g.restore(); const u = uv(r); u.n = t.length; return u;
  }
  function tafel(t, w, h, grund, tinte, rand) { const r = platz(w, h); g.save(); g.translate(r.x, r.y); g.fillStyle = grund; g.fillRect(0, 0, w, h); if (rand) { g.strokeStyle = rand; g.lineWidth = 7; rund(9, 9, w - 18, h - 18, 12); g.stroke(); } const z = t.split('|'); z.forEach((q, i) => { g.fillStyle = tinte; g.fillText(...schrift(q, w / 2, h * (i + .5) / z.length * .86 + h * .07 + 2, w - 46, h / z.length * .64)); }); g.restore(); return uv(r); }
  let S;
  function schilder() { px = py = 4; ph = 0; g.clearRect(0, 0, 2048, 2048);
    S = {
      hoch: [hoch('KNEIPE', '#ff2f86', '#1a0418'), hoch('PILS', '#ffb020', '#1d0d02'), hoch('BAR', '#25d0ff', '#03121f'), hoch('DÖNER', '#ff4a30', '#1f0503'), hoch('SPÄTI', '#4dff9a', '#03170d'), hoch('KEGELN', '#ffd23d', '#1c1002'), hoch('HOTEL', '#b27bff', '#0e0520')],
      neon: [neon('Zum letzten Bier', 560, 120, '#ffae2b'), neon('Bei Uschi', 400, 120, '#ff3d8f'), neon('Imbiss 24h', 460, 120, '#ff5138'), neon('Karaoke', 400, 120, '#35d3ff'), neon('Cocktails', 420, 120, '#ff58d0'), neon('Späti', 300, 120, '#4dffa0'), neon('Schluckspecht', 520, 120, '#ffd23d')],
      nase: [tafel('Zum|Anker', 210, 160, '#173f2f', '#ffe3a1', '#d8a441'), tafel('Gold.|Hirsch', 210, 160, '#4a1420', '#ffe3a1', '#d8a441'), tafel('Bier|stube', 210, 160, '#1d2f57', '#fff0cf', '#d8a441'), tafel('Alte|Post', 210, 160, '#5a3a10', '#ffe9b8', '#e9bd5a')],
      bude: [tafel('Glühwein', 420, 96, '#a3182b', '#fff1cf', '#ffd45e'), tafel('Bratwurst', 420, 96, '#1f5c3c', '#fff1cf', '#ffd45e'), tafel('Gebrannte Mandeln', 560, 96, '#7a2f12', '#ffe9b8', '#ffd45e'), tafel('Bier vom Fass', 480, 96, '#1f3f7a', '#fff1cf', '#ffd45e')],
      tor: WEG.viertel.map((n, i) => neon(n, 760, 150, ['#ffb648', '#ff3d9a', '#ffd23d', '#5fd0ff'][i], ['#24110a', '#1c0420', '#2a0d0a', '#06182a'][i])),
      heim: neon('Zuhause?', 620, 150, '#5dff9e', '#04190e'), taxi: tafel('TAXI', 200, 80, '#ffe28a', '#1b1204'), bau: tafel('Umleitung', 420, 100, '#ffc21a', '#1b1204', '#1b1204'),
      plakat: (() => { const r = platz(1150, 400); g.save(); g.translate(r.x, r.y); g.fillStyle = '#d9cdb4'; g.fillRect(0, 0, 1150, 400); const p = [['#d2203a', '#fff1cf', 'PROST|Festival'], ['#123f6b', '#ffd45e', 'Vermisst:|Haustür'], ['#f2b632', '#3a1602', 'Kegel|abend'], ['#1f6b4a', '#fff1cf', 'Döner|macht|schöner'], ['#6a1f6e', '#ffd0f0', 'Karaoke|Nacht']];
        p.forEach(([a, b, t], i) => { const x = 10 + i * 228; g.save(); g.translate(x + 110, 200); g.rotate((i % 2 ? 1 : -1) * .02); g.fillStyle = a; g.fillRect(-106, -188, 212, 376); g.strokeStyle = b; g.lineWidth = 4; g.strokeRect(-96, -178, 192, 356); const z = t.split('|'); g.fillStyle = b; z.forEach((q, k) => g.fillText(...schrift(q, 0, -90 + k * 52, 176, 46)));
          g.beginPath(); g.arc(0, 110, 44, 0, 7); g.globalAlpha = .9; g.fill(); g.globalAlpha = 1; g.fillStyle = a; g.fillRect(-16, 86, 32, 46); g.fillRect(16, 94, 12, 28); g.restore(); }); g.restore(); return uv(r); })(),
    };
    const t = new T.CanvasTexture(blatt); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }

  // ---------- Baukasten ----------
  class Bau {
    constructor() { this.t = []; this.s = []; this.m = new M4(); }
    add(geo, farbe, o = {}) {
      let q = geo.index ? geo.toNonIndexed() : geo.clone(); q.applyMatrix4(new M4().compose(V(...(o.p || [0, 0, 0])), new T.Quaternion().setFromEuler(new T.Euler(...(o.r || [0, 0, 0]))), typeof o.s === 'number' ? V(o.s, o.s, o.s) : V(...(o.s || [1, 1, 1])))); q.applyMatrix4(this.m);
      const n = q.attributes.position.count, c = new T.Color(farbe), f = new Float32Array(n * 3), a = new Float32Array(n * 2), c2 = o.oben && new T.Color(o.oben); let y0 = 1e9, y1 = -1e9; if (c2) { q.computeBoundingBox(); y0 = q.boundingBox.min.y; y1 = q.boundingBox.max.y; }
      for (let i = 0; i < n; i++) { const k = c2 ? (q.attributes.position.getY(i) - y0) / (y1 - y0) : 0; f[i * 3] = c2 ? c.r + (c2.r - c.r) * k : c.r; f[i * 3 + 1] = c2 ? c.g + (c2.g - c.g) * k : c.g; f[i * 3 + 2] = c2 ? c.b + (c2.b - c.b) * k : c.b; a[i * 2] = o.glut || 0; a[i * 2 + 1] = o.glanz || 0; }
      q.setAttribute('color', new T.BufferAttribute(f, 3)); q.setAttribute('art', new T.BufferAttribute(a, 2)); q.deleteAttribute('uv'); this.t.push(q); return this;
    }
    kiste(w, h, d, farbe, p, o = {}) { return this.add(new T.BoxGeometry(w, h, d), farbe, { ...o, p }); }
    weich(w, h, d, r, farbe, p, o = {}) { return this.add(new T.RoundedBoxGeometry(w, h, d, r > .1 ? 3 : r > .045 ? 2 : 1, r), farbe, { ...o, p }); }
    rohr(r0, r1, h, farbe, p, o = {}) { return this.add(new T.CylinderGeometry(r1, r0, h, o.n || 16, 1, !!o.offen), farbe, { ...o, p }); }
    kugel(r, farbe, p, o = {}) { return this.add(new T.SphereGeometry(r, o.n || 20, o.n2 || 14), farbe, { ...o, p }); }
    kapsel(r, l, farbe, p, o = {}) { return this.add(new T.CapsuleGeometry(r, l, 6, 14), farbe, { ...o, p }); }
    ring(r, d, farbe, p, o = {}) { return this.add(new T.TorusGeometry(r, d, 8, o.n || 24), farbe, { ...o, p }); }
    stab(a, b, r, farbe, o = {}) { const A = V(...a), B = V(...b), d = B.clone().sub(A), q = new T.CylinderGeometry(r, r, d.length(), o.n || 8); q.applyMatrix4(new M4().compose(A.clone().add(B).multiplyScalar(.5), new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1))); return this.add(q, farbe, o); }
    dreh(punkte, farbe, p, o = {}) { return this.add(new T.LatheGeometry(punkte.map(q => new T.Vector2(...q)), o.n || 24), farbe, { ...o, p }); }
    // Schild aus dem gemeinsamen Bild, doppelt = auch von hinten lesbar
    schild(u, w, h, p, r = [0, 0, 0], doppelt) {
      for (const k of doppelt ? [0, 1] : [0]) { const q = new T.PlaneGeometry(w, h), a = q.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) ? u[2] : u[0], a.getY(i) ? u[3] : u[1]); if (k) q.rotateY(Math.PI); q.translate(0, 0, k ? -(doppelt) : doppelt || 0); q.applyMatrix4(new M4().compose(V(...p), new T.Quaternion().setFromEuler(new T.Euler(...r)), V(1, 1, 1))); q.applyMatrix4(this.m); this.s.push(q); } return this;
    }
    fertig() { const o = { geo: this.t.length ? T.mergeGeometries(this.t) : null, schild: this.s.length ? T.mergeGeometries(this.s) : null }; if (o.geo) o.geo.computeBoundingSphere(); return o; }
  }
  const LICHT = ['#ffb04a', '#ffc46a', '#ff9838', '#ffd58a'];

  // ---------- Häuser (Vorderseite zeigt nach +z, Breite auf x) ----------
  function fenster(b, x, y, z, w, h, o = {}) {
    const an = o.an ?? zuf() < .55, l = o.licht || aus(LICHT), ra = o.rahmen || '#e9dcc4';
    b.kiste(w + .16, h + .16, .1, ra, [x, y, z + .02]); b.kiste(w, h, .06, an ? l : '#1a2238', [x, y, z + .06], an ? { glut: o.glut || 1.5, oben: '#fff0b8' } : { glanz: 1 });
    if (an && zuf() < .5) { for (const s of [-1, 1]) b.kiste(w * .24, h, .03, aus(['#c2502e', '#a83a5a', '#d08a3a']), [x + s * w * .38, y, z + .1], { glut: .4 }); } if (an && zuf() < .18) { b.kugel(.13, '#2a1210', [x + .08, y - .02, z + .09], { s: [1, 1.1, .2] }); b.kiste(.42, .3, .03, '#2a1210', [x + .08, y - h / 2 + .15, z + .1]); }
    b.kiste(.05, h, .05, ra, [x, y, z + .11]); b.kiste(w, .05, .05, ra, [x, y + h * .14, z + .11]); b.kiste(w + .3, .07, .2, ra, [x, y - h / 2 - .1, z + .08]);
    if (o.laden) for (const s of [-1, 1]) { b.kiste(w * .42, h + .1, .06, o.laden, [x + s * (w * .5 + .3), y, z + .05]); for (let i = -2; i < 3; i++) b.kiste(w * .32, .04, .03, '#1c1a22', [x + s * (w * .5 + .3), y + i * h * .17, z + .09]); }
    if (o.blumen) { b.kiste(w + .1, .17, .2, '#6b3a1c', [x, y - h / 2 - .08, z + .22]); for (let i = 0; i < 6; i++) b.kugel(.1, i % 2 ? aus(['#ff4f6e', '#ff7fa8', '#ffcf4a']) : '#2f7a3c', [x - w / 2 + i * w / 5, y - h / 2 + .06 + zuf() * .05, z + .25], { n: 7, n2: 5 }); }
  }
  function giebel(b, w, h, d, y, farbe, dach, ueber = .35) {
    const s = new T.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath(); b.add(new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }), farbe, { p: [0, y, -d] });
    const l = Math.hypot(w / 2 + ueber, h * (1 + ueber / (w / 2))), wi = Math.atan2(h, w / 2);
    for (const k of [-1, 1]) { const mx = k * (w / 2 + ueber) / 2, my = y + h - (h * (1 + ueber / (w / 2))) / 2 + .08; b.kiste(l, .16, d + .7, dach, [mx, my, -d / 2], { r: [0, 0, -k * wi] }); for (let i = 1; i < 8; i++) { const q = i / 8; b.kiste(.05, .06, d + .72, '#2a1512', [k * q * (w / 2 + ueber), y + h + .19 - q * h * (1 + ueber / (w / 2)), -d / 2], { r: [0, 0, -k * wi] }); } }
  }
  function laterneWand(b, x, y, z) { b.stab([x, y + .25, z], [x, y + .25, z + .4], .025, '#15131a'); b.weich(.2, .28, .2, .04, '#ffc36a', [x, y, z + .4], { glut: 3 }); b.add(new T.ConeGeometry(.19, .16, 4), '#15131a', { p: [x, y + .21, z + .4], r: [0, .785, 0] }); }
  function fachwerk(nr) {
    const b = new Bau(), w = zw(5.6, 7.4), d = 6, st = 2 + (zuf() < .6), eh = 2.9, sh = 2.35, putz = aus(['#e8d3a4', '#dfa977', '#e2c3b0', '#c9d3b6', '#d98f6a', '#efe3c6']), holz = aus(['#3b2012', '#4a2a16', '#2c1a14']), laden = aus(['#2f6b4f', '#8c2f2a', '#2f4f7a']), dach = aus(['#7a2c1e', '#5e2620', '#8a3b22']);
    b.kiste(w, eh, d, '#8b7a6c', [0, eh / 2, -d / 2]); b.kiste(w + .1, .5, d, '#5b5058', [0, .25, -d / 2 + .05]);
    for (let i = 0; i < 9; i++) b.kiste(zw(.4, .8), zw(.2, .32), .06, aus(['#9a8878', '#7a6a62', '#a89684']), [zw(-w / 2 + .5, w / 2 - .5), zw(.7, 2.7), .01]);
    const tx = aus([-1, 1]) * w * .22; b.weich(1.35, 2.3, .2, .1, '#4a3a34', [tx, 1.15, .02]); b.weich(1.05, 2.05, .16, .06, aus(['#1f4a3a', '#6b1f22', '#27406b']), [tx, 1.04, .1]); b.kiste(.5, .5, .05, '#ffb85a', [tx, 1.55, .18], { glut: 1.8 }); b.kugel(.05, '#e0b050', [tx + .36, 1, .22], { glanz: 1 });
    fenster(b, -tx, 1.55, 0, 1.5, 1.2, { an: true, laden: zuf() < .5 && laden }); laterneWand(b, tx + .95, 2.15, 0);
    for (let s = 0; s < st; s++) {
      const y = eh + s * sh, v = .22 * (s + 1); b.kiste(w, sh, d, putz, [0, y + sh / 2, -d / 2 + v]); for (const yy of [.09, sh - .09]) b.kiste(w + .06, .2, .12, holz, [0, y + yy, v + .03]); for (let i = 0; i < 9; i++) b.kiste(.16, .16, .24, holz, [-w / 2 + .2 + i * (w - .4) / 8, y - .05, v]);
      const n = 3; for (let i = 0; i <= n; i++) b.kiste(.17, sh, .1, holz, [-w / 2 + .09 + i * (w - .18) / n, y + sh / 2, v + .03]);
      for (let i = 0; i < n; i++) { const x = -w / 2 + (i + .5) * w / n, fe = i !== 1 || s % 2 === 0; if (fe) fenster(b, x, y + sh * .52, v, w / n * .46, 1.15, { blumen: zuf() < .55, rahmen: '#f0e6d0' }); else for (const k of [-1, 1]) b.stab([x - k * w / n * .42, y + .15, v + .06], [x + k * w / n * .42, y + sh - .15, v + .06], .075, holz, { n: 4 }); }
      for (const k of [-1, 1]) { b.stab([k * (w / 2 - .1), y + .9, v + .06], [k * (w / 2 - w / n * .3), y + .1, v + .06], .07, holz, { n: 4 }); for (const zz of [1.5, 3]) b.kiste(.08, sh, .17, holz, [k * w / 2, y + sh / 2, v - zz]); b.kiste(.08, .2, d, holz, [k * w / 2, y + .1, v - d / 2]); }
    }
    const y = eh + st * sh, v = .22 * st; b.m.makeTranslation(0, 0, v); giebel(b, w, 2.9, d, y, putz, dach); for (const k of [-1, 1]) b.stab([k * w * .45, y + .1, .05], [0, y + 2.75, .05], .09, holz, { n: 4 }); b.kiste(.16, 2.5, .1, holz, [0, y + 1.2, .03]); b.kiste(w * .5, .16, .1, holz, [0, y + 1.35, .03]); fenster(b, 0, y + .75, .04, .7, .85, { an: nr % 2 === 0 });
    b.kiste(.6, 1.5, .6, '#6a3a30', [w * .24, y + 2.3, -d * .6]); b.kiste(.75, .14, .75, '#3a2420', [w * .24, y + 3.05, -d * .6]); b.m.identity();
    // Nasenschild quer zur Straße, damit man es beim Laufen liest
    if (nr % 3 !== 1) { const sx = -tx * 1.9, sy = 3.1; b.stab([sx, sy + .75, 0], [sx, sy + .75, 1.5], .035, '#17141c'); b.ring(.16, .02, '#d8a441', [sx, sy + .55, 1.3], { glanz: 1 }); b.kiste(.1, .92, 1.22, '#2a1c12', [sx, sy + .1, .85]); b.schild(S.nase[nr % 4], 1.12, .82, [sx, sy + .1, .85], [0, Math.PI / 2, 0], .065); }
    return { ...b.fertig(), w: w + .15 };
  }
  function neonhaus(nr) {
    const b = new Bau(), w = zw(6.2, 8.4), d = 7, st = 2 + Math.floor(zuf() * 3), eh = 3.5, sh = 2.7, wand = aus(['#3d2a52', '#5a2c3c', '#2c3a5e', '#6a3a34', '#34304a']), sims = aus(['#8a7aa0', '#b08a7a', '#6f7fa8']), H = eh + st * sh;
    b.kiste(w, H, d, wand, [0, H / 2, -d / 2]); for (let s = 0; s <= st; s++) b.kiste(w + .16, .18, .25, sims, [0, eh + s * sh, .05]); b.kiste(w + .4, .35, .6, sims, [0, H + .1, .05]); for (let i = 0; i < 9; i++) b.kiste(.2, .25, .3, sims, [-w / 2 + .3 + i * (w - .6) / 8, H - .2, .2]);
    for (const k of [-1, 1]) for (let y = eh + .3; y < H; y += .62) b.kiste(.5, .32, .1, sims, [k * (w / 2 - .25), y, .02]);
    const n = 3, lf = aus([['#ffb04a'], ['#ff6ab0', '#ffb04a'], ['#6ad0ff', '#ffb04a']]); for (let s = 0; s < st; s++) for (let i = 0; i < n; i++) fenster(b, -w / 2 + (i + .5) * w / n, eh + s * sh + 1.35, 0, w / n * .5, 1.55, { licht: aus(lf), rahmen: sims, an: zuf() < .6 });
    // Schaufenster mit Flaschen und Gästen
    const wl = aus(['#ff9a3c', '#ff5f9e', '#4ac8ff', '#ffbf4a']), sx = -w * .12, sw = w * .6; b.kiste(sw + .3, 2.5, .16, '#120d18', [sx, 1.55, .04]); b.kiste(sw, 2.2, .06, wl, [sx, 1.6, .11], { glut: 1.5, oben: '#ffe6b0' });
    for (const y of [1.25, 2]) { b.kiste(sw, .06, .12, '#3a1c12', [sx, y, .18]); for (let x = -sw / 2 + .2; x < sw / 2 - .1; x += zw(.17, .3)) { const c = aus(['#2fae5a', '#c4552a', '#3a6fd8', '#ffcf4a', '#b02a50']); b.rohr(.055, .055, .3, c, [sx + x, y + .18, .2], { n: 6, glut: .7 }); b.rohr(.02, .02, .14, c, [sx + x, y + .38, .2], { n: 5, glut: .7 }); } }
    for (let i = 0; i < 3; i++) { const x = sx - sw / 2 + .5 + i * sw / 3 + zuf() * .4; b.kugel(.15, '#1c0d18', [x, 1.35, .24], { s: [1, 1.1, .4], n: 10, n2: 8 }); b.weich(.46, .75, .1, .05, '#1c0d18', [x, .8, .24]); }
    const tx = w / 2 - .85; b.kiste(1.2, 2.6, .2, '#120d18', [tx, 1.3, .03]); b.weich(.95, 2.35, .14, .05, aus(['#a3182b', '#1d5a6b', '#6b2a7a']), [tx, 1.2, .1]); b.add(new T.CircleGeometry(.22, 20), '#ffe0a0', { p: [tx, 1.7, .18], glut: 2 });
    const mf = aus([['#d2203a', '#fff1dc'], ['#18656b', '#fff1dc'], ['#2b2b66', '#ffd45e']]); for (let i = 0; i < 9; i++) b.kiste((sw + .5) / 9, .07, 1.25, mf[i % 2], [sx - (sw + .5) / 2 + (i + .5) * (sw + .5) / 9, 2.95, .6], { r: [.42, 0, 0] });
    for (let i = 0; i < 9; i++) b.add(new T.CylinderGeometry((sw + .5) / 18, (sw + .5) / 18, .06, 10), mf[i % 2], { p: [sx - (sw + .5) / 2 + (i + .5) * (sw + .5) / 9, 2.68, 1.17], r: [Math.PI / 2, 0, 0] });
    b.schild(S.neon[nr % S.neon.length], Math.min(w * .72, 4.6), 1.0, [sx * .5, eh + .35, .26]);
    const u = S.hoch[nr % S.hoch.length], hh = .52 * u.n + .2, hw = .72, hy = eh + .7 + hh / 2, hx = nr % 2 ? w * .42 : -w * .42; b.kiste(.24, hh + .1, hw + .1, '#0c0812', [hx, hy, .75]); for (const k of [-1, 1]) b.stab([hx, hy + k * hh * .36, 0], [hx, hy + k * hh * .36, .5], .035, '#15131a'); b.schild(u, hw, hh, [hx, hy, .75], [0, Math.PI / 2, 0], .135);
    const nf = aus(['#ff2f86', '#25d0ff', '#ffb020', '#9b5cff']); b.kiste(w, .07, .07, nf, [0, H - .5, .16], { glut: 2.2 }); for (const k of [-1, 1]) b.kiste(.07, H - eh - .7, .07, nf, [k * w * .495, (H + eh) / 2 - .2, .16], { glut: 2.2 });
    if (nr % 2) { b.rohr(.5, .5, 1.1, '#6a5a58', [w * .2, H + 1.2, -2]); b.add(new T.ConeGeometry(.6, .5, 14), '#3a3036', { p: [w * .2, H + 2, -2] }); for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.stab([w * .2 + a * .35, H, -2 + c * .35], [w * .2 + a * .35, H + .8, -2 + c * .35], .04, '#2a2228'); }
    return { ...b.fertig(), w: w + .1 };
  }
  function bude(nr) {
    const b = new Bau(), w = 4.2, holz = aus(['#7a4524', '#8a5230', '#6a3a20']), f = aus([['#c21f35', '#fff1dc'], ['#1f6b4a', '#fff1dc'], ['#e09a1f', '#fff1dc'], ['#27508c', '#fff1dc']]);
    for (let i = 0; i < 9; i++) b.kiste(w / 9 - .02, 1.1, .1, i % 2 ? holz : '#8f5a34', [-w / 2 + (i + .5) * w / 9, .55, 0]); b.kiste(w + .3, .1, .65, '#a86f42', [0, 1.14, .1]); b.kiste(w, 2.9, .1, '#5a3018', [0, 1.45, -2.2]); b.kiste(w - .2, 1.6, .05, '#ffab45', [0, 1.95, -2.1], { glut: 1.25, oben: '#ffe2a0' });
    for (const k of [-1, 1]) { b.kiste(.1, 2.9, 2.2, holz, [k * w / 2, 1.45, -1.1]); b.kiste(.14, 2.8, .14, '#5a3018', [k * w / 2, 1.4, .1]); }
    for (let i = 0; i < 10; i++) b.kiste((w + .8) / 10, .1, 3.5, f[i % 2], [-(w + .8) / 2 + (i + .5) * (w + .8) / 10, 3.2, -.75], { r: [.3, 0, 0] }); for (let i = 0; i < 10; i++) b.add(new T.CylinderGeometry((w + .8) / 20, (w + .8) / 20, .07, 10), f[i % 2], { p: [-(w + .8) / 2 + (i + .5) * (w + .8) / 10, 2.68, .94], r: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 11; i++) b.kugel(.075, aus(['#ffd070', '#ffb040', '#ff7a5a']), [-w / 2 - .3 + i * (w + .6) / 10, 2.5 - Math.sin(i / 10 * Math.PI * 3) ** 2 * .1, 1.02], { glut: 4, n: 8, n2: 6 });
    for (let i = 0; i < 7; i++) { const x = -w / 2 + .4 + i * .56; if (nr % 2) { b.rohr(.1, .12, .24, '#ffb52e', [x, 1.31, .2], { glut: .6, glanz: 1, n: 10 }); b.kugel(.13, '#fff6e0', [x, 1.45, .2], { s: [1, .5, 1], n: 10, n2: 6 }); } else b.kugel(.15, aus(['#c4622a', '#8a3a1c', '#e0a040', '#d8482e']), [x, 1.27, .15], { s: [1, .7, 1], n: 10, n2: 7 }); }
    b.kugel(.19, '#e8b48e', [.6, 1.95, -.9]); b.weich(.55, .8, .35, .14, '#f4efe6', [.6, 1.4, -.9]); b.kugel(.2, '#c21f35', [.6, 2.05, -.9], { s: [1, .75, 1] }); b.schild(S.bude[nr % 4], w * .86, .62, [0, 3.35, 1.02], [-.1, 0, 0]);
    return { ...b.fertig(), w: w + zw(1, 1.8) };
  }
  function stadthaus() {        // steht auf dem Marktplatz hinter den Buden
    const b = new Bau(), w = zw(6, 8), H = zw(8, 11), d = 5, c = aus(['#c77f5a', '#b8a06a', '#8a9ab0', '#c9a3a0', '#a8b08a']); b.kiste(w, H, d, c, [0, H / 2, -d / 2]); for (let s = 0; s < 3; s++) for (let i = 0; i < 3; i++) fenster(b, -w / 2 + (i + .5) * w / 3, H * (.28 + s * .27), 0, w / 3 * .42, 1.4, { an: zuf() < .7 });
    for (let i = 0; i < 5; i++) { const q = 1 - i / 5; b.kiste(w * q, .75, .6, c, [0, H + .37 + i * .75, -.3]); b.kiste(w * q + .2, .12, .75, '#efe3cc', [0, H + .78 + i * .75, -.3]); } return { ...b.fertig(), w: w + .1 };
  }
  function baum(b, x, z, h = 1) { b.stab([x, 0, z], [x + .1, 1.9 * h, z], .13 * h, '#4a3020'); for (const [a, c, e, r] of [[0, 2.7, 0, 1], [.65, 2.3, .2, .7], [-.6, 2.4, -.1, .75], [.1, 3.4, .1, .7], [-.2, 2.2, .6, .6]]) b.kugel(r * h * .95, aus(['#2f6b4a', '#38784a', '#285a44']), [x + a * h, c * h, z + e * h], { n: 12, n2: 9 }); }
  function vorstadt(nr) {
    const b = new Bau(), w = zw(6.4, 7.6), d = 6, H = 3.1, tief = -3.2, putz = aus(['#e6dcc8', '#b9cbd6', '#e5c3a0', '#cfd8b8', '#e0b0a4']), dach = aus(['#3a3f56', '#6a2e26', '#4a3a44']);
    b.m.makeTranslation(-.4, 0, tief); b.kiste(w, H, d, putz, [0, H / 2, -d / 2]); giebel(b, w, 2.7, d, H, putz, dach, .5); const tx = nr % 2 ? 1.6 : -1.6; b.weich(1.1, 2.2, .14, .05, aus(['#8a2230', '#2f5f4a', '#2b4a80']), [tx, 1.1, .05]); b.kiste(.35, .8, .04, '#ffca70', [tx, 1.5, .14], { glut: 1.6 }); b.kiste(1.9, .12, 1.1, dach, [tx, 2.55, .5], { r: [.2, 0, 0] }); b.kiste(1.7, .16, .9, '#8a8078', [tx, .08, .5]);
    fenster(b, -tx, 1.6, 0, 1.9, 1.3, { an: true, licht: nr % 3 ? undefined : '#5fa8ff', laden: aus(['#3a5a8a', '#6a8a5a', '#8a4a3a']) }); for (const k of [-1, 1]) fenster(b, k * 1.05, H + .85, 0, .85, 1, { an: zuf() < .5 }); laterneWand(b, tx + .85, 1.9, 0); b.m.identity();
    b.kiste(w + .9, .04, 3.1, '#2a5a38', [0, .02, tief / 2]); b.kiste(1.1, .05, 3.1, '#8f8880', [tx - .4, .04, tief / 2]);
    if (nr % 2) { for (let x = -w / 2 - .4; x < w / 2 + .5; x += .26) if (Math.abs(x - tx + .4) > .65) { b.weich(.13, .95, .05, .02, '#eef0ee', [x, .5, 0]); } for (const s of [-1, 1]) { const a = s < 0 ? -w / 2 - .4 : tx + .25, e = s < 0 ? tx - 1.05 : w / 2 + .4; if (e > a) for (const y of [.3, .7]) b.kiste(e - a, .07, .04, '#d8dcd8', [(a + e) / 2, y, -.05]); } }
    else for (let x = -w / 2; x < w / 2 + .3; x += .55) if (Math.abs(x - tx + .4) > .75) b.weich(.66, 1.05, .6, .2, aus(['#2f6e42', '#2a6240', '#35784a']), [x, .5, -.1]);
    baum(b, -tx * 1.45, -1.7, zw(.8, 1.1)); b.stab([tx + .55, 0, .05], [tx + .55, 1.05, .05], .03, '#555'); b.weich(.3, .25, .42, .08, '#ffc81f', [tx + .55, 1.12, .05]);
    const gz = (x, z) => { b.add(new T.ConeGeometry(.13, .34, 12), '#e0283a', { p: [x, .62, z] }); b.kugel(.11, '#e8b48e', [x, .43, z], { n: 10, n2: 8 }); b.kugel(.12, '#f4f0ea', [x, .36, z + .05], { s: [.9, 1, .7], n: 10, n2: 8 }); b.weich(.24, .3, .2, .08, aus(['#2b5aa8', '#2f8a4a']), [x, .2, z]); }; gz(tx - 1.25, -.7); if (nr % 3 === 0) gz(tx + .55, -.9);
    return { ...b.fertig(), w: w + 1 };
  }

  // ---------- Straße ----------
  function strassenlampe() { const b = new Bau(); b.rohr(.14, .09, .5, '#191722', [0, .25, 0]); b.rohr(.055, .045, 3.1, '#191722', [0, 1.9, 0]); b.ring(.09, .03, '#2a2636', [0, 1.2, 0], { r: [Math.PI / 2, 0, 0] }); b.ring(.08, .03, '#2a2636', [0, 3.2, 0], { r: [Math.PI / 2, 0, 0] }); b.dreh([[0, 0], [.12, 0], [.22, .42], [0, .42]], '#ffbe62', [0, 3.5, 0], { n: 6, glut: 3.4 }); b.add(new T.ConeGeometry(.3, .24, 6), '#191722', { p: [0, 4.04, 0] }); b.kugel(.05, '#191722', [0, 4.2, 0]); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; b.stab([Math.sin(a) * .125, 3.5, Math.cos(a) * .125], [Math.sin(a) * .225, 3.93, Math.cos(a) * .225], .014, '#191722', { n: 4 }); } return b.fertig(); }
  const KETTE = ['#ffd070', '#ff6a5a', '#6ad8ff', '#8aff9a', '#ff8ad8'];
  function kette(bunt) { const b = new Bau(), pt = k => [(k - .5) * 12.6, 5.6 - Math.sin(k * Math.PI) * 1.05, 0]; for (let i = 0; i < 14; i++) b.stab(pt(i / 14), pt((i + 1) / 14), .018, '#120d18', { n: 4 }); for (let i = 1; i < 21; i++) { const q = pt(i / 21); b.kugel(.095, bunt ? KETTE[i % 5] : '#ffc96a', [q[0], q[1] - .14, 0], { glut: 4, n: 8, n2: 6 }); } return b.fertig(); }
  function wimpel() { const b = new Bau(), pt = k => [(k - .5) * 12.6, 5.9 - Math.sin(k * Math.PI) * .9, 0]; for (let i = 0; i < 14; i++) b.stab(pt(i / 14), pt((i + 1) / 14), .015, '#d8d0c0', { n: 4 }); for (let i = 1; i < 20; i++) { const q = pt(i / 20); b.add(new T.ConeGeometry(.2, .42, 3), ['#e0283a', '#fff1dc', '#f2b632', '#2b6fd0'][i % 4], { p: [q[0], q[1] - .24, 0], r: [Math.PI, Math.PI / 6, 0], s: [1, 1, .12] }); } return b.fertig(); }
  function tor(nr) { const b = new Bau(), f = ['#ffb648', '#ff3d9a', '#ffd23d', '#5fd0ff'][nr % 4]; for (const k of [-1, 1]) { b.weich(.5, 5.6, .5, .08, '#2a2334', [k * 5, 2.8, 0]); b.weich(.8, .5, .8, .1, '#4a4058', [k * 5, .25, 0]); for (let y = .9; y < 5.4; y += .45) b.kugel(.075, f, [k * 5, y, .29], { glut: 4, n: 8, n2: 6 }); } b.weich(10.6, 1.7, .36, .1, '#1a1424', [0, 5.9, 0]); for (let i = 0; i < 25; i++) for (const y of [5.13, 6.67]) b.kugel(.07, i % 2 ? f : '#fff0c0', [-5.1 + i * 10.2 / 24, y, .2], { glut: 4, n: 8, n2: 6 }); b.schild(S.tor[nr % 4], 6.9, 1.36, [0, 5.9, .2]); return b.fertig(); }

  // ---------- Hindernisse ----------
  const H = {
    laterne() { const b = new Bau(), e = '#23363a'; b.dreh([[0, 0], [.2, 0], [.2, .12], [.13, .2], [.11, .5], [.075, .6], [.06, 2.5], [.085, 2.56], [.05, 2.62], [0, 2.62]], e, [0, 0, 0], { glanz: .7, n: 16 }); b.stab([-.34, 2.35, 0], [.34, 2.35, 0], .025, e); b.dreh([[0, 0], [.13, 0], [.24, .48], [0, .48]], '#ffc060', [0, 2.62, 0], { n: 6, glut: 3.6 }); b.add(new T.ConeGeometry(.33, .28, 6), e, { p: [0, 3.22, 0] }); b.kugel(.06, e, [0, 3.4, 0]); b.ring(.15, .03, '#e9edf0', [0, .9, 0], { r: [Math.PI / 2, 0, 0], s: [.55, .55, 1.6] }); b.ring(.15, .03, '#e0283a', [0, 1.05, 0], { r: [Math.PI / 2, 0, 0], s: [.52, .52, 1.6] }); return b.fertig(); },
    tonne(v) { const b = new Bau(), [k, d] = [['#3a4048', '#4b535d'], ['#3a4048', '#ffc81f'], ['#3a4048', '#2b7ae0'], ['#3a4048', '#a8683a']][v % 4]; const q = new T.RoundedBoxGeometry(.62, .9, .62, 3, .06), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const f = .8 + .2 * (p.getY(i) + .45) / .9; p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); } q.computeVertexNormals(); b.add(q, k, { p: [0, .55, 0], glanz: .55 }); b.weich(.68, .1, .7, .045, d, [0, 1.03, .01], { glanz: .7 }); b.weich(.5, .07, .48, .035, d, [0, 1.09, .02], { glanz: .7 }); b.stab([-.24, 1, .4], [.24, 1, .4], .03, d, { glanz: .6 }); for (const s of [-1, 1]) { b.rohr(.11, .11, .07, '#15171b', [s * .27, .11, .22], { r: [0, 0, Math.PI / 2] }); b.kiste(.05, .5, .03, '#2f343b', [s * .15, .5, .285]); } b.weich(.26, .2, .02, .005, '#f0ead8', [0, .72, .305]); return b.fertig(); },
    roller(v) { const b = new Bau(), f = ['#3dff9e', '#ff5ec4', '#ffb020'][v % 3]; b.weich(.2, .07, .95, .03, '#1d2026', [0, .17, .05], { glanz: .6 }); b.weich(.17, .02, .7, .01, f, [0, .212, .08], { glut: .5 }); for (const z of [-.52, .55]) { b.ring(.1, .045, '#111317', [0, .14, z], { r: [0, Math.PI / 2, 0], n: 18 }); b.rohr(.06, .06, .07, f, [0, .14, z], { r: [0, 0, Math.PI / 2], glut: .5 }); } b.stab([0, .2, -.46], [0, 1.12, -.36], .035, f, { glut: .45, glanz: .8 }); b.stab([-.28, 1.12, -.35], [.28, 1.12, -.35], .025, '#1d2026'); for (const s of [-1, 1]) b.stab([s * .18, 1.12, -.35], [s * .31, 1.12, -.35], .035, '#111317'); b.kugel(.05, '#ff3030', [0, .24, .62], { glut: 4, n: 8, n2: 6 }); b.kugel(.055, '#f4faff', [0, 1.02, -.42], { glut: 3, n: 8, n2: 6 }); b.stab([0, .17, .1], [.16, .02, .2], .015, '#888'); b.m.identity(); return b.fertig(); },
    huetchen() { const b = new Bau(); b.weich(.52, .06, .52, .02, '#22242a', [0, .03, 0]); const q = k => .2 - .165 * k; for (const [a, e, c] of [[0, .3, '#ff5a1a'], [.3, .5, '#fff6ea'], [.5, .68, '#ff5a1a'], [.68, .85, '#fff6ea'], [.85, 1, '#ff5a1a']]) b.add(new T.CylinderGeometry(q(e), q(a), (e - a) * .68, 20), c, { p: [0, .06 + (a + e) / 2 * .68, 0], glut: .22 }); return b.fertig(); },
    bake() { const b = new Bau(); for (const s of [-1, 1]) { b.stab([s * .44, 0, -.16], [s * .44, 1.02, 0], .03, '#c9ced4'); b.stab([s * .44, 0, .2], [s * .44, 1.02, 0], .03, '#c9ced4'); b.kugel(.095, '#ffb020', [s * .44, 1.14, 0], { glut: 5, n: 12, n2: 8 }); b.rohr(.07, .07, .05, '#22242a', [s * .44, 1.05, 0]); } for (const y of [.86, .44]) { b.weich(1.16, .27, .05, .02, '#fff6ea', [0, y, .05], { glut: .18 }); for (let i = -2; i < 3; i++) { const s = new T.Shape(); s.moveTo(-.09, -.13); s.lineTo(.03, -.13); s.lineTo(.13, .13); s.lineTo(.01, .13); b.add(new T.ExtrudeGeometry(s, { depth: .01, bevelEnabled: false }), '#e0203a', { p: [i * .235 - .02, y, .074], glut: .25 }); } } return b.fertig(); },
    saeule() { const b = new Bau(); b.rohr(.72, .72, .3, '#3f4a4a', [0, .15, 0], { n: 28 }); b.rohr(.64, .64, 2.2, '#b9ad94', [0, 1.4, 0], { n: 28 }); b.rohr(.74, .74, .16, '#2f5a52', [0, 2.55, 0], { n: 28 }); b.add(new T.SphereGeometry(.7, 28, 10, 0, 7, 0, Math.PI / 2), '#3a7a6c', { p: [0, 2.62, 0], s: [1, .62, 1], glanz: .5 }); b.kugel(.1, '#e0b050', [0, 3.1, 0], { glanz: 1 }); b.ring(.7, .03, '#ffc96a', [0, 2.45, 0], { r: [Math.PI / 2, 0, 0], glut: 3, n: 32 }); const q = new T.CylinderGeometry(.655, .655, 2, 28, 1, true), a = q.attributes.uv, u = S.plakat; for (let i = 0; i < a.count; i++) a.setXY(i, u[0] + (u[2] - u[0]) * a.getX(i), a.getY(i) ? u[3] : u[1]); q.translate(0, 1.38, 0); q.rotateY(1.9); b.s.push(q.index ? q : q); return b.fertig(); },
    taxi() {
      const b = new Bau(), f = '#efe2bd'; b.weich(1.86, .62, 4.2, .2, f, [0, .62, 0], { glanz: .85 }); const q = new T.RoundedBoxGeometry(1.62, .66, 2.3, 4, .2), p = q.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * .84); p.setZ(i, p.getZ(i) * .74); } q.computeVertexNormals(); b.add(q, '#141b2b', { p: [0, 1.15, -.1], glanz: 1 }); b.weich(1.3, .08, 1.55, .04, f, [0, 1.47, -.1], { glanz: .85 });
      for (const s of [-1, 1]) { for (const z of [-1.3, 1.3]) { b.rohr(.34, .34, .24, '#14151a', [s * .86, .34, z], { r: [0, 0, Math.PI / 2], n: 20 }); b.rohr(.18, .18, .26, '#c9ced4', [s * .87, .34, z], { r: [0, 0, Math.PI / 2], n: 12, glanz: 1 }); } b.weich(.42, .2, .1, .05, '#fff4d8', [s * .64, .68, 2.08], { glut: 9 }); b.weich(.4, .14, .1, .04, '#ff2a2a', [s * .66, .72, -2.08], { glut: 2 }); b.weich(.12, .12, .2, .04, f, [s * 1, 1.02, .75]); } b.weich(.8, .2, .1, .05, '#20242e', [0, .55, 2.1], { glanz: 1 }); b.weich(.5, .12, .04, .01, '#f4f6f8', [0, .36, 2.12], { glut: .5 }); b.weich(.62, .24, .22, .06, '#ffd76a', [0, 1.63, -.1], { glut: 1.3 }); b.schild(S.taxi, .54, .2, [0, 1.63, .02]); return b.fertig();
    },
    doener() { const b = new Bau(); b.m.makeRotationZ(.25); const s = new T.Shape(); s.absarc(0, 0, .42, .15, Math.PI - .15); s.lineTo(0, -.12); b.add(new T.ExtrudeGeometry(s, { depth: .12, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 3, curveSegments: 20 }), '#e8a85a', { p: [0, -.1, .1], glut: .12 }); b.add(new T.ExtrudeGeometry(s, { depth: .1, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 3, curveSegments: 20 }), '#d8914a', { p: [0, -.1, -.24], glut: .12 }); for (let i = 0; i < 26; i++) { const a = .25 + i / 25 * (Math.PI - .5), r = .4 + (i % 3) * .04; b.weich(.16, .09, .16, .03, ['#8a4a24', '#4fae3a', '#e0402e', '#a85a2c', '#fff4e4', '#b0487a'][i % 6], [Math.cos(a) * r, Math.sin(a) * r - .08, 0], { r: [i, i * 2, i * .7], glut: .2 }); } b.add(new T.ConeGeometry(.33, .5, 4), '#f4f0ea', { p: [0, -.24, 0], r: [Math.PI, .785, 0], s: [1.25, 1, .8], glut: .1 }); return b.fertig(); },
    wasser() { const b = new Bau(); b.dreh([[0, -.42], [.17, -.42], [.19, -.38], [.19, .1], [.17, .2], [.075, .34], [.07, .46], [0, .46]], '#7fd4ff', [0, 0, 0], { glut: .55, glanz: 1 }); b.rohr(.085, .085, .1, '#2b6fd8', [0, .49, 0], { glut: .3 }); b.rohr(.196, .196, .24, '#f4fbff', [0, -.08, 0], { glut: .4, n: 24 }); b.rohr(.199, .199, .07, '#2b8fe8', [0, -.08, 0], { glut: .5, n: 24 }); return b.fertig(); },
    bier() { const b = new Bau(); b.dreh([[0, -.36], [.24, -.36], [.25, -.32], [.25, .26], [0, .26]], '#ffa51f', [0, 0, 0], { glut: .8, glanz: 1, oben: '#ffd04a' }); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5; b.kapsel(.045, .4, '#ffc85a', [Math.sin(a) * .245, -.05, Math.cos(a) * .245], { glut: .6, glanz: 1 }); } for (let i = 0; i < 9; i++) { const a = i * .7; b.kugel(.12, '#fff8e8', [Math.sin(a) * .15, .31 + (i % 2) * .03, Math.cos(a) * .15], { glut: .35, n: 12, n2: 9 }); } b.kugel(.17, '#fff8e8', [0, .38, 0], { glut: .35 }); b.add(new T.TorusGeometry(.17, .045, 10, 18, Math.PI), '#ffd890', { p: [.25, -.04, 0], r: [0, 0, -Math.PI / 2], glut: .4, glanz: 1 }); return b.fertig(); },
    stern() { const b = new Bau(), s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, r = i % 2 ? .055 : .125; s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); } b.add(new T.ExtrudeGeometry(s, { depth: .03, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 2 }), '#ffd23d', { glut: 1.8 }); return b.fertig(); },
  };

  // ---------- Figur: Gelenke als Gruppen, damit sie torkeln kann ----------
  const HELD = { jacke: '#ffb81f', saum: '#d98a0e', hose: '#3a5fa8', haut: '#f0b48c', haar: '#5a2f18', schuh: '#f6f2ea', schal: '#e0203a' };
  function figur(stoff, f = HELD, o = {}) {
    const netz = b => { const m = new T.Mesh(b.fertig().geo, stoff); m.frustumCulled = false; return m; }, gr = (p, eltern) => { const q = new T.Group(); q.position.set(...p); eltern.add(q); return q; };
    const alles = new T.Group(), huefte = gr([0, .86, 0], alles), rumpf = gr([0, .05, 0], huefte), kopf = gr([0, .62, 0], rumpf), F = { alles, huefte, rumpf, kopf, arme: [], beine: [], schal: [] }; let b = new Bau();
    b.kugel(.185, f.hose, [0, 0, 0], { s: [1.08, .8, .9] }); b.rohr(.19, .19, .05, '#2a1a12', [0, .09, 0], { s: [1.06, 1, .9], n: 20 }); huefte.add(netz(b));
    b = new Bau(); b.dreh([[0, .02], [.235, .02], [.25, .08], [.245, .2], [.25, .36], [.215, .47], [.12, .54], [0, .55]], f.jacke, [0, 0, 0], { s: [1, 1, .82], n: 28 }); b.ring(.228, .034, f.saum, [0, .05, 0], { r: [Math.PI / 2, 0, 0], s: [1, .84, 1] }); b.kugel(.17, f.saum, [0, .5, .1], { s: [1.15, .62, .8] }); b.kiste(.025, .44, .02, f.saum, [0, .27, -.208]); for (const s of [-1, 1]) b.weich(.13, .11, .03, .012, f.saum, [s * .12, .17, -.195], { r: [0, s * .3, 0] });
    if (o.rucksack) { b.weich(.34, .42, .17, .07, o.rucksack, [0, .28, .25]); b.weich(.26, .17, .08, .035, o.rucksack, [0, .2, .345]); } else { b.rohr(.095, .095, .02, '#fff3d9', [0, .28, .196], { r: [Math.PI / 2 - .03, 0, 0], glut: .15, n: 28 }); b.ring(.095, .012, '#c4301f', [0, .28, .206]); b.weich(.07, .085, .012, .006, '#e07a10', [-.008, .275, .216], { glut: .25 }); b.ring(.026, .008, '#e07a10', [.036, .275, .216]); b.weich(.085, .028, .014, .007, '#ffffff', [-.008, .325, .218], { glut: .3 }); } rumpf.add(netz(b));
    b = new Bau(); b.kugel(.205, f.haut, [0, .17, 0], { s: [1, 1.1, .98], n: 28, n2: 20 }); b.rohr(.085, .075, .12, f.haut, [0, -.02, 0]); for (const s of [-1, 1]) { b.kugel(.05, f.haut, [s * .205, .16, 0], { s: [.5, 1, .8], n: 12, n2: 9 }); b.kugel(.052, '#ffffff', [s * .078, .2, -.172], { s: [1, 1.15, .5], n: 14, n2: 10 }); b.kugel(.026, '#1a1210', [s * .07, .195, -.197], { s: [1, 1, .5], n: 10, n2: 8 }); b.weich(.1, .035, .03, .012, f.haut, [s * .078, .243, -.188], { r: [.2, 0, s * -.2] }); b.weich(.1, .024, .03, .01, f.haar, [s * .08, .285, -.186], { r: [0, 0, -s * .3] }); b.kugel(.045, '#ff7a6a', [s * .125, .12, -.16], { s: [1, .7, .35], n: 10, n2: 8 }); }
    b.kugel(.048, '#ff5a48', [0, .145, -.212], { n: 14, n2: 10 }); b.add(new T.TorusGeometry(.062, .013, 8, 14, Math.PI), '#7a1f22', { p: [0, .085, -.178], r: [-.2, 0, Math.PI + .15] });
    if (o.helm) { b.add(new T.SphereGeometry(.235, 24, 12, 0, 7, 0, 1.55), o.helm, { p: [0, .2, 0], s: [1, 1.05, 1.08], glanz: 1 }); } else { b.add(new T.SphereGeometry(.222, 24, 14, 0, 7, 0, 1.72), f.haar, { p: [0, .195, .018], r: [.42, 0, 0], s: [1.03, 1.1, 1.03] }); const hell = '#' + new T.Color(f.haar).multiplyScalar(1.9).getHexString(); for (let i = 0; i < 40; i++) { const q = i / 46, th = Math.acos(1 - q * 1.28), a = i * 2.39996, d = V(Math.sin(th) * Math.sin(a), Math.cos(th), Math.sin(th) * Math.cos(a)).applyAxisAngle(V(1, 0, 0), .42), e = d.clone().multiplyScalar(.42).add(V(Math.sin(i * 5) * .45, d.y > .75 ? .45 : -.35, .5)).normalize(), o2 = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), e)); b.add(new T.ConeGeometry(.072, .2, 6), i % 3 ? f.haar : hell, { p: [d.x * .215 + e.x * .03, .195 + d.y * .23 + e.y * .03, .018 + d.z * .215 + e.z * .03], r: [o2.x, o2.y, o2.z] }); } } kopf.add(netz(b));
    b = new Bau(); b.ring(.125, .062, f.schal, [0, .005, .01], { r: [Math.PI / 2, 0, 0], s: [1, .95, 1] }); kopf.add(netz(b));
    let an = gr([.1, 0, .14], kopf); for (let i = 0; i < 3; i++) { b = new Bau(); b.weich(.11 + i * .008, .2, .035, .015, i === 2 ? '#fff1dc' : f.schal, [0, -.085, 0]); if (i < 2) b.weich(.112 + i * .008, .045, .037, .01, '#fff1dc', [0, -.09, 0]); const q = an; q.add(netz(b)); F.schal.push(q); if (i < 2) an = gr([0, -.165, 0], q); }
    for (const s of [-1, 1]) {
      const sch = gr([s * .235, .43, 0], rumpf); b = new Bau(); b.kapsel(.078, .2, f.jacke, [0, -.13, 0]); sch.add(netz(b)); const ell = gr([0, -.27, 0], sch); b = new Bau(); b.kapsel(.068, .17, f.jacke, [0, -.1, 0]); b.ring(.058, .022, f.saum, [0, -.215, 0], { r: [Math.PI / 2, 0, 0] }); b.kugel(.068, f.haut, [0, -.275, 0], { s: [.9, 1.15, .8], n: 14, n2: 10 }); b.kapsel(.018, .05, f.haut, [-s * .05, -.27, -.03], { r: [0, 0, -s * .5] });
      if (s > 0 && o.flasche !== false) { b.m.makeRotationX(-Math.PI / 2 + .3); b.m.setPosition(0, -.3, -.05); b.dreh([[0, -.16], [.05, -.16], [.055, -.14], [.055, .06], [.045, .1], [.02, .16], [.02, .25], [0, .25]], '#1f9a4a', [0, 0, 0], { glut: .3, glanz: 1, n: 16 }); b.rohr(.0565, .0565, .11, '#ffe9b8', [0, -.04, 0], { glut: .15 }); b.m.identity(); } ell.add(netz(b)); F.arme.push({ s, o: sch, u: ell });
      const be = gr([s * .1, -.04, 0], huefte); b = new Bau(); b.kapsel(.1, .25, f.hose, [0, -.17, 0]); be.add(netz(b)); const kn = gr([0, -.37, 0], be); b = new Bau(); b.kapsel(.083, .24, f.hose, [0, -.15, 0]); b.ring(.082, .022, f.hose, [0, -.3, 0], { r: [Math.PI / 2, 0, 0] }); b.weich(.15, .12, .3, .055, f.schuh, [0, -.385, -.05]); b.weich(.16, .05, .32, .02, '#e0203a', [0, -.432, -.05]); b.weich(.1, .03, .1, .012, '#e0203a', [0, -.325, -.07], { r: [.3, 0, 0] }); kn.add(netz(b)); F.beine.push({ s, o: be, u: kn });
    }
    return F;
  }
  return { schilder, Bau, H, fachwerk, neonhaus, bude, stadthaus, vorstadt, strassenlampe, kette, wimpel, tor, figur, HELD };
})();

// ---------- Anzeige ----------
// Anzeige in 3D: nasse Straße mit Spiegelung, gebogene Welt, Doppelbild. Kennt die Regeln nicht, zeigt nur einen Lauf.
const BILD = (() => {
  const T = THREE, U = {
    uZ: { value: 0 }, uBieg: { value: new T.Vector2(0, .0011) }, uSpiegel: { value: 1 }, uZeit: { value: 0 }, uLampe: { value: new T.Color() }, uLinks: { value: new T.Color() }, uRechts: { value: new T.Color() }, uNebel: { value: new T.Color() }, uOben: { value: new T.Color() },
    uRefl: { value: null }, uGr: { value: new T.Vector2() }, uPflaster: { value: null }, uGlatt: { value: 0 }, uMond: { value: new T.Vector2(.17, .39) }, uDreh: { value: 0 },
  };
  // Farben je Viertel: Lampen, Licht von links, Licht von rechts, Dunst, Himmel
  const FARBEN = [['#ffae55', '#ff8a4a', '#6f7dff', '#40305f', '#0a0d33'], ['#ffb09a', '#ff2e8a', '#22b8ff', '#541c68', '#12062e'], ['#ffc062', '#ffa53d', '#ff6a4a', '#5a2c40', '#160a2c'], ['#ffd199', '#6fa0ff', '#58c8c0', '#1d4264', '#050f2c']].map(f => f.map(c => new T.Color(c)));
  const KRUMM = `vec4 mvPosition=vec4(transformed,1.);
  #ifdef USE_INSTANCING
  mvPosition=instanceMatrix*mvPosition;
  #endif
  vec4 wp=modelMatrix*mvPosition; vWelt=vec3(wp.x,wp.y*uSpiegel,wp.z); float fern=abs(uZ-wp.z); wp.x+=uBieg.x*fern*fern; wp.y-=uBieg.y*fern*fern; mvPosition=viewMatrix*wp; gl_Position=projectionMatrix*mvPosition;`;
  const LICHT = `uniform vec3 uLampe,uLinks,uRechts,uNebel; uniform float uSpiegel,uZ;
  vec3 strassenlicht(vec3 p,vec3 n){ vec3 s=vec3(0.); for(int i=0;i<2;i++){ float sx=i==0?-5.2:5.2, off=i==0?0.:9.; float q=(p.z-off)/18., k=floor(q); for(int j=0;j<2;j++){ vec3 L=vec3(sx,3.75,(k+float(j))*18.+off)-p; float d2=dot(L,L); s+=uLampe*max(dot(n,L/sqrt(d2))*.75+.25,0.)*13./(5.+d2*1.1); } }
    float h=exp(-max(p.y,0.)*.16); s+=uLinks*(.5-.5*n.x)*(.5-.5*n.x)*.62*h+uRechts*(.5+.5*n.x)*(.5+.5*n.x)*.62*h; return s; }
  float dunst(vec3 p){ float f=abs(uZ-p.z); return 1.-exp(-f*f*.00022); }`;
  const mitKrumm = (m, mehr) => { m.onBeforeCompile = s => { for (const k in U) s.uniforms[k] = U[k]; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uZ,uSpiegel; uniform vec2 uBieg; varying vec3 vWelt;').replace('#include <project_vertex>', KRUMM); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWelt;\n' + LICHT); mehr?.(s); }; return m; };
  let R, szene, kam, stoff, schildstoff, boden, himmel, held, lampen = [], kegel, schatten, funken, rt, rb = [], post, post2, pcam, pszene, pmesh, L = null, nachschub, hauser = [], proto = {}, dprMax = 2, dpr = 1, B = 1, H = 1, zeit = 0, farbe = FARBEN[0].map(c => c.clone());
  const dingnetz = new Map(), fliegt = [], teilchen = [], deko = []; let blitz = 0, wackel = 0, sturz = null, kx = 0, kroll = 0, plakat = false, modus = 'ruhe', blitzFarbe = new T.Color('#ff2040'), stern = [];

  function pflaster() {
    const n = 512, h = new Float32Array(n * n), al = new Float32Array(n * n), r0 = 12, hh = n / r0; let s = 11; const z = () => ((s = s * 16807 % 2147483647) / 2147483647);
    for (let r = 0; r < r0; r++) { const teile = 9, w = n / teile, off = (r % 2) * w / 2; for (let c = 0; c < teile; c++) { const b = .55 + z() * .45, ho = .8 + z() * .2, jx = (z() - .5) * 5, jy = (z() - .5) * 4, kw = w / 2 - 2.5 - z() * 2, kh = hh / 2 - 2.5 - z() * 1.5, mx = off + (c + .5) * w + jx, my = (r + .5) * hh + jy;
      for (let y = Math.floor(my - kh); y <= my + kh; y++) for (let x = Math.floor(mx - kw); x <= mx + kw; x++) { const dx = Math.abs(x - mx) / kw, dy = Math.abs(y - my) / kh, d = Math.pow(Math.pow(dx, 4) + Math.pow(dy, 4), .25); if (d > 1) continue; const i = ((y + n) % n) * n + (x + n) % n; h[i] = ho * (1 - Math.pow(d, 3.2)); al[i] = b * (.9 + z() * .12); } } }
    const d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, hx = h[y * n + (x + 1) % n] - h[y * n + (x + n - 1) % n], hy = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x]; d[i * 4] = Math.max(0, Math.min(255, 128 - hx * 190)); d[i * 4 + 1] = Math.max(0, Math.min(255, 128 - hy * 190)); d[i * 4 + 2] = al[i] * 255; d[i * 4 + 3] = 255; }
    const c = document.createElement('canvas'); c.width = c.height = n; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d.buffer), n, n), 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.NoColorSpace; t.anisotropy = 8; return t;
  }
  function bodennetz() {        // Fahrbahn, Bordstein, Gehweg als Streifen
    const pos = [], art = [], ix = [], q = [[-40, .14, 2], [-4.62, .14, 2], [-4.62, .14, 1], [-4.5, .14, 1], [-4.5, .14, 1.4], [-4.5, 0, 1.4], [-4.5, 0, 0], [4.5, 0, 0], [4.5, 0, 1.4], [4.5, .14, 1.4], [4.5, .14, 1], [4.62, .14, 1], [4.62, .14, 2], [40, .14, 2]], zs = []; for (let i = 0; i <= 70; i++) zs.push(8 - i * 2.2);
    zs.forEach(z => q.forEach(([x, y, a]) => { pos.push(x, y, z); art.push(a); })); for (let r = 0; r < zs.length - 1; r++) for (let c = 0; c < q.length; c += 2) { const a = r * q.length + c, b = a + 1, e = a + q.length, f = e + 1; ix.push(a, b, e, b, f, e); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('art', new T.Float32BufferAttribute(art, 1)); g.setIndex(ix); return g;
  }
  const RAUSCH = `float hs(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float rs(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y); }`;

  function start(leinwand) { dingnetz.clear(); fliegt.length = deko.length = teilchen.length = stern.length = 0; hauser = []; rt = null; rb = [];
    R = new T.WebGLRenderer({ canvas: leinwand, antialias: false, powerPreference: 'high-performance', stencil: false }); R.toneMapping = T.NoToneMapping; R.info.autoReset = false;
    szene = new T.Scene(); kam = new T.PerspectiveCamera(60, 1, .2, 400); stoff = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0 });
    mitKrumm(stoff, s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 art; varying vec2 vArt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvArt=art;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vArt;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.95,.18,vArt.y);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vColor*vArt.x;')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nvec3 nW=(vec4(normal,0.)*viewMatrix).xyz; nW.y*=uSpiegel; reflectedLight.indirectDiffuse+=strassenlicht(vWelt,nW)*diffuseColor.rgb*(1.-min(vArt.x,1.)*.6);`).replace('#include <opaque_fragment>', `float nb=dunst(vWelt); outgoingLight=mix(outgoingLight,uNebel*.55,nb*(1.-.45*min(vArt.x,1.)));\n#include <opaque_fragment>`); });
    const atlas = TEILE.schilder(); schildstoff = mitKrumm(new T.MeshBasicMaterial({ map: atlas }), s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight=mix(outgoingLight*(1.+.8*smoothstep(.25,.9,max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b)))),uNebel*.55,dunst(vWelt)*.6);\n#include <opaque_fragment>'); });
    const sonne = new T.DirectionalLight('#8fa6ff', .55); sonne.position.set(6, 10, 4); szene.add(sonne, sonne.target, new T.HemisphereLight('#6a78d8', '#3a2438', .62));
    { // kleine Umgebung, damit Lack und Glas glänzen
      const s = new T.Scene(), k = (c, w, h, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(4), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); }; s.add(new T.Mesh(new T.SphereGeometry(20, 16, 10), new T.MeshBasicMaterial({ color: '#0c0f28', side: T.BackSide }))); k('#ffb060', 3, 2, -6, 5, -4); k('#ffb060', 3, 2, 6, 5, 3); k('#ff3f90', 1, 7, -8, 2, 4); k('#30b0ff', 1, 7, 8, 2, -4); k('#ffe0b0', 2, 2, 0, 8, 0); const p = new T.PMREMGenerator(R); szene.environment = p.fromScene(s, .03).texture; szene.environmentIntensity = .5; }

    U.uPflaster.value = pflaster();
    boden = new T.Mesh(bodennetz(), new T.ShaderMaterial({ uniforms: U, vertexShader: `attribute float art; varying float vA; varying vec3 vWelt; uniform float uZ,uSpiegel; uniform vec2 uBieg; void main(){ vA=art; vec3 transformed=position; ${KRUMM} }`,
      fragmentShader: `precision highp float; varying float vA; varying vec3 vWelt; uniform sampler2D uRefl,uPflaster; uniform vec2 uGr; uniform float uGlatt; ${LICHT} ${RAUSCH}
      void main(){ vec3 p=vWelt; vec2 uv=p.xz/vec2(3.4,3.1); vec3 t; float a=vA; vec3 n=vec3(0,1,0), alb; float pf=smoothstep(.5,.66,rs(p.xz*vec2(.55,.3)+4.)*.7+rs(p.xz*1.7)*.3);
        if(a<.5){ t=texture2D(uPflaster,uv).xyz; vec2 k=(t.xy-.5)*2.*(1.-uGlatt*.85); k*=1.-pf*.9; n=normalize(vec3(k.x,1.,k.y)); alb=mix(vec3(.02),vec3(.20,.19,.235),t.z); float as=.8+.2*rs(p.xz*40.); alb=mix(alb,vec3(.085,.09,.11)*as,uGlatt); float mit=smoothstep(.09,.07,abs(p.x))*step(.5,fract(p.z/5.))*uGlatt; alb=mix(alb,vec3(.55)*as,mit); alb*=1.-pf*.55; }
        else if(a<1.7){ alb=vec3(.30,.29,.33)*(.8+.2*step(.03,fract(p.z*.8))); pf=0.; } else { vec2 q=p.xz*vec2(1.05,1.05); q.x+=.5*mod(floor(q.y),2.); vec2 f=abs(fract(q)-.5); float fu=smoothstep(.5,.47,max(f.x,f.y)); alb=vec3(.155,.14,.17)*(.72+.42*hs(floor(q)))*mix(.45,1.,fu); pf*=.35; }
        vec3 c=alb*(strassenlicht(p,n)*1.05+vec3(.10,.11,.22)); vec2 sc=gl_FragCoord.xy/uGr; float rau=mix(.030,.004,pf); vec2 st=sc+n.xz*vec2(.055,.035)*(1.-pf*.8); vec3 r=vec3(0.); float w=0.; for(int i=0;i<7;i++){ float o=(float(i)-2.)/4.; float g=exp(-o*o*1.6); r+=min(texture2D(uRefl,st-vec2(0.,o*rau*2.4)).rgb,vec3(6.))*g; w+=g; } r/=w;
        float f=max(0.,uZ-p.z); float fr=mix(.20,.62,smoothstep(2.,45.,f)); float nass=a<.5?mix(.62,1.25,pf):.30; c+=r*fr*nass; c=mix(c,uNebel*.55,dunst(p)); gl_FragColor=vec4(c,1.); }` })); boden.frustumCulled = false; szene.add(boden);

    const sil = (() => { const c = document.createElement('canvas'); c.width = 2048; c.height = 256; const g = c.getContext('2d', { willReadFrequently: true }); let s = 5; const z = () => ((s = s * 16807 % 2147483647) / 2147483647); g.fillStyle = '#f00'; let x = 0; while (x < 2048) { const w = 24 + z() * 50, h = 40 + z() * 85; g.fillRect(x, 256 - h, w + 1, h); if (z() < .5) { g.beginPath(); g.moveTo(x, 256 - h); g.lineTo(x + w / 2, 226 - h); g.lineTo(x + w, 256 - h); g.fill(); } x += w; } for (const [a, h, w] of [[420, 190, 34], [1210, 210, 40], [1700, 170, 30]]) { g.fillRect(a - w / 2, 256 - h, w, h); g.beginPath(); g.moveTo(a - w / 2 - 4, 256 - h); g.lineTo(a, 256 - h - 46); g.lineTo(a + w / 2 + 4, 256 - h); g.fill(); } g.fillRect(820, 40, 9, 216); g.beginPath(); g.ellipse(824, 92, 24, 14, 0, 0, 7); g.fill(); g.fillRect(823, 6, 3, 50);
      for (let i = 0; i < 420; i++) { const X = z() * 2048, Y = 130 + z() * 122; if (g.getImageData(X, Y - 3, 1, 1).data[0] > 200) { g.fillStyle = '#ff0'; g.fillRect(X, Y, 3, 4); } } const t = new T.CanvasTexture(c); t.colorSpace = T.NoColorSpace; t.wrapS = T.RepeatWrapping; return t; })();
    himmel = new T.Mesh(new T.SphereGeometry(180, 32, 20), new T.ShaderMaterial({ side: T.DoubleSide, depthWrite: false, uniforms: { ...U, uSil: { value: sil } }, vertexShader: 'varying vec3 vR; void main(){ vR=position; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }',
      fragmentShader: `precision highp float; varying vec3 vR; uniform vec3 uNebel,uOben; uniform float uZeit,uDreh; uniform vec2 uMond; uniform sampler2D uSil; ${RAUSCH} void main(){ vec3 d=normalize(vR); float h=d.y; float az=atan(d.x,-d.z); vec3 c=mix(uNebel*.62,uOben*.55,smoothstep(.0,.55,h+.03)); vec2 q=vec2(az,h)*62.; vec2 i=floor(q); float s=hs(i); vec2 o=fract(q)-.5-(vec2(hs(i+3.),hs(i+7.))-.5)*.6; c+=vec3(.9,.95,1.2)*step(.9,s)*smoothstep(.09,.0,length(o))*(.6+.4*sin(uZeit*2.+s*90.))*smoothstep(.08,.4,h)*1.6;
        float az2=abs(az); float wo=rs(vec2(az2*3.+uZeit*.01,h*9.))*.6+rs(vec2(az2*7.,h*20.))*.4; c+=uNebel*.35*smoothstep(.45,.8,wo)*smoothstep(.6,.1,h);
        vec2 m=vec2(az,h)-uMond; float r=length(m)*1.75; float kr=rs(m*30.+9.)*.7+rs(m*75.)*.3; vec3 mo=vec3(.98,.84,.60)*(.58+.55*smoothstep(.35,.6,kr)); c=mix(c,mo*1.15,smoothstep(.1,.096,r)); c+=vec3(1.,.78,.5)*(.30*exp(-max(r-.1,0.)*9.)+.1*exp(-r*3.));
        vec2 u=vec2((az+uDreh)/1.9+.5,(h+.03)/.24); if(u.y>0.&&u.y<1.){ vec4 k=texture2D(uSil,u); c=mix(c,uNebel*.30,k.r); c+=vec3(1.,.66,.3)*k.g*.8; } else if(u.y<=0.) c=uNebel*.5; gl_FragColor=vec4(c,1.); }` })); himmel.frustumCulled = false; himmel.renderOrder = -5; szene.add(himmel);

    const lp = TEILE.strassenlampe(); lampen = new T.InstancedMesh(lp.geo, stoff, 20); lampen.frustumCulled = false; szene.add(lampen);
    const kg = new T.CylinderGeometry(.16, 1.75, 3.6, 20, 1, true); kegel = new T.InstancedMesh(kg, mitKrumm(new T.MeshBasicMaterial({ transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, color: '#fff' }), s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight=uLampe*.034*pow(clamp(vWelt.y/3.75,0.,1.),2.2)*(1.-dunst(vWelt));\n#include <opaque_fragment>'); }), 20); kegel.frustumCulled = false; kegel.renderOrder = 5; szene.add(kegel);
    const sg = new T.CircleGeometry(1, 20); sg.rotateX(-Math.PI / 2); schatten = new T.InstancedMesh(sg, mitKrumm(new T.MeshBasicMaterial({ transparent: true, depthWrite: false, color: '#000', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), s => { s.vertexShader = s.vertexShader.replace('varying vec3 vWelt;', 'varying vec3 vWelt; varying vec2 vK;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK=position.xz;'); s.fragmentShader = s.fragmentShader.replace('varying vec3 vWelt;', 'varying vec3 vWelt; varying vec2 vK;').replace('#include <opaque_fragment>', 'diffuseColor.a=.62*smoothstep(1.,.25,length(vK))*(1.-dunst(vWelt));\n#include <opaque_fragment>'); }), 60); schatten.frustumCulled = false; schatten.renderOrder = 2; szene.add(schatten);
    const fb = new TEILE.Bau(); fb.weich(1, 1, 1, .2, '#ffffff', [0, 0, 0], { glut: .5 }); funken = new T.InstancedMesh(fb.fertig().geo, stoff, 130); funken.frustumCulled = false; funken.count = 0; szene.add(funken);
    for (let i = 0; i < 130; i++) funken.setColorAt(i, new T.Color('#fff'));

    held = TEILE.figur(stoff); szene.add(held.alles); const st = TEILE.H.stern(); for (let i = 0; i < 5; i++) { const m = new T.Mesh(st.geo, stoff); m.visible = false; m.frustumCulled = false; szene.add(m); stern.push(m); }
    proto = { haus: [[], [], [], []], ding: {}, deko: {} };
    for (let i = 0; i < 7; i++) { proto.haus[0].push(TEILE.fachwerk(i)); proto.haus[1].push(TEILE.neonhaus(i)); } for (let i = 0; i < 4; i++) proto.haus[2].push(TEILE.bude(i)); for (let i = 0; i < 6; i++) proto.haus[3].push(TEILE.vorstadt(i)); proto.stadt = [0, 1, 2, 3].map(() => TEILE.stadthaus());
    for (const k in TEILE.H) proto.ding[k] = k === 'tonne' ? [0, 1, 2, 3].map(TEILE.H[k]) : k === 'roller' ? [0, 1, 2].map(TEILE.H[k]) : [TEILE.H[k](0)]; proto.kette = [TEILE.kette(0), TEILE.kette(1)]; proto.wimpel = TEILE.wimpel(); proto.tor = [0, 1, 2, 3].map(TEILE.tor);
    nachbau(); return true;
  }
  const netz = p => { const g = new T.Group(); if (p.geo) { const m = new T.Mesh(p.geo, stoff); m.frustumCulled = false; g.add(m); } if (p.schild) { const m = new T.Mesh(p.schild, schildstoff); m.frustumCulled = false; g.add(m); } return g; };

  // ---------- Nachbearbeitung ----------
  function nachbau() {
    pcam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); pszene = new T.Scene(); pmesh = new T.Mesh(new T.PlaneGeometry(2, 2)); pmesh.frustumCulled = false; pszene.add(pmesh); const vs = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', sm = (u, f) => new T.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: 'precision highp float; varying vec2 v;' + f, depthTest: false, depthWrite: false });
    post = { hell: sm({ a: { value: null }, p: { value: new T.Vector2() } }, 'uniform sampler2D a; uniform vec2 p; void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,i==0||i==2?-1.:1.); c+=min(texture2D(a,v+o*p).rgb,vec3(5.)); } c*=.25; float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(.75,1.7,l),1.); }'),
      weich: sm({ a: { value: null }, p: { value: new T.Vector2() } }, 'uniform sampler2D a; uniform vec2 p; void main(){ vec3 c=texture2D(a,v).rgb*.227; c+=(texture2D(a,v+p*1.385).rgb+texture2D(a,v-p*1.385).rgb)*.316; c+=(texture2D(a,v+p*3.23).rgb+texture2D(a,v-p*3.23).rgb)*.0703; gl_FragColor=vec4(c,1.); }'),
      bild: sm({ a: { value: null }, b1: { value: null }, b2: { value: null }, s: { value: 0 }, t: { value: 0 }, bl: { value: 0 }, bf: { value: blitzFarbe }, se: { value: .5 }, go: { value: 0 } }, `uniform sampler2D a,b1,b2; uniform float s,t,bl,se,go; uniform vec3 bf; ${RAUSCH}
        vec3 h(vec2 u){ return texture2D(a,u).rgb+texture2D(b1,u).rgb*.5+texture2D(b2,u).rgb*.5; }
        void main(){ vec2 u=v, m=v-.5; float r=length(m*vec2(se*1.5,1.)); float q=s*s; u.x+=(sin(v.y*5.+t*1.1)*.010+sin(v.y*11.-t*1.7)*.0035)*s; u.y+=sin(v.x*6.+t*1.4)*.006*s; u=(u-.5)*(1.-.03*s)+.5; vec2 d=vec2(cos(t*.8),sin(t*1.15)*.45)*(.004+.021*q)*smoothstep(.12,.3,s)*(.65+.35*sin(t*.5)); vec2 k=m*r*(.006+.02*q);
          vec3 c=vec3(h(u+k).r,h(u).g,h(u-k).b); vec3 e=h(u+d), f=h(u-d*.7); float g=.44*smoothstep(.12,.7,s); c=mix(c,max(e,f*.9),g); c+=bf*bl*(.03+r*r*1.1); c*=1.-smoothstep(.34,.95,r)*(.55+.25*s); c=mix(c,c*vec3(1.25,1.02,.62)+vec3(.03,.015,.0),go*.3);
          c*=1.22; c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c=pow(clamp(c,0.,1.),vec3(1./2.2)); c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.12); c+=(fract(sin(dot(gl_FragCoord.xy+fract(t)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.02; gl_FragColor=vec4(c,1.); }`) };
  }
  function groesse(w, h) {
    B = w; H = h; const W = Math.round(w * dpr), Q = Math.round(h * dpr); R.setPixelRatio(1); R.setSize(W, Q, false); kam.aspect = w / h; for (const r of [rt, U.uRefl.value && rt?.spiegel, ...rb]) r?.dispose?.();
    const o = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false }; rt = new T.WebGLRenderTarget(W, Q, { ...o, depthBuffer: true, samples: 4 }); rt.spiegel = new T.WebGLRenderTarget(Math.round(W * .5), Math.round(Q * .5), { ...o, depthBuffer: true }); U.uRefl.value = rt.spiegel.texture; U.uGr.value.set(W, Q);
    rb = [4, 4, 12, 12].map(k => new T.WebGLRenderTarget(Math.max(2, Math.round(W / k)), Math.max(2, Math.round(Q / k)), o)); post.bild.uniforms.se.value = w / h;
  }
  const pass = (m, ziel) => { pmesh.material = m; R.setRenderTarget(ziel); R.render(pszene, pcam); };
  let stumm = false;
  function zeichne() {
    if (stumm) return;      // nur für Tests: Welt läuft, ohne zu malen
    R.info.reset(); boden.visible = schatten.visible = kegel.visible = false; szene.scale.y = -1; U.uSpiegel.value = -1; R.setRenderTarget(rt.spiegel); R.render(szene, kam); szene.scale.y = 1; U.uSpiegel.value = 1; boden.visible = schatten.visible = kegel.visible = true; R.setRenderTarget(rt); R.render(szene, kam);
    const W = rt.width, Q = rt.height; post.hell.uniforms.a.value = rt.texture; post.hell.uniforms.p.value.set(1.2 / W, 1.2 / Q); pass(post.hell, rb[0]); const w = (a, b, x, y) => { post.weich.uniforms.a.value = a.texture; post.weich.uniforms.p.value.set(x, y); pass(post.weich, b); };
    w(rb[0], rb[1], 4 / W, 0); w(rb[1], rb[0], 0, 4 / Q); w(rb[0], rb[2], 12 / W, 0); w(rb[2], rb[3], 0, 12 / Q); w(rb[3], rb[2], 20 / W, 0); w(rb[2], rb[3], 0, 20 / Q);
    const u = post.bild.uniforms; u.a.value = rt.texture; u.b1.value = rb[0].texture; u.b2.value = rb[3].texture; u.t.value = zeit; u.bl.value = blitz; pass(post.bild, null);
  }

  // ---------- Welt ----------
  function neu(lauf) { L = lauf; for (const h of hauser) szene.remove(h.g); hauser = []; for (const h of deko) szene.remove(h.g); deko.length = 0; for (const m of dingnetz.values()) szene.remove(m.g); dingnetz.clear(); for (const f of fliegt) szene.remove(f.g); fliegt.length = 0; teilchen.length = 0; const hin = modus === 'ruhe' ? 75 : 12; nachschub = [0, 1].map(() => lauf.z - hin); nachschub.deko = Math.ceil((lauf.z - (hin > 20 ? 66 : 0)) / 9) * 9 + 9; nachschub.hinten = [lauf.z - hin, lauf.z - hin]; nachschub.nr = 0; sturz = null; blitz = 0; wackel = 0; kx = 0; kroll = 0; for (const s of stern) s.visible = false; held.alles.rotation.set(0, 0, 0); held.zu = 0; const v = Math.floor(lauf.strecke / WEG.viertelLang) % 4; farbe.forEach((c, i) => c.copy(FARBEN[v][i])); U.uGlatt.value = v === 3 ? 1 : 0; }
  const viertel = z => ((Math.floor(z / WEG.viertelLang) % 4) + 4) % 4, letzte = [-1, -1];
  function bauWelt() {
    const weit = L.z + (modus === 'ruhe' ? 12 : 100); for (const s of [0, 1]) { while (nachschub[s] < weit) { const v = viertel(nachschub[s] + 2), p = proto.haus[v]; let i; do i = Math.floor(Math.random() * p.length); while (i === letzte[s] && p.length > 1); letzte[s] = i; const h = p[i], g = netz(h), x = [6.7, 6.7, 7, 6.1][v]; g.position.set(s ? x : -x, .14, -(nachschub[s] + h.w / 2)); g.rotation.y = s ? -Math.PI / 2 : Math.PI / 2; szene.add(g); hauser.push({ g, z: nachschub[s] + h.w }); nachschub[s] += h.w; }
      while (nachschub.hinten[s] < weit) { if (viertel(nachschub.hinten[s] + 3) === 2) { const h = proto.stadt[Math.floor(Math.random() * 4)], g = netz(h); g.position.set(s ? 12 : -12, .1, -(nachschub.hinten[s] + h.w / 2)); g.rotation.y = s ? -Math.PI / 2 : Math.PI / 2; szene.add(g); hauser.push({ g, z: nachschub.hinten[s] + h.w }); } nachschub.hinten[s] += 7.2; } }
    while (nachschub.deko < weit) { const z = nachschub.deko, v = viertel(z), nah = ((z % WEG.viertelLang) + WEG.viertelLang) % WEG.viertelLang; let p = null; if (nah < 9 && z > 20) { const g = netz(proto.tor[v]); g.position.set(0, 0, -Math.floor(z / WEG.viertelLang) * WEG.viertelLang); szene.add(g); deko.push({ g, z: z + 2 }); } else if (v === 2) p = z % 2 ? proto.kette[1] : proto.wimpel; else if (v === 0 && z % 27 === 0) p = proto.wimpel; else if (v === 1 && z % 18 === 0) p = proto.kette[0]; if (p) { const g = netz(p); g.position.set(0, 0, -z); szene.add(g); deko.push({ g, z }); } nachschub.deko += 9; }
    for (const l of [hauser, deko]) for (let i = l.length; i--;) if (l[i].z < L.z - (modus === 'ruhe' ? 99 : 9)) { szene.remove(l[i].g); l.splice(i, 1); }
  }
  const gaeste = [{ jacke: '#3a8fd0', saum: '#246a9e', hose: '#4a4458', haut: '#e8a880', haar: '#1c1412', schuh: '#e8e4da', schal: '#f2c23a' }, { jacke: '#4fae6a', saum: '#2f7a48', hose: '#6a4a3a', haut: '#f3c3a0', haar: '#c9893a', schuh: '#2a2a30', schal: '#ffffff' }], kurier = { jacke: '#ff6a2a', saum: '#c4431a', hose: '#23262f', haut: '#e0a078', haar: '#1c1412', schuh: '#f4f4f4', schal: '#23262f' };
  function dingBau(d) {
    let g, f = null; if (d.art === 'kumpel') { f = TEILE.figur(stoff, gaeste[Math.floor(d.p) % 2], {}); g = f.alles; g.rotation.y = Math.PI; const a = new T.Group(); a.add(g); g = a; } else if (d.art === 'fahrer') { g = new T.Group(); const r = netz(proto.ding.roller[Math.floor(d.p) % 3]); r.scale.setScalar(1.12); r.rotation.y = Math.PI; g.add(r); f = TEILE.figur(stoff, kurier, { helm: '#f4f6fa', flasche: false }); f.alles.rotation.y = Math.PI; f.alles.position.set(0, .2, -.1); g.add(f.alles); f.beine[0].o.rotation.x = .2; f.beine[1].o.rotation.x = -.25; f.arme.forEach(a => { a.o.rotation.x = .95; a.u.rotation.x = .35; a.o.rotation.z = a.s * .1; }); f.rumpf.rotation.x = -.12; }
    else { const p = proto.ding[d.art]; g = netz(p[Math.floor(d.p * 7) % p.length]); if (d.art === 'tonne') g.rotation.y = (d.p % 1 - .5) * .9; if (d.art === 'roller') g.rotation.y = (d.p % 1 - .5) * 1.1; if (d.art === 'saeule') g.rotation.y = d.p; if (WEG.dinge[d.art].gut) g.scale.setScalar(1.45); }
    szene.add(g); const o = { g, f }; dingnetz.set(d, o); return o;
  }
  const STREU = { tonne: ['#f4e04a', '#8fd05a', '#f4efe6', '#c4622a'], huetchen: ['#ff5a1a', '#fff6ea'], bake: ['#ffb020', '#fff6ea', '#e0203a'], roller: ['#3dff9e', '#8a93a0'], laterne: ['#ffd070', '#fff0c0'], saeule: ['#f4efe6', '#d2203a', '#ffd45e'], fahrer: ['#ff6a2a', '#f4efe6'], kumpel: ['#ffd45e', '#fff6e0'], taxi: ['#ffe28a', '#c9ced4'], doener: ['#8fd05a', '#e0402e', '#fff4e4'], wasser: ['#7fd4ff', '#dff4ff'], bier: ['#ffb52e', '#fff6e0'] };
  function streu(art, x, y, z, n, kraft) { const c = STREU[art] || ['#fff']; for (let i = 0; i < n && teilchen.length < 128; i++) { const a = Math.random() * 7, k = kraft * (.4 + Math.random()); teilchen.push({ x, y, z: -z, vx: Math.sin(a) * k, vy: 2 + Math.random() * kraft, vz: Math.cos(a) * k - L.v * .5, r: .05 + Math.random() * .09, t: 1.2 + Math.random() * .7, c: new T.Color(c[i % c.length]), d: Math.random() * 9 }); } }
  function ereignis(e) {
    if (e.art === 'treffer') { const d = e.ding; blitz = .6; blitzFarbe.set('#ff1a3a'); wackel = 1; streu(d.art, d.x, 1, d.z - .3, 22, 3.4); const o = dingnetz.get(d); if (o) { if (WEG.dinge[d.art].fest) o.kipp = { s: -e.seite, t: 0 }; else if (!o.f) { dingnetz.delete(d); fliegt.push({ g: o.g, vx: -e.seite * (1.5 + Math.random() * 2), vy: 4.5, vz: -L.tempo * .9, rx: -4 - Math.random() * 4, rz: e.seite * 4, t: 2 }); } else o.stolper = 1; } }
    if (e.art === 'gut') { const d = e.ding; blitz = .5; blitzFarbe.set({ doener: '#ffb050', wasser: '#4ac0ff', bier: '#ffb020' }[d.art]); streu(d.art, d.x, 1.1, d.z, 20, 2.6); const o = dingnetz.get(d); if (o) { szene.remove(o.g); dingnetz.delete(d); } }
    if (e.art === 'bordstein') wackel = Math.max(wackel, .35); if (e.art === 'ende') sturz = { t: 0, s: e.seite, x: L.x };
  }
  const M = new T.Matrix4(), QQ = new T.Quaternion(), P = new T.Vector3(), SK = new T.Vector3(), EU = new T.Euler();
  const setz = (n, i, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => n.setMatrixAt(i, M.compose(P.set(x, y, z), QQ.setFromEuler(EU.set(rx, ry, rz)), SK.set(sx, sy, sz)));
  // Torkelnder Gang. k = Schrittphase, s = wie betrunken, lehn = Neigung zur Seite
  function gang(f, k, s, lehn, tempo, dt) {
    const a = Math.sin(k), w = .62 + tempo * .028, t = zeit; f.huefte.position.y = .86 + Math.abs(Math.cos(k)) * .055 - .03; f.huefte.rotation.set(0, a * .16, -lehn * .35 + Math.sin(k * .5) * .07 * s); f.huefte.position.x = Math.sin(k * .5) * .07 * s;
    f.rumpf.rotation.set(-.14 - tempo * .008 + Math.sin(t * 1.9) * .11 * s, -a * .22 + Math.sin(t * .9) * .16 * s, -lehn * .6 + Math.sin(k * .5 + 1) * .15 * s); f.kopf.rotation.set(.1 + Math.sin(t * 2.3) * .16 * s, Math.sin(t * 1.1) * .32 * s, lehn * .35 + Math.sin(t * 1.6 + 2) * .24 * s);
    for (const b of f.beine) { const q = k + (b.s > 0 ? Math.PI : 0), g = Math.sin(q); b.o.rotation.set(g * w, 0, b.s * (.03 + .1 * s * Math.sin(k * .5 + b.s)) - lehn * .25 + (b.s * s * .1)); b.u.rotation.x = -Math.max(0, Math.cos(q)) * (.7 + tempo * .05) - .12; }
    for (const r of f.arme) { const q = k + (r.s > 0 ? 0 : Math.PI), g = Math.sin(q), h = Math.max(0, r.s * lehn) * 1.3 + .3 * s; r.o.rotation.set(g * .55 + (r.s > 0 ? .35 : 0), 0, r.s * (.2 + h + Math.sin(t * 2.7 + r.s) * .25 * s)); r.u.rotation.set(.45 + Math.max(0, g) * .5 + (r.s > 0 ? .35 : 0), 0, 0); }
    f.schal.forEach((q, i) => { q.rotation.x = .75 - i * .28 + Math.sin(t * 9 - i * 1.2) * .16; q.rotation.z = Math.sin(t * 6 - i) * .16 - lehn * .6; });
  }
  let blick = null, k = 0, lehn = 0, ruhig = false;
  function bild(dt, ein = 0) {
    zeit += dt; U.uZeit.value = zeit; const s = L.stark, z = L.z; k += dt * (5.2 + L.v * .62); blitz = Math.max(0, blitz - dt * 2.6); wackel = Math.max(0, wackel - dt * 2.4); bauWelt();
    lehn += (Math.max(-1, Math.min(1, L.vx * .17 + ein * .12)) - lehn) * Math.min(1, dt * 9); const v = viertel(z + 14), fk = Math.min(1, dt * .9); farbe.forEach((c, i) => c.lerp(FARBEN[v][i], fk)); U.uLampe.value.copy(farbe[0]); U.uLinks.value.copy(farbe[1]); U.uRechts.value.copy(farbe[2]); U.uNebel.value.copy(farbe[3]); U.uOben.value.copy(farbe[4]); U.uGlatt.value += ((v === 3 ? 1 : 0) - U.uGlatt.value) * fk;
    U.uZ.value = -z; const be = ruhig ? 0 : 1; U.uBieg.value.set((Math.sin(z * .008) * .0009 + Math.sin(zeit * .55) * .0016 * s * be), .0010 + Math.sin(zeit * .8) * .0006 * s * be); U.uDreh.value = Math.sin(zeit * .55) * .12 * s * be;
    boden.position.z = -z + (modus === 'ruhe' ? 90 : 0); himmel.position.set(kam.position.x, 0, -z);
    { const a = Math.floor((z - 8) / 9) - (modus === 'ruhe' ? 12 : 0); for (let i = 0; i < 20; i++) { const n = a + i, li = ((n % 2) + 2) % 2 === 0, x = li ? -5.2 : 5.2; setz(lampen, i, x, .14, -n * 9, 1, 1, 1); setz(kegel, i, x, 1.95, -n * 9, 1, 1, 1); } lampen.instanceMatrix.needsUpdate = kegel.instanceMatrix.needsUpdate = true; }
    let sn = 0; if (!held.weg) setz(schatten, sn++, L.x, .012, -z, .42, 1, .36);
    for (const d of L.dinge) { let o = dingnetz.get(d); if (d.weg && !o) continue; if (!o) { if (d.z > z + 105) continue; o = dingBau(d); } const gut = WEG.dinge[d.art].gut, g = o.g; g.position.set(d.x, gut ? .95 + Math.sin(zeit * 3 + d.p) * .1 : 0, -d.z); g.visible = d.z > z - 1.5 || !!sturz; if (gut) g.rotation.y = zeit * 2 + d.p; if (o.kipp) { o.kipp.t += dt; g.rotation.z = o.kipp.s * .3 * Math.exp(-o.kipp.t * 2.2) * Math.cos(o.kipp.t * 13) * Math.min(1, o.kipp.t * 12); }
      if (o.f && d.art === 'kumpel') { gang(o.f, zeit * 5 + d.p, 1, Math.sin(zeit * 1.7 + d.p) * .5, 2, dt); if (o.stolper) { o.stolper = Math.min(2.4, o.stolper + dt * 4); g.rotation.x = -(o.stolper - 1) * 1.05; } } else if (o.f) { g.rotation.z = Math.sin(zeit * 3 + d.p) * .06; if (o.stolper) { o.stolper = Math.min(2.2, o.stolper + dt * 4); g.rotation.z = (o.stolper - 1) * 1.2; } }
      if (sn < 58 && g.visible) setz(schatten, sn++, d.x, .011, -d.z, d.hb * (gut ? .8 : 1.25) + .1, 1, d.ht * 1.25 + .1); }
    for (const [d, o] of dingnetz) if (!L.dinge.includes(d)) { szene.remove(o.g); dingnetz.delete(d); } schatten.count = sn; schatten.instanceMatrix.needsUpdate = true;
    for (let i = fliegt.length; i--;) { const f = fliegt[i]; f.t -= dt; f.vy -= 13 * dt; f.g.position.x += f.vx * dt; f.g.position.y += f.vy * dt; f.g.position.z += f.vz * dt; if (f.g.position.y < 0 && f.vy < 0) { f.g.position.y = 0; f.vy *= -.35; f.vx *= .6; f.vz *= .6; f.rx *= .5; f.rz *= .5; } f.g.rotation.x += f.rx * dt; f.g.rotation.z += f.rz * dt; if (f.t < 0) { szene.remove(f.g); fliegt.splice(i, 1); } }
    let n = 0; for (let i = teilchen.length; i--;) { const p = teilchen[i]; if ((p.t -= dt) < 0) { teilchen.splice(i, 1); continue; } p.vy -= 11 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < .04) { p.y = .04; p.vy *= -.4; p.vx *= .7; p.vz *= .7; } const r = p.r * Math.min(1, p.t * 3); setz(funken, n, p.x, p.y, p.z, r, r, r, p.d + zeit * 8, p.d, 0); funken.setColorAt(n++, p.c); } funken.count = n; funken.instanceMatrix.needsUpdate = true; if (funken.instanceColor) funken.instanceColor.needsUpdate = true;
    // Held
    const h = held.alles; h.position.set(L.x, 0, -z); h.visible = !(L.schutz > 0 && L.schutz < 1.35 && !L.ende && Math.sin(zeit * 34) > .7);
    if (!sturz) { gang(held, modus === 'ruhe' ? zeit * 4 : k, Math.min(1, .28 + s * .85), lehn + Math.sin(k * .5) * .1 * s, modus === 'ruhe' ? 1 : L.v, dt); h.rotation.y = -lehn * .45; if (L.schutz > 1) { held.rumpf.rotation.x -= (L.schutz - 1) * 1.1; held.arme.forEach(a => a.o.rotation.x += (L.schutz - 1) * 2.4); } for (const q of stern) q.visible = false; }
    else {
      const t = sturz.t += dt, f = Math.min(1, t * 1.9), e = f * f; gang(held, k, 1, 0, 0, dt); held.huefte.position.y = .86 - e * .72 + Math.max(0, Math.sin(Math.min(1, Math.max(0, t - .53) * 3.4) * Math.PI)) * .16; held.huefte.rotation.set(0, 0, 0); h.rotation.set(0, Math.PI * Math.min(1, t * 2.2), 0); held.rumpf.rotation.set(-.12 + .2 * Math.sin(Math.min(t, 1) * 3) , 0, Math.sin(t * 1.6) * .13); held.kopf.rotation.set(-.1 + Math.sin(t * 2) * .07, Math.sin(t * 1.3) * .25, Math.sin(t * 1.6 + 1) * .2); for (const b of held.beine) { b.o.rotation.set(1.42 * e, 0, b.s * .34 * e); b.u.rotation.x = -.12; } for (const r of held.arme) { r.o.rotation.set(-.45 * e, 0, r.s * .42); r.u.rotation.x = .25; } held.schal.forEach((q, i) => q.rotation.x = .1 + i * .05);
      stern.forEach((q, i) => { q.visible = t > .6; const a = zeit * 2.6 + i * 1.257; q.position.set(L.x + Math.sin(a) * .42, 1.3 + Math.sin(a * 2) * .05, -z + Math.cos(a) * .42); q.rotation.y = zeit * 4 + i; });
    }
    // Kamera
    const hoch = H / B; let fov = hoch > 1.9 ? 62 : 56; kx += (L.x * .93 - kx) * Math.min(1, dt * 6); kroll += (-lehn * .05 + Math.sin(zeit * .9) * .075 * s * be - kroll) * Math.min(1, dt * 4); const wk = wackel * wackel * .22;
    if (modus === 'ruhe') { if (blick) blick(kam, z, zeit); else { kam.position.set(.55 + Math.sin(zeit * .4) * .25, 1.25, -z - 4.3); kam.lookAt(.05, .02, -z); } } else kam.position.set(kx + (Math.random() - .5) * wk, 3.25 + (Math.random() - .5) * wk, -z + 5.1);
    if (sturz) { const t = Math.min(1, sturz.t / 1.3), e = t * t * (3 - 2 * t); kam.position.lerp(P.set(L.x + .5, 1.7, -z + 4.3), e); kam.up.set(0, 1, 0); kam.lookAt(L.x * (1 - 0) * e + kx * (1 - e), 1.35 - e * 1.55, -z - 5 * (1 - e)); fov -= e * 8; } else if (modus !== 'ruhe') { kam.lookAt(kx * 1.02 + lehn * .1, 1.5, -z - 4.6); kam.rotateZ(kroll); }
    kam.fov = fov + Math.sin(zeit * .7) * 3 * s * be; kam.updateProjectionMatrix(); const u = post.bild.uniforms; u.s.value += ((ruhig ? s * .35 : s) * (sturz ? .6 : 1) - u.s.value) * Math.min(1, dt * 2); u.go.value += ((L.doppelt > 0 ? 1 : 0) - u.go.value) * Math.min(1, dt * 5); zeichne();
  }
  // Gibt die großen Zwischenbilder frei, wenn das Spiel zu ist
  const frei = () => { for (const q of [rt?.spiegel, rt, ...rb]) q?.dispose(); };
  return { start, neu, frei, bild, ereignis, groesse, set modus(m) { modus = m; }, set blick(b) { blick = b; }, set stumm(r) { stumm = r; }, set ruhig(r) { ruhig = r; }, set dpr(d) { dpr = d; }, get dpr() { return dpr; }, get info() { return R.info.render; }, get kam() { return kam; }, get held() { return held; }, get U() { return U; }, zeichne, get post() { return post; }, get szene() { return szene; },
    // Wo ist der Kopf auf dem Bildschirm? Für die Hickser-Blase
    kopf() { P.set(L.x, 1.75, -L.z).project(kam); return [(P.x + 1) / 2 * B, (1 - P.y) / 2 * H]; } };
})();

export { Lauf, WEG, BILD };
