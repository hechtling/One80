// 3D-Ansicht mit three.js: Papier (zwei Farben für Vorder-/Rückseite) + Falzlinien
import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';

export class View3D {
  constructor(el) {
    this.el = el;
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    el.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x17202a);
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.01, 100);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(1, 2, 3);
    this.camera.add(sun);
    this.scene.add(this.camera);
    this.group = new THREE.Group();
    this.group.rotation.x = -Math.PI / 2 + 0.0001; // Papierebene liegt auf dem "Tisch"
    this.scene.add(this.group);
    this.resetView();
    new ResizeObserver(() => this.resize()).observe(el);
    this.resize();
  }

  resetView() {
    this.camera.position.set(0.9, 0.9, 1.1);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }

  // Kamera auf ein Modell ausrichten (pos: x,y,z je Punkt in Modell-Koordinaten, z = oben)
  frame(pos) {
    let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos[i + k]); hi[k] = Math.max(hi[k], pos[i + k]); }
    const c = lo.map((v, k) => (v + hi[k]) / 2), r = Math.max(0.05, Math.hypot(...hi.map((v, k) => v - lo[k])) / 2);
    const target = new THREE.Vector3(c[0], c[2], -c[1]); // Gruppe ist um −90° um x gedreht
    const d = r / Math.sin((this.camera.fov * Math.PI / 180) / 2) * 1.15;
    const dir = new THREE.Vector3(0.45, 0.35, 1).normalize();
    this.controls.target.copy(target);
    this.camera.position.copy(target).addScaledVector(dir, d);
    this.controls.update();
  }

  resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // pos: Float64Array (x,y,z je Punkt), tris: Int32Array, edges: [{a,b,asg}]
  setModel(pos, tris, edges) {
    this.group.clear();
    const geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(new Float32Array(pos.length), 3);
    geo.setAttribute('position', this.posAttr);
    geo.setIndex(Array.from(tris));
    this.geo = geo;
    const mat = (color, side) => new THREE.MeshStandardMaterial({ color, side, roughness: 0.85, flatShading: true,
      polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    this.group.add(new THREE.Mesh(geo, mat(0xf2ebdc, THREE.FrontSide)));  // Oberseite
    this.group.add(new THREE.Mesh(geo, mat(0xe5604c, THREE.BackSide)));   // Rückseite (farbig)

    const colors = { M: [0.9, 0.38, 0.3], V: [0.3, 0.55, 0.9], B: [0.15, 0.15, 0.15] };
    const shown = edges.filter(e => colors[e.asg]);
    this.lineIdx = Int32Array.from(shown.flatMap(e => [e.a, e.b]));
    const lg = new THREE.BufferGeometry();
    this.linePos = new THREE.BufferAttribute(new Float32Array(this.lineIdx.length * 3), 3);
    lg.setAttribute('position', this.linePos);
    lg.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(shown.flatMap(e => [...colors[e.asg], ...colors[e.asg]])), 3));
    this.group.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true })));
    this.update(pos);
  }

  update(pos) {
    if (!this.posAttr) return;
    this.posAttr.array.set(pos);
    this.posAttr.needsUpdate = true;
    this.geo.computeVertexNormals();
    this.geo.computeBoundingSphere();
    const lp = this.linePos.array, idx = this.lineIdx;
    for (let i = 0; i < idx.length; i++) {
      lp[i * 3] = pos[idx[i] * 3]; lp[i * 3 + 1] = pos[idx[i] * 3 + 1]; lp[i * 3 + 2] = pos[idx[i] * 3 + 2];
    }
    this.linePos.needsUpdate = true;
  }

  render() {
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
