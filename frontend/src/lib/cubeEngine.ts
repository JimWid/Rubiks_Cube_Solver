import * as THREE from 'three';
import {
  BLANK_STICKER,
  FACE_MOVE,
  slotKey,
  type CubeMove,
  type Face,
} from './cubeModel';

const STICKER_COLORS: Record<string, string> = {
  white: '#ffffff',
  red: '#dc2626',
  green: '#16a34a',
  yellow: '#facc15',
  orange: '#f97316',
  blue: '#2563eb',
  [BLANK_STICKER]: '#f8fafc',
};

const BODY_COLOR = '#0f172a';
const CUBIE_SIZE = 0.95;
const STICKER_SIZE = 0.82;
const STICKER_OFFSET = 0.476;
const DEFAULT_CAMERA_POSITION = new THREE.Vector3(4.3, 3.9, 5.9);
const MIN_CAMERA_DISTANCE = 5.8;
const MAX_CAMERA_DISTANCE = 10.5;

const FACE_NORMALS: Record<Face, [number, number, number]> = {
  U: [0, 1, 0],
  R: [1, 0, 0],
  F: [0, 0, 1],
  D: [0, -1, 0],
  L: [-1, 0, 0],
  B: [0, 0, -1],
};

const FACE_UPS: Record<Face, [number, number, number]> = {
  U: [0, 0, -1],
  R: [0, 1, 0],
  F: [0, 1, 0],
  D: [0, 0, 1],
  L: [0, 1, 0],
  B: [0, 1, 0],
};

const DIRECTIONS: Array<{
  normal: [number, number, number];
  rotation: [number, number, number];
}> = [
  { normal: [1, 0, 0], rotation: [0, Math.PI / 2, 0] },
  { normal: [-1, 0, 0], rotation: [0, -Math.PI / 2, 0] },
  { normal: [0, 1, 0], rotation: [-Math.PI / 2, 0, 0] },
  { normal: [0, -1, 0], rotation: [Math.PI / 2, 0, 0] },
  { normal: [0, 0, 1], rotation: [0, 0, 0] },
  { normal: [0, 0, -1], rotation: [0, Math.PI, 0] },
];

type CubieGroup = THREE.Group & {
  userData: {
    home: THREE.Vector3;
    pos: THREE.Vector3;
  };
};

type StickerBinding = {
  mesh: THREE.Mesh;
  homePos: THREE.Vector3;
  normal: THREE.Vector3;
};

type ActiveMove = {
  pivot: THREE.Group;
  affected: CubieGroup[];
  axis: THREE.Vector3;
  angle: number;
  resolve: () => void;
};

export class CubeEngine {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private cubeGroup: THREE.Group;
  private cubies: CubieGroup[] = [];
  private stickerBindings: StickerBinding[] = [];
  private stickerMaterials: Record<string, THREE.MeshStandardMaterial> = {};
  private bodyGeometry: THREE.BoxGeometry;
  private stickerGeometry: THREE.PlaneGeometry;
  private bodyMaterial: THREE.MeshStandardMaterial;
  private frameId = 0;
  private animationToken = 0;
  private activeMove: ActiveMove | null = null;
  private targetQuaternion: THREE.Quaternion | null = null;
  private disposed = false;

  constructor(container: HTMLElement) {
    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    this.camera.position.copy(DEFAULT_CAMERA_POSITION);
    this.camera.lookAt(0, 0, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene.add(new THREE.AmbientLight(0xffffff, 1.15));

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(5, 8, 7);
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xffffff, 0.9);
    fillLight.position.set(-6, -3, -5);
    this.scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffffff, 0.6);
    rimLight.position.set(-4, 6, -6);
    this.scene.add(rimLight);

    this.cubeGroup = new THREE.Group();
    this.scene.add(this.cubeGroup);

    this.bodyMaterial = new THREE.MeshStandardMaterial({
      color: BODY_COLOR,
      roughness: 0.55,
      metalness: 0.08,
    });
    this.bodyGeometry = new THREE.BoxGeometry(CUBIE_SIZE, CUBIE_SIZE, CUBIE_SIZE);
    this.stickerGeometry = new THREE.PlaneGeometry(STICKER_SIZE, STICKER_SIZE);

    for (const [name, hex] of Object.entries(STICKER_COLORS)) {
      this.stickerMaterials[name] = new THREE.MeshStandardMaterial({
        color: hex,
        roughness: name === BLANK_STICKER ? 0.8 : 0.42,
        metalness: 0.04,
      });
    }

    this.createCubies();

    this.renderLoop();
  }

  private createCubies() {
    for (let x = -1; x <= 1; x++) {
      for (let y = -1; y <= 1; y++) {
        for (let z = -1; z <= 1; z++) {
          if (x === 0 && y === 0 && z === 0) continue;

          const home = new THREE.Vector3(x, y, z);
          const cubie = new THREE.Group() as CubieGroup;
          cubie.position.copy(home);
          cubie.userData = { home: home.clone(), pos: home.clone() };

          const body = new THREE.Mesh(this.bodyGeometry, this.bodyMaterial);
          cubie.add(body);

          for (const direction of DIRECTIONS) {
            const [nx, ny, nz] = direction.normal;
            if (x * nx + y * ny + z * nz !== 1) continue;

            const sticker = new THREE.Mesh(
              this.stickerGeometry,
              this.stickerMaterials[BLANK_STICKER]
            );
            sticker.position.set(
              nx * STICKER_OFFSET,
              ny * STICKER_OFFSET,
              nz * STICKER_OFFSET
            );
            sticker.rotation.set(...direction.rotation);
            cubie.add(sticker);

            this.stickerBindings.push({
              mesh: sticker,
              homePos: home.clone(),
              normal: new THREE.Vector3(nx, ny, nz),
            });
          }

          this.cubeGroup.add(cubie);
          this.cubies.push(cubie);
        }
      }
    }
  }

  setStickerMap(map: Map<string, string>) {
    this.cancelActiveMove(false);

    for (const cubie of this.cubies) {
      const home = cubie.userData.home;
      cubie.position.copy(home);
      cubie.quaternion.identity();
      cubie.userData.pos.copy(home);
    }

    for (const binding of this.stickerBindings) {
      const key = slotKey(
        [binding.homePos.x, binding.homePos.y, binding.homePos.z],
        [binding.normal.x, binding.normal.y, binding.normal.z]
      );
      const color = map.get(key);
      binding.mesh.material =
        this.stickerMaterials[color ?? BLANK_STICKER] ??
        this.stickerMaterials[BLANK_STICKER];
    }
  }

  applyMove(move: CubeMove, animated = true, duration = 220): Promise<void> {
    if (this.disposed) return Promise.resolve();

    this.cancelActiveMove(true);

    const spec = FACE_MOVE[move.face];
    const axis = new THREE.Vector3(
      spec.axis === 'x' ? 1 : 0,
      spec.axis === 'y' ? 1 : 0,
      spec.axis === 'z' ? 1 : 0
    );
    const angle = spec.angle * move.turns;
    const affected = this.cubies.filter(
      (cubie) => Math.round(cubie.userData.pos[spec.axis]) === spec.layer
    );

    if (!animated || duration <= 0) {
      for (const cubie of affected) this.rotateCubie(cubie, axis, angle);
      return Promise.resolve();
    }

    const pivot = new THREE.Group();
    this.cubeGroup.add(pivot);
    for (const cubie of affected) pivot.add(cubie);

    const token = ++this.animationToken;

    return new Promise<void>((resolve) => {
      this.activeMove = { pivot, affected, axis, angle, resolve };
      const start = performance.now();
      const rotation = new THREE.Quaternion();

      const tick = (now: number) => {
        if (token !== this.animationToken || !this.activeMove) return;

        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        rotation.setFromAxisAngle(axis, angle * eased);
        pivot.quaternion.copy(rotation);

        if (t < 1) {
          requestAnimationFrame(tick);
          return;
        }

        for (const cubie of affected) {
          this.cubeGroup.add(cubie);
          this.rotateCubie(cubie, axis, angle);
        }
        this.cubeGroup.remove(pivot);
        this.activeMove = null;
        resolve();
      };

      requestAnimationFrame(tick);
    });
  }

  private rotateCubie(cubie: CubieGroup, axis: THREE.Vector3, angle: number) {
    const pos = cubie.userData.pos;
    pos.applyAxisAngle(axis, angle);
    pos.set(Math.round(pos.x), Math.round(pos.y), Math.round(pos.z));

    const rotation = new THREE.Quaternion().setFromAxisAngle(axis, angle);
    cubie.quaternion.premultiply(rotation).normalize();
    cubie.position.copy(pos);
  }

  private cancelActiveMove(bake: boolean) {
    const active = this.activeMove;
    if (!active) return;

    this.activeMove = null;
    this.animationToken++;

    for (const cubie of active.affected) {
      this.cubeGroup.add(cubie);
      if (bake) this.rotateCubie(cubie, active.axis, active.angle);
    }
    this.cubeGroup.remove(active.pivot);
    active.resolve();
  }

  rotateBy(dx: number, dy: number) {
    this.targetQuaternion = null;
    this.cubeGroup.rotation.y += dx * 0.008;
    this.cubeGroup.rotation.x = THREE.MathUtils.clamp(
      this.cubeGroup.rotation.x + dy * 0.008,
      -Math.PI / 2,
      Math.PI / 2
    );
  }

  zoomBy(factor: number) {
    const position = this.camera.position;
    const distance = position.length();
    const nextDistance = THREE.MathUtils.clamp(
      distance * factor,
      MIN_CAMERA_DISTANCE,
      MAX_CAMERA_DISTANCE
    );
    position.setLength(nextDistance);
    this.camera.lookAt(0, 0, 0);
  }

  focusFace(face: Face) {
    const normal = new THREE.Vector3(...FACE_NORMALS[face]);
    const localUp = new THREE.Vector3(...FACE_UPS[face]);
    const localRight = new THREE.Vector3()
      .crossVectors(localUp, normal)
      .normalize();

    const forwardTarget = this.camera.position.clone().normalize();
    const worldUp = new THREE.Vector3(0, 1, 0);
    const rightTarget = new THREE.Vector3()
      .crossVectors(worldUp, forwardTarget)
      .normalize();
    const upTarget = new THREE.Vector3()
      .crossVectors(forwardTarget, rightTarget)
      .normalize();

    const localBasis = new THREE.Matrix4().makeBasis(
      localRight,
      localUp,
      normal
    );
    const targetBasis = new THREE.Matrix4().makeBasis(
      rightTarget,
      upTarget,
      forwardTarget
    );
    const rotation = targetBasis.multiply(localBasis.transpose());
    this.targetQuaternion = new THREE.Quaternion().setFromRotationMatrix(
      rotation
    );
  }

  resetView() {
    this.targetQuaternion = null;
    this.cubeGroup.rotation.set(0, 0, 0);
    this.camera.position.copy(DEFAULT_CAMERA_POSITION);
    this.camera.lookAt(0, 0, 0);
  }

  resize(width: number, height: number) {
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  private renderLoop = () => {
    if (this.disposed) return;
    this.frameId = requestAnimationFrame(this.renderLoop);

    if (this.targetQuaternion) {
      this.cubeGroup.quaternion.slerp(this.targetQuaternion, 0.14);
      if (this.cubeGroup.quaternion.angleTo(this.targetQuaternion) < 0.002) {
        this.cubeGroup.quaternion.copy(this.targetQuaternion);
        this.targetQuaternion = null;
      }
    }

    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    this.cancelActiveMove(false);
    this.renderer.domElement.remove();
    this.bodyGeometry.dispose();
    this.stickerGeometry.dispose();
    this.bodyMaterial.dispose();
    Object.values(this.stickerMaterials).forEach((material) => material.dispose());
    this.renderer.dispose();
  }
}
