import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BackMountMode,
  CaissonShape,
  CornerOrientation,
  CornerShelfMode,
} from '../types/devis';
import {
  computeBackDeductionMm,
  computeShelfLayoutMm,
} from '../utils/debitage';
import {
  FurnitureFinishPreset,
  createWoodTextures,
} from '../utils/furnitureFinishes';

export interface ViewerColumnSpec {
  shelves: number;
  drawers: number;
  rails: number;
  shelfClearancesMm?: number[];
}

export interface ViewerModuleSpec {
  index: number;
  modW: number;
  modInnerL: number;
  cols: ViewerColumnSpec[];
  bayWidths: number[];
}

export interface ViewerDoorSpec {
  mode: 'none' | 'battante' | 'coulissante';
  mount: 'applique' | 'encastree';
  opening: 'left' | 'right' | 'alternating' | 'flap_down';
  count: number;
  doorW: number;
  doorH: number;
  gapMm: number;
  overlapMm: number;
  hingesPerDoor: number;
}

export interface Export3DImageMeta {
  title: string;
  workTypeLabel: string;
  dimensionsText: string;
  finishText: string;
  hardwareText: string;
  workshopName: string;
  workshopSubtitle: string;
  workshopPhone: string;
}

export interface Furniture3DViewerHandle {
  exportHighResPng: (meta: Export3DImageMeta) => void;
  resetCamera: () => void;
}

interface Furniture3DViewerProps {
  widthMm: number;
  heightMm: number;
  depthMm: number;
  thicknessMm: number;
  isNicheAssembly: boolean;
  backType: 'hdf_5mm' | 'panneau_8mm' | 'panneau_18mm' | 'none';
  backMount: BackMountMode;
  moduleSpecs: ViewerModuleSpec[];
  doorSpec: ViewerDoorSpec;
  caissonFinish: FurnitureFinishPreset;
  doorFinish: FurnitureFinishPreset;
  allOpen: boolean;
  plintheHeightMm?: number;
  caissonShape?: CaissonShape;
  secondWidthMm?: number;
  cornerOrientation?: CornerOrientation;
  cornerShelfMode?: CornerShelfMode;
  wing1ShelfCount?: number;
  wing2ShelfCount?: number;
  wing1ShelfClearancesMm?: number[];
  wing2ShelfClearancesMm?: number[];
  onUserTogglePart?: (anyOpen: boolean) => void;
}

interface AnimatedDoorItem {
  kind: 'battante_y' | 'battante_flap' | 'coulissante';
  object: THREE.Object3D;
  restPos: THREE.Vector3;
  targetDelta: number; // angle rad or slide X meters
  currentProgress: number;
  targetProgress: number;
}

interface AnimatedDrawerItem {
  object: THREE.Object3D;
  restZ: number;
  slideDeltaZ: number;
  currentProgress: number;
  targetProgress: number;
}

const MM = 0.001;

function detectSoftwareWebGL(): boolean {
  try {
    const testCanvas = document.createElement('canvas');
    const gl = testCanvas.getContext('webgl2') || testCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '')
      : '';
    const isSoft = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(
      rendererStr
    );
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return isSoft;
  } catch {
    return false;
  }
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0,0,0,0.48)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export const Furniture3DViewer = forwardRef<
  Furniture3DViewerHandle,
  Furniture3DViewerProps
>(
  (
    {
      widthMm,
      heightMm,
      depthMm,
      thicknessMm,
      isNicheAssembly,
      backType,
      backMount,
      moduleSpecs,
      doorSpec,
      caissonFinish,
      doorFinish,
      allOpen,
      plintheHeightMm = 0,
      caissonShape = 'standard',
      secondWidthMm = 0,
      cornerOrientation = 'left',
      cornerShelfMode = 'l_shape',
      wing1ShelfCount,
      wing2ShelfCount,
      wing1ShelfClearancesMm,
      wing2ShelfClearancesMm,
      onUserTogglePart,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement | null>(null);

    const engineRef = useRef<{
      renderer: THREE.WebGLRenderer;
      scene: THREE.Scene;
      camera: THREE.PerspectiveCamera;
      controls: OrbitControls;
      furnitureGroup: THREE.Group;
      shadowPlane: THREE.Mesh;
      requestRender: () => void;
      isSoftwareGl: boolean;
      doors: AnimatedDoorItem[];
      drawers: AnimatedDrawerItem[];
      disposables: {
        geometries: THREE.BufferGeometry[];
        materials: THREE.Material[];
        textures: THREE.Texture[];
      };
      initialCamPos: THREE.Vector3;
      initialTarget: THREE.Vector3;
    } | null>(null);

    // Track user-facing callback ref to avoid rebuilding WebGL
    const onToggleRef = useRef(onUserTogglePart);
    onToggleRef.current = onUserTogglePart;

    // 1. Initialize WebGL Scene, Studio Lighting, RoomEnvironment & Controls ONCE
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareWebGL();
      const width = Math.max(300, container.clientWidth);
      const height = Math.max(280, container.clientHeight);

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
      renderer.setPixelRatio(
        isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
      );
      renderer.setSize(width, height);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.outline = 'none';
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#141311');
      scene.fog = new THREE.Fog('#141311', 6.5, 16);

      // Studio PBR environment reflections
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.72;
      roomEnv.dispose();
      pmremGenerator.dispose();

      // Studio 3-point lighting
      const hemiLight = new THREE.HemisphereLight('#FFF9EE', '#26231D', 0.85);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight('#FFF3DC', 2.25);
      keyLight.position.set(2.8, 4.2, 3.6);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.set(isSoftwareGl ? 512 : 1024, isSoftwareGl ? 512 : 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 14;
      keyLight.shadow.camera.left = -3;
      keyLight.shadow.camera.right = 3;
      keyLight.shadow.camera.top = 3.5;
      keyLight.shadow.camera.bottom = -1.5;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.015;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight('#D8E6FF', 0.95);
      rimLight.position.set(-3.2, 2.8, -2.5);
      scene.add(rimLight);

      // Matte studio floor + radial contact shadow
      const floorGeo = new THREE.CircleGeometry(10, 48);
      const floorMat = new THREE.MeshStandardMaterial({
        color: '#191714',
        roughness: 0.92,
        metalness: 0.04,
      });
      const floorMesh = new THREE.Mesh(floorGeo, floorMat);
      floorMesh.rotation.x = -Math.PI / 2;
      floorMesh.position.y = -0.001;
      floorMesh.receiveShadow = !isSoftwareGl;
      scene.add(floorMesh);

      const contactTex = createContactShadowTexture();
      const shadowGeo = new THREE.PlaneGeometry(1, 1);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      });
      const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.y = 0.001;
      scene.add(shadowPlane);

      const furnitureGroup = new THREE.Group();
      scene.add(furnitureGroup);

      const camera = new THREE.PerspectiveCamera(38, width / height, 0.05, 40);
      const initialCamPos = new THREE.Vector3(1.85, 1.45, 3.1);
      const initialTarget = new THREE.Vector3(0, 1.0, 0);
      camera.position.copy(initialCamPos);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.copy(initialTarget);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.08;
      controls.enablePan = true;
      controls.minDistance = 0.8;
      controls.maxDistance = 9.5;
      controls.maxPolarAngle = Math.PI * 0.495; // stay above studio floor
      controls.update();

      let frameId = 0;
      let dirty = true;
      let lastTick = performance.now();

      const requestRender = () => {
        dirty = true;
        if (!frameId) {
          frameId = requestAnimationFrame(tick);
        }
      };

      const tick = (now: number) => {
        frameId = 0;
        const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTick) / 1000));
        lastTick = now;

        let animating = false;
        const currentEngine = engineRef.current;

        if (currentEngine) {
          for (const d of currentEngine.doors) {
            if (Math.abs(d.currentProgress - d.targetProgress) > 0.0015) {
              d.currentProgress = THREE.MathUtils.damp(
                d.currentProgress,
                d.targetProgress,
                7.5,
                rawDt
              );
              animating = true;
            } else {
              d.currentProgress = d.targetProgress;
            }

            if (d.kind === 'battante_y') {
              d.object.rotation.y = d.targetDelta * d.currentProgress;
            } else if (d.kind === 'battante_flap') {
              d.object.rotation.x = d.targetDelta * d.currentProgress;
            } else if (d.kind === 'coulissante') {
              d.object.position.x =
                d.restPos.x + d.targetDelta * d.currentProgress;
            }
          }

          for (const dr of currentEngine.drawers) {
            if (Math.abs(dr.currentProgress - dr.targetProgress) > 0.0015) {
              dr.currentProgress = THREE.MathUtils.damp(
                dr.currentProgress,
                dr.targetProgress,
                8.0,
                rawDt
              );
              animating = true;
            } else {
              dr.currentProgress = dr.targetProgress;
            }
            dr.object.position.z =
              dr.restZ + dr.slideDeltaZ * dr.currentProgress;
          }
        }

        if (controls.enableDamping) {
          if (controls.update()) {
            animating = true;
          }
        }

        if (dirty || animating) {
          dirty = false;
          renderer.render(scene, camera);
        }

        if (animating || dirty) {
          if (isSoftwareGl) {
            setTimeout(() => {
              if (!frameId) frameId = requestAnimationFrame(tick);
            }, 0);
          } else {
            frameId = requestAnimationFrame(tick);
          }
        }
      };

      const onControlChange = () => {
        requestRender();
      };
      controls.addEventListener('change', onControlChange);

      // Raycasting on clean tap/click (distinguish from OrbitControls drag)
      const raycaster = new THREE.Raycaster();
      const pointerDownPos = { x: 0, y: 0 };

      const onPointerDown = (e: PointerEvent) => {
        pointerDownPos.x = e.clientX;
        pointerDownPos.y = e.clientY;
      };

      const onPointerUp = (e: PointerEvent) => {
        const dist = Math.hypot(
          e.clientX - pointerDownPos.x,
          e.clientY - pointerDownPos.y
        );
        if (dist > 6) return;

        const currentEngine = engineRef.current;
        if (!currentEngine) return;

        const rect = renderer.domElement.getBoundingClientRect();
        const ndc = new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1
        );
        raycaster.setFromCamera(ndc, camera);
        const hits = raycaster.intersectObjects(
          currentEngine.furnitureGroup.children,
          true
        );

        for (const hit of hits) {
          let obj: THREE.Object3D | null = hit.object;
          while (obj && obj !== currentEngine.furnitureGroup) {
            if (obj.userData?.interactiveType === 'door') {
              const idx = Number(obj.userData.interactiveIndex);
              const item = currentEngine.doors[idx];
              if (item) {
                item.targetProgress = item.targetProgress > 0.5 ? 0 : 1;
                const anyOpen =
                  currentEngine.doors.some((d) => d.targetProgress > 0.5) ||
                  currentEngine.drawers.some((dr) => dr.targetProgress > 0.5);
                onToggleRef.current?.(anyOpen);
                requestRender();
                return;
              }
            }
            if (obj.userData?.interactiveType === 'drawer') {
              const idx = Number(obj.userData.interactiveIndex);
              const item = currentEngine.drawers[idx];
              if (item) {
                item.targetProgress = item.targetProgress > 0.5 ? 0 : 1;
                const anyOpen =
                  currentEngine.doors.some((d) => d.targetProgress > 0.5) ||
                  currentEngine.drawers.some((dr) => dr.targetProgress > 0.5);
                onToggleRef.current?.(anyOpen);
                requestRender();
                return;
              }
            }
            obj = obj.parent;
          }
        }
      };

      // Cursor hover feedback
      const onPointerMove = (e: PointerEvent) => {
        const currentEngine = engineRef.current;
        if (!currentEngine) return;
        const rect = renderer.domElement.getBoundingClientRect();
        const ndc = new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1
        );
        raycaster.setFromCamera(ndc, camera);
        const hits = raycaster.intersectObjects(
          currentEngine.furnitureGroup.children,
          true
        );
        let interactive = false;
        for (const hit of hits) {
          let obj: THREE.Object3D | null = hit.object;
          while (obj && obj !== currentEngine.furnitureGroup) {
            if (
              obj.userData?.interactiveType === 'door' ||
              obj.userData?.interactiveType === 'drawer'
            ) {
              interactive = true;
              break;
            }
            obj = obj.parent;
          }
          if (interactive) break;
        }
        renderer.domElement.style.cursor = interactive ? 'pointer' : 'grab';
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);
      renderer.domElement.addEventListener('pointermove', onPointerMove);

      const resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        const w = Math.max(240, Math.round(entry.contentRect.width));
        const h = Math.max(240, Math.round(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        requestRender();
      });
      resizeObserver.observe(container);

      engineRef.current = {
        renderer,
        scene,
        camera,
        controls,
        furnitureGroup,
        shadowPlane,
        requestRender,
        isSoftwareGl,
        doors: [],
        drawers: [],
        disposables: { geometries: [], materials: [], textures: [] },
        initialCamPos,
        initialTarget,
      };

      requestRender();

      return () => {
        if (frameId) cancelAnimationFrame(frameId);
        resizeObserver.disconnect();
        controls.removeEventListener('change', onControlChange);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('pointermove', onPointerMove);
        controls.dispose();

        const eng = engineRef.current;
        if (eng) {
          eng.disposables.geometries.forEach((g) => g.dispose());
          eng.disposables.materials.forEach((m) => m.dispose());
          eng.disposables.textures.forEach((t) => t.dispose());
        }
        floorGeo.dispose();
        floorMat.dispose();
        shadowGeo.dispose();
        shadowMat.dispose();
        contactTex.dispose();
        envRT.dispose();
        renderer.dispose();
        engineRef.current = null;
      };
    }, []);

    // 2. Rebuild Composite 3D Carpentry Geometry when dimensions, structure, or finishes change
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;

      const {
        furnitureGroup,
        disposables,
        shadowPlane,
        camera,
        controls,
        renderer,
        isSoftwareGl,
      } = eng;

      // Clear previous meshes & dispose GPU resources cleanly
      while (furnitureGroup.children.length > 0) {
        furnitureGroup.remove(furnitureGroup.children[0]);
      }
      disposables.geometries.forEach((g) => g.dispose());
      disposables.materials.forEach((m) => m.dispose());
      disposables.textures.forEach((t) => t.dispose());
      disposables.geometries = [];
      disposables.materials = [];
      disposables.textures = [];
      eng.doors = [];
      eng.drawers = [];

      const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
        disposables.geometries.push(g);
        return g;
      };
      const trackMat = <T extends THREE.Material>(m: T): T => {
        disposables.materials.push(m);
        return m;
      };
      const trackTex = <T extends THREE.Texture>(t: T): T => {
        disposables.textures.push(t);
        return t;
      };

      const maxAniso = renderer.capabilities.getMaxAnisotropy();

      const buildFinishMaterial = (preset: FurnitureFinishPreset): THREE.Material => {
        if (preset.isGlass) {
          if (isSoftwareGl) {
            return trackMat(
              new THREE.MeshStandardMaterial({
                color: '#1E252D',
                roughness: 0.08,
                metalness: 0.15,
                transparent: true,
                opacity: 0.44,
              })
            );
          }
          return trackMat(
            new THREE.MeshPhysicalMaterial({
              color: '#202832',
              roughness: 0.07,
              metalness: 0.05,
              transmission: 0.62,
              transparent: true,
              opacity: 0.56,
              ior: 1.5,
              thickness: 0.014,
              reflectivity: 0.75,
            })
          );
        }

        if (preset.isWood && preset.woodKind) {
          const { map, roughnessMap } = createWoodTextures(
            preset.woodKind,
            maxAniso
          );
          trackTex(map);
          trackTex(roughnessMap);
          return trackMat(
            new THREE.MeshStandardMaterial({
              map,
              roughnessMap,
              roughness: preset.roughness,
              metalness: preset.metalness,
            })
          );
        }

        return trackMat(
          new THREE.MeshStandardMaterial({
            color: preset.hex,
            roughness: preset.roughness,
            metalness: preset.metalness,
          })
        );
      };

      const caissonMainMat = buildFinishMaterial(caissonFinish);
      const caissonSolidFallbackMat = caissonFinish.isGlass
        ? trackMat(
            new THREE.MeshStandardMaterial({
              color: '#18181B',
              roughness: 0.45,
              metalness: 0.2,
            })
          )
        : caissonMainMat;

      const doorMainMat = buildFinishMaterial(doorFinish);

      const blackAluFrameMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#141416',
          roughness: 0.28,
          metalness: 0.82,
        })
      );

      const goldHardwareMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#D4AF37',
          roughness: 0.24,
          metalness: 0.88,
        })
      );

      const aluRailMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#C7C9CC',
          roughness: 0.3,
          metalness: 0.84,
        })
      );

      const hdfBackMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: caissonFinish.id === 'noir_mat' || caissonFinish.id === 'noyer_fonce' ? '#2A2520' : '#E7E2D8',
          roughness: 0.82,
          metalness: 0.0,
        })
      );

      const seamEdgeMat = trackMat(
        new THREE.LineBasicMaterial({
          color: caissonFinish.edgeHex,
          transparent: true,
          opacity: 0.42,
        })
      );

      const addBoard = (
        parent: THREE.Object3D,
        wMm: number,
        hMm: number,
        dMm: number,
        xMm: number,
        yMm: number,
        zMm: number,
        mat: THREE.Material,
        withEdgeLines = true
      ) => {
        const w = Math.max(0.002, wMm * MM);
        const h = Math.max(0.002, hMm * MM);
        const d = Math.max(0.002, dMm * MM);
        const geo = trackGeo(new THREE.BoxGeometry(w, h, d));
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(xMm * MM, yMm * MM, zMm * MM);
        mesh.castShadow = !isSoftwareGl;
        mesh.receiveShadow = !isSoftwareGl;
        parent.add(mesh);

        if (withEdgeLines && !caissonFinish.isGlass) {
          const edgesGeo = trackGeo(new THREE.EdgesGeometry(geo, 35));
          const lines = new THREE.LineSegments(edgesGeo, seamEdgeMat);
          mesh.add(lines);
        }
        return mesh;
      };

      // Glass Vitrine Door or Shelf helper (black aluminum frame + smoked glass)
      const addVitrineLeaf = (
        parent: THREE.Object3D,
        wMm: number,
        hMm: number,
        dMm: number,
        xMm: number,
        yMm: number,
        zMm: number,
        frameBarMm = 36
      ) => {
        const grp = new THREE.Group();
        grp.position.set(xMm * MM, yMm * MM, zMm * MM);

        const bar = Math.min(frameBarMm, Math.floor(Math.min(wMm, hMm) * 0.25));
        const glassW = Math.max(10, wMm - 2 * bar);
        const glassH = Math.max(10, hMm - 2 * bar);

        // 4 Black aluminum stiles & rails
        addBoard(grp, bar, hMm, dMm, -wMm / 2 + bar / 2, 0, 0, blackAluFrameMat, false);
        addBoard(grp, bar, hMm, dMm, wMm / 2 - bar / 2, 0, 0, blackAluFrameMat, false);
        addBoard(grp, glassW, bar, dMm, 0, hMm / 2 - bar / 2, 0, blackAluFrameMat, false);
        addBoard(grp, glassW, bar, dMm, 0, -hMm / 2 + bar / 2, 0, blackAluFrameMat, false);

        // Smoked glass center pane
        const paneGeo = trackGeo(
          new THREE.BoxGeometry(glassW * MM, glassH * MM, Math.max(5, dMm * 0.35) * MM)
        );
        const pane = new THREE.Mesh(paneGeo, doorFinish.isGlass ? doorMainMat : caissonMainMat);
        grp.add(pane);

        parent.add(grp);
        return grp;
      };

      const E = Math.max(10, thicknessMm);
      const safeL = Math.max(200, widthMm);
      const safeH = Math.max(200, heightMm);
      const safeP = Math.max(100, depthMm);
      const innerH = Math.max(20, safeH - 2 * E);
      const innerL = Math.max(20, safeL - 2 * E);

      const backDed = computeBackDeductionMm(backType, backMount, E);
      const slidingDed = doorSpec.mode === 'coulissante' ? 100 : 0;
      const interiorDepth = Math.max(40, safeP - slidingDed - backDed);

      // Z coordinates (center of furniture = 0; front face = +safeP/2, back face = -safeP/2)
      const backZ = -safeP / 2;
      const interiorStartZ = backZ + backDed;
      const interiorCenterZ = interiorStartZ + interiorDepth / 2;

      const safePlinthe =
        !isNicheAssembly && Number.isFinite(plintheHeightMm) && plintheHeightMm > 0
          ? Math.round(plintheHeightMm)
          : 0;
      furnitureGroup.position.y = safePlinthe * MM;

      const totalModulesW = moduleSpecs.reduce((s, m) => s + m.modW, 0) || safeL;
      const moduleGap = moduleSpecs.length > 1 ? 1.5 : 0;
      let cursorModX = -totalModulesW / 2;

      // Optional recessed 100mm plinth (baffled toe-kick sitting flush on floor y=0)
      if (safePlinthe > 0) {
        const plinthSetback = Math.min(60, Math.round(safeP * 0.14));
        const plinthDepth = Math.max(80, safeP - plinthSetback);
        const plinthMat = caissonFinish.isGlass ? blackAluFrameMat : caissonSolidFallbackMat;
        // Front toe-kick fascia
        addBoard(
          furnitureGroup,
          totalModulesW,
          safePlinthe,
          E,
          0,
          -safePlinthe / 2,
          safeP / 2 - plinthSetback - E / 2,
          plinthMat,
          true
        );
        // Back rail & side returns for realistic 3D side inspection
        addBoard(
          furnitureGroup,
          totalModulesW,
          safePlinthe,
          E,
          0,
          -safePlinthe / 2,
          -safeP / 2 + E / 2,
          plinthMat,
          false
        );
        addBoard(
          furnitureGroup,
          E,
          safePlinthe,
          plinthDepth,
          -totalModulesW / 2 + E / 2,
          -safePlinthe / 2,
          -plinthSetback / 2,
          plinthMat,
          true
        );
        addBoard(
          furnitureGroup,
          E,
          safePlinthe,
          plinthDepth,
          totalModulesW / 2 - E / 2,
          -safePlinthe / 2,
          -plinthSetback / 2,
          plinthMat,
          true
        );
      }

      // === COIN L (ANGLE 90°) 3D ARCHITECTURE ===
      if (caissonShape === 'angle_l') {
        const L1 = Math.max(safeP + 200, safeL);
        const L2 = Math.max(safeP + 200, secondWidthMm > 0 ? secondWidthMm : safeL);
        const isLeft = cornerOrientation !== 'right';
        const structureMat = caissonFinish.isGlass
          ? blackAluFrameMat
          : caissonSolidFallbackMat;

        // Helper: extruded horizontal L-panel (2D shape in local X/Y, extruded along +Z then rotated X -90deg -> Y up)
        // Outer corner at local (0, 0) in X-Z plan (back-left if isLeft, back-right if !isLeft), centered on bounding box
        const cxOffset = -L1 / 2;
        const czOffset = -L2 / 2;
        const addLPanel = (
          yCenterMm: number,
          thicknessPanelMm: number,
          panelL1: number,
          panelL2: number,
          panelP: number,
          offsetX: number,
          offsetZ: number,
          mat: THREE.Material,
          withEdgeLines = true
        ) => {
          const shape = new THREE.Shape();
          // Note: after rotateX(-PI/2), shape (x, y) maps to world (x, z = -y)
          // So to put back wall at z = -L2/2 (negative Z), shape y is +L2/2!
          const zBack = czOffset + offsetZ;
          const xStart = isLeft ? cxOffset + offsetX : -cxOffset - offsetX;
          const dirX = isLeft ? 1 : -1;
          const toShapeY = (worldZ: number) => -worldZ;

          shape.moveTo(xStart, toShapeY(zBack));
          shape.lineTo(xStart + dirX * panelL1, toShapeY(zBack));
          shape.lineTo(xStart + dirX * panelL1, toShapeY(zBack + panelP));
          shape.lineTo(xStart + dirX * panelP, toShapeY(zBack + panelP));
          shape.lineTo(xStart + dirX * panelP, toShapeY(zBack + panelL2));
          shape.lineTo(xStart, toShapeY(zBack + panelL2));
          shape.closePath();

          const geo = trackGeo(
            new THREE.ExtrudeGeometry(shape, {
              depth: Math.max(0.004, thicknessPanelMm * MM),
              bevelEnabled: false,
            })
          );
          geo.rotateX(-Math.PI / 2);
          const mesh = new THREE.Mesh(geo, mat);
          mesh.position.y = (yCenterMm - thicknessPanelMm / 2) * MM;
          mesh.castShadow = !isSoftwareGl;
          mesh.receiveShadow = !isSoftwareGl;
          furnitureGroup.add(mesh);

          if (withEdgeLines && !caissonFinish.isGlass) {
            const edgesGeo = trackGeo(new THREE.EdgesGeometry(geo, 30));
            const lines = new THREE.LineSegments(edgesGeo, seamEdgeMat);
            mesh.add(lines);
          }
          return mesh;
        };

        // Optional recessed 100mm L-shaped plinth
        if (safePlinthe > 0) {
          const ps = Math.min(55, Math.round(safeP * 0.12));
          const pMat = caissonFinish.isGlass ? blackAluFrameMat : caissonSolidFallbackMat;
          addLPanel(-safePlinthe / 2, safePlinthe, L1 - ps, L2 - ps, safeP - ps, isLeft ? ps * 0.4 : ps * 0.4, ps * 0.4, pMat, true);
        }

        // Strict workshop rule: 2 FULL L-shaped panels (Fond bas + Plafond / Fond haut, NO traverses)
        addLPanel(E / 2, E, L1, L2, safeP, 0, 0, structureMat);
        addLPanel(safeH - E / 2, E, L1, L2, safeP, 0, 0, structureMat);

        const xCorner = isLeft ? cxOffset : -cxOffset;
        const dirX = isLeft ? 1 : -1;
        const zBack = czOffset;

        // Exterior upright at far end of Wing 1 (x = xCorner + dirX * (L1 - E/2))
        addBoard(
          furnitureGroup,
          E,
          innerH,
          safeP,
          xCorner + dirX * (L1 - E / 2),
          safeH / 2,
          zBack + safeP / 2,
          structureMat
        );

        // Exterior upright at far end of Wing 2 (z = zBack + L2 - E/2)
        addBoard(
          furnitureGroup,
          safeP,
          innerH,
          E,
          xCorner + dirX * (safeP / 2),
          safeH / 2,
          zBack + L2 - E / 2,
          structureMat
        );

        // 2 Rear corner junction uprights (100mm wide)
        addBoard(
          furnitureGroup,
          100,
          innerH,
          E,
          xCorner + dirX * (50 + E),
          safeH / 2,
          zBack + E / 2,
          structureMat
        );
        addBoard(
          furnitureGroup,
          E,
          innerH,
          100,
          xCorner + dirX * (E / 2),
          safeH / 2,
          zBack + 50 + E,
          structureMat
        );

        // Optional back panels on both rear walls
        if (backType !== 'none') {
          const bThick =
            backType === 'panneau_18mm' ? E : backType === 'panneau_8mm' ? 8 : 5;
          const bMat = backType === 'hdf_5mm' ? hdfBackMat : structureMat;
          const backH = backType === 'panneau_18mm' ? innerH : safeH - 4;
          const b1W = backType === 'panneau_18mm' ? Math.max(80, L1 - E) : Math.max(80, L1 - 4);
          const b2W = backType === 'panneau_18mm' ? Math.max(80, L2 - E) : Math.max(80, L2 - 4);
          addBoard(
            furnitureGroup,
            b1W,
            backH,
            bThick,
            xCorner + dirX * (b1W / 2),
            safeH / 2,
            zBack + bThick / 2,
            bMat,
            false
          );
          addBoard(
            furnitureGroup,
            bThick,
            backH,
            b2W,
            xCorner + dirX * (bThick / 2),
            safeH / 2,
            zBack + b2W / 2,
            bMat,
            false
          );
        }

        // Shelves in Coin L: either extruded L-shaped OR straight per wing
        const firstCol = moduleSpecs[0]?.cols[0];
        if (cornerShelfMode === 'per_wing') {
          const w1Count = Math.max(0, Math.round(wing1ShelfCount ?? firstCol?.shelves ?? 0));
          const w2Count = Math.max(0, Math.round(wing2ShelfCount ?? 0));
          const w1Len = Math.max(60, L1 - safeP - E);
          const w2Len = Math.max(60, L2 - safeP - E);

          // Wing 1 divider separating corner from straight bay
          addBoard(
            furnitureGroup,
            E,
            innerH,
            interiorDepth,
            xCorner + dirX * (safeP + E / 2),
            safeH / 2,
            zBack + backDed + interiorDepth / 2,
            structureMat
          );
          // Wing 2 divider separating corner from straight bay
          addBoard(
            furnitureGroup,
            interiorDepth,
            innerH,
            E,
            xCorner + dirX * (backDed + interiorDepth / 2),
            safeH / 2,
            zBack + safeP + E / 2,
            structureMat
          );

          const w1Layout = computeShelfLayoutMm(innerH, w1Count, E, wing1ShelfClearancesMm);
          w1Layout.centersFromBottomMm.forEach((cy) => {
            const clampedY = E + Math.max(E / 2, Math.min(innerH - E / 2, cy));
            addBoard(
              furnitureGroup,
              w1Len,
              E,
              interiorDepth,
              xCorner + dirX * (safeP + E + w1Len / 2),
              clampedY,
              zBack + backDed + interiorDepth / 2,
              caissonFinish.isGlass ? caissonMainMat : caissonSolidFallbackMat,
              !caissonFinish.isGlass
            );
          });

          const w2Layout = computeShelfLayoutMm(innerH, w2Count, E, wing2ShelfClearancesMm);
          w2Layout.centersFromBottomMm.forEach((cy) => {
            const clampedY = E + Math.max(E / 2, Math.min(innerH - E / 2, cy));
            addBoard(
              furnitureGroup,
              interiorDepth,
              E,
              w2Len,
              xCorner + dirX * (backDed + interiorDepth / 2),
              clampedY,
              zBack + safeP + E + w2Len / 2,
              caissonFinish.isGlass ? caissonMainMat : caissonSolidFallbackMat,
              !caissonFinish.isGlass
            );
          });
        } else {
          const lShelves = firstCol?.shelves ?? 0;
          const lLayout = computeShelfLayoutMm(
            innerH,
            lShelves,
            E,
            firstCol?.shelfClearancesMm
          );
          const sL1 = Math.max(120, L1 - backDed - E);
          const sL2 = Math.max(120, L2 - backDed - E);
          const sP = Math.max(80, safeP - backDed);
          lLayout.centersFromBottomMm.forEach((cy) => {
            const clampedY = E + Math.max(E / 2, Math.min(innerH - E / 2, cy));
            addLPanel(
              clampedY,
              caissonFinish.isGlass ? Math.min(10, E) : E,
              sL1,
              sL2,
              sP,
              backDed,
              backDed,
              caissonFinish.isGlass ? caissonMainMat : caissonSolidFallbackMat,
              !caissonFinish.isGlass
            );
          });
        }

        // Contact shadow & camera framing for L-corner
        shadowPlane.scale.set(
          Math.max(1.5, L1 * MM * 1.4),
          Math.max(1.5, L2 * MM * 1.4),
          1
        );
        const totalH = safeH + safePlinthe;
        const boxMax = Math.max(L1 * MM, L2 * MM, totalH * MM);
        const targetY = totalH * MM * 0.48;
        const dist = Math.max(2.1, boxMax * 1.55);
        controls.target.set(0, targetY, 0);
        camera.position.set(
          (isLeft ? 1 : -1) * dist * 0.72,
          targetY + dist * 0.42,
          dist * 0.92
        );
        eng.initialTarget.copy(controls.target);
        eng.initialCamPos.copy(camera.position);
        controls.update();
        eng.requestRender();
        return;
      }

      moduleSpecs.forEach((mod, mIdx) => {
        const modCenterX = cursorModX + mod.modW / 2;
        const effectiveModW = mod.modW - (moduleSpecs.length > 1 ? moduleGap : 0);
        const modInnerW = Math.max(20, effectiveModW - 2 * E);

        // Frame panels: Niche (Top/Bottom full W, sides inset) vs Standard (Sides full H, Top/Bottom inset)
        const structureMat = caissonFinish.isGlass
          ? blackAluFrameMat
          : caissonSolidFallbackMat;

        if (isNicheAssembly) {
          // Bottom & Top full width
          addBoard(furnitureGroup, effectiveModW, E, safeP, modCenterX, E / 2, 0, structureMat);
          addBoard(furnitureGroup, effectiveModW, E, safeP, modCenterX, safeH - E / 2, 0, structureMat);
          // Left & Right sides inset
          addBoard(furnitureGroup, E, innerH, safeP, modCenterX - effectiveModW / 2 + E / 2, safeH / 2, 0, structureMat);
          addBoard(furnitureGroup, E, innerH, safeP, modCenterX + effectiveModW / 2 - E / 2, safeH / 2, 0, structureMat);
        } else {
          // Sides full height
          addBoard(furnitureGroup, E, safeH, safeP, modCenterX - effectiveModW / 2 + E / 2, safeH / 2, 0, structureMat);
          addBoard(furnitureGroup, E, safeH, safeP, modCenterX + effectiveModW / 2 - E / 2, safeH / 2, 0, structureMat);
          // Bottom & Top inset
          addBoard(furnitureGroup, modInnerW, E, safeP, modCenterX, E / 2, 0, structureMat);
          addBoard(furnitureGroup, modInnerW, E, safeP, modCenterX, safeH - E / 2, 0, structureMat);
        }

        // Back panel for this module
        if (backType === 'panneau_18mm') {
          addBoard(
            furnitureGroup,
            modInnerW,
            innerH,
            E,
            modCenterX,
            safeH / 2,
            backZ + E / 2,
            structureMat
          );
        } else if (backType === 'panneau_8mm') {
          const isRainure = backMount === 'rainure';
          const zBack8 = isRainure ? backZ + E + 4 : backZ + 4;
          const bw = isRainure ? modInnerW + 8 : effectiveModW - 4;
          const bh = isRainure ? innerH + 8 : safeH - 4;
          addBoard(
            furnitureGroup,
            bw,
            bh,
            8,
            modCenterX,
            safeH / 2,
            zBack8,
            structureMat
          );
        } else if (backType === 'hdf_5mm') {
          const zHdf = backMount === 'applique' ? backZ + 2.5 : backZ + 3;
          addBoard(
            furnitureGroup,
            effectiveModW - 4,
            safeH - 4,
            5,
            modCenterX,
            safeH / 2,
            zHdf,
            hdfBackMat,
            false
          );
        }

        // Interior bays, dividers, drawers, rails & shelves
        let bayCursorX = modCenterX - modInnerW / 2;

        mod.cols.forEach((col, localIdx) => {
          const bayW = mod.bayWidths[localIdx] ?? modInnerW / mod.cols.length;
          const bayCenterX = bayCursorX + bayW / 2;

          // Drawer zone
          const drawerZoneH =
            col.drawers > 0
              ? Math.min(Math.round(innerH * 0.55), col.drawers * 200)
              : 0;
          const drawerStartBottomY = E;

          if (col.drawers > 0) {
            const singleH = drawerZoneH / col.drawers;
            const drawerFrontW = Math.max(40, bayW - 6);
            const drawerFrontH = Math.max(35, singleH - 6);
            const drawerBoxDepth = Math.max(80, Math.min(480, interiorDepth - 36));
            const drawerBoxSideH = Math.max(30, drawerFrontH - 36);
            const drawerBoxInnerW = Math.max(30, drawerFrontW - 30);
            const drawerFrontZ = interiorStartZ + interiorDepth - E / 2;

            for (let d = 0; d < col.drawers; d += 1) {
              const dyCenter =
                drawerStartBottomY + d * singleH + singleH / 2;

              const drawerGrp = new THREE.Group();
              const restZ = drawerFrontZ * MM;
              drawerGrp.position.set(bayCenterX * MM, dyCenter * MM, restZ);
              const drIndex = eng.drawers.length;
              drawerGrp.userData = {
                interactiveType: 'drawer',
                interactiveIndex: drIndex,
              };

              // Drawer front (at local z=0)
              addBoard(
                drawerGrp,
                drawerFrontW,
                drawerFrontH,
                E,
                0,
                0,
                0,
                caissonSolidFallbackMat
              );

              // Gold drawer handle
              const hW = Math.min(180, drawerFrontW * 0.42);
              addBoard(
                drawerGrp,
                hW,
                10,
                14,
                0,
                0,
                E / 2 + 7,
                goldHardwareMat,
                false
              );

              // Drawer box sides, back & bottom extending backward (-Z locally)
              const boxCenterZ = -E / 2 - drawerBoxDepth / 2;
              const boxYOffset = -Math.max(0, (drawerFrontH - drawerBoxSideH) * 0.2);
              addBoard(
                drawerGrp,
                14,
                drawerBoxSideH,
                drawerBoxDepth,
                -drawerBoxInnerW / 2 + 7,
                boxYOffset,
                boxCenterZ,
                caissonSolidFallbackMat
              );
              addBoard(
                drawerGrp,
                14,
                drawerBoxSideH,
                drawerBoxDepth,
                drawerBoxInnerW / 2 - 7,
                boxYOffset,
                boxCenterZ,
                caissonSolidFallbackMat
              );
              addBoard(
                drawerGrp,
                Math.max(20, drawerBoxInnerW - 28),
                drawerBoxSideH,
                14,
                0,
                boxYOffset,
                -E / 2 - drawerBoxDepth + 7,
                caissonSolidFallbackMat
              );
              addBoard(
                drawerGrp,
                drawerBoxInnerW - 10,
                5,
                drawerBoxDepth - 6,
                0,
                boxYOffset - drawerBoxSideH / 2 + 2.5,
                boxCenterZ,
                hdfBackMat,
                false
              );

              furnitureGroup.add(drawerGrp);
              eng.drawers.push({
                object: drawerGrp,
                restZ,
                slideDeltaZ: Math.min(0.38, drawerBoxDepth * MM * 0.72),
                currentProgress: allOpen ? 1 : 0,
                targetProgress: allOpen ? 1 : 0,
              });
            }
          }

          // Upper zone above drawers
          const upperBottomY = E + drawerZoneH;
          const upperH = Math.max(40, safeH - E - upperBottomY);

          // Hanging rails (Tringles)
          if (col.rails > 0) {
            for (let r = 0; r < col.rails; r += 1) {
              const fracFromTop = r === 0 ? 0.14 : 0.54;
              const railY = upperBottomY + upperH * (1 - fracFromTop);
              const railLen = Math.max(30, bayW - 14);
              const cylGeo = trackGeo(
                new THREE.CylinderGeometry(0.011, 0.011, railLen * MM, 16)
              );
              const railMesh = new THREE.Mesh(cylGeo, goldHardwareMat);
              railMesh.rotation.z = Math.PI / 2;
              railMesh.position.set(
                bayCenterX * MM,
                railY * MM,
                interiorCenterZ * MM
              );
              railMesh.castShadow = !isSoftwareGl;
              furnitureGroup.add(railMesh);

              // Left & right support sockets
              const sockGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 12));
              const sockL = new THREE.Mesh(sockGeo, goldHardwareMat);
              sockL.rotation.z = Math.PI / 2;
              sockL.position.set((bayCenterX - railLen / 2) * MM, railY * MM, interiorCenterZ * MM);
              furnitureGroup.add(sockL);

              const sockR = new THREE.Mesh(sockGeo, goldHardwareMat);
              sockR.rotation.z = Math.PI / 2;
              sockR.position.set((bayCenterX + railLen / 2) * MM, railY * MM, interiorCenterZ * MM);
              furnitureGroup.add(sockR);
            }
          }

          // Shelves (supports exact custom shelfClearancesMm per column)
          if (col.shelves > 0) {
            const layout = computeShelfLayoutMm(
              upperH,
              col.shelves,
              E,
              col.shelfClearancesMm
            );
            layout.centersFromBottomMm.forEach((cy) => {
              const clampedCy = Math.max(E / 2, Math.min(upperH - E / 2, cy));
              const sy = upperBottomY + clampedCy;
              if (caissonFinish.isGlass) {
                addBoard(
                  furnitureGroup,
                  bayW,
                  Math.min(10, E),
                  interiorDepth - 4,
                  bayCenterX,
                  sy,
                  interiorCenterZ,
                  caissonMainMat,
                  false
                );
              } else {
                addBoard(
                  furnitureGroup,
                  bayW,
                  E,
                  interiorDepth,
                  bayCenterX,
                  sy,
                  interiorCenterZ,
                  caissonSolidFallbackMat
                );
              }
            });
          }

          bayCursorX += bayW;

          // Intermediate vertical divider between bays in this module
          if (localIdx < mod.cols.length - 1) {
            addBoard(
              furnitureGroup,
              E,
              innerH,
              interiorDepth,
              bayCursorX + E / 2,
              safeH / 2,
              interiorCenterZ,
              structureMat
            );
            bayCursorX += E;
          }
        });

        cursorModX += mod.modW;
      });

      // Doors Layer
      if (doorSpec.mode === 'battante') {
        const isInset = doorSpec.mount === 'encastree';
        const spanW = isInset ? innerL : safeL;
        const spanH = isInset ? innerH : safeH;
        const stepW =
          (spanW - doorSpec.count * doorSpec.gapMm) / doorSpec.count;
        const dh = Math.max(40, spanH - doorSpec.gapMm);
        const startX = -spanW / 2;
        const startY = isInset ? E : 0;
        const doorZ = isInset
          ? safeP / 2 - E / 2 - 2
          : safeP / 2 + E / 2 + 2;

        for (let i = 0; i < doorSpec.count; i += 1) {
          const dw = Math.max(40, stepW);
          const dxLeft =
            startX + doorSpec.gapMm / 2 + i * (stepW + doorSpec.gapMm);
          const dyBottom = startY + doorSpec.gapMm / 2;
          const doorIdx = eng.doors.length;

          if (doorSpec.opening === 'flap_down') {
            const pivot = new THREE.Group();
            pivot.position.set(
              (dxLeft + dw / 2) * MM,
              dyBottom * MM,
              doorZ * MM
            );
            pivot.userData = {
              interactiveType: 'door',
              interactiveIndex: doorIdx,
            };

            if (doorFinish.isGlass) {
              addVitrineLeaf(pivot, dw, dh, E, 0, dh / 2, 0);
            } else {
              addBoard(pivot, dw, dh, E, 0, dh / 2, 0, doorMainMat);
            }

            // Horizontal gold handle near top
            const handleW = Math.min(220, Math.max(80, dw * 0.28));
            addBoard(
              pivot,
              handleW,
              12,
              18,
              0,
              dh - 32,
              E / 2 + 9,
              goldHardwareMat,
              false
            );

            // Hinge barrels along bottom inner edge
            for (let h = 0; h < doorSpec.hingesPerDoor; h += 1) {
              const hx =
                -dw / 2 +
                60 +
                (h * Math.max(20, dw - 120)) /
                  Math.max(1, doorSpec.hingesPerDoor - 1);
              addBoard(
                pivot,
                22,
                10,
                12,
                hx,
                14,
                -E / 2 - 4,
                goldHardwareMat,
                false
              );
            }

            furnitureGroup.add(pivot);
            const targetDelta = Math.PI * 0.48;
            pivot.rotation.x = allOpen ? targetDelta : 0;
            eng.doors.push({
              kind: 'battante_flap',
              object: pivot,
              restPos: pivot.position.clone(),
              targetDelta,
              currentProgress: allOpen ? 1 : 0,
              targetProgress: allOpen ? 1 : 0,
            });
          } else {
            const hingeLeft =
              doorSpec.opening === 'left'
                ? true
                : doorSpec.opening === 'right'
                  ? false
                  : doorSpec.count === 1
                    ? true
                    : i % 2 === 0;

            const pivotX = hingeLeft ? dxLeft : dxLeft + dw;
            const leafOffsetX = hingeLeft ? dw / 2 : -dw / 2;

            const pivot = new THREE.Group();
            pivot.position.set(
              pivotX * MM,
              (dyBottom + dh / 2) * MM,
              doorZ * MM
            );
            pivot.userData = {
              interactiveType: 'door',
              interactiveIndex: doorIdx,
            };

            if (doorFinish.isGlass) {
              addVitrineLeaf(pivot, dw, dh, E, leafOffsetX, 0, 0);
            } else {
              addBoard(pivot, dw, dh, E, leafOffsetX, 0, 0, doorMainMat);
            }

            // Vertical gold handle near opening edge
            const handleX = hingeLeft ? dw - 28 : -(dw - 28);
            const handleH = Math.min(260, Math.max(90, dh * 0.16));
            addBoard(
              pivot,
              12,
              handleH,
              20,
              handleX,
              0,
              E / 2 + 10,
              goldHardwareMat,
              false
            );

            // Hinge cylinders along hinge edge (inside)
            for (let h = 0; h < doorSpec.hingesPerDoor; h += 1) {
              const hy =
                -dh / 2 +
                80 +
                (h * Math.max(40, dh - 160)) /
                  Math.max(1, doorSpec.hingesPerDoor - 1);
              addBoard(
                pivot,
                16,
                26,
                12,
                hingeLeft ? 16 : -16,
                hy,
                -E / 2 - 4,
                goldHardwareMat,
                false
              );
            }

            furnitureGroup.add(pivot);
            const targetDelta = hingeLeft ? -Math.PI * 0.52 : Math.PI * 0.52;
            pivot.rotation.y = allOpen ? targetDelta : 0;
            eng.doors.push({
              kind: 'battante_y',
              object: pivot,
              restPos: pivot.position.clone(),
              targetDelta,
              currentProgress: allOpen ? 1 : 0,
              targetProgress: allOpen ? 1 : 0,
            });
          }
        }
      } else if (doorSpec.mode === 'coulissante') {
        // Aluminum Top & Bottom Sliding Rails inside the 100mm front zone
        const railZ = safeP / 2 - 44;
        addBoard(
          furnitureGroup,
          innerL,
          22,
          76,
          0,
          safeH - E - 11,
          railZ,
          aluRailMat,
          false
        );
        addBoard(
          furnitureGroup,
          innerL,
          20,
          76,
          0,
          E + 10,
          railZ,
          aluRailMat,
          false
        );

        const dw = doorSpec.doorW;
        const dh = doorSpec.doorH;
        const stepX =
          doorSpec.count > 1 ? (innerL - dw) / (doorSpec.count - 1) : 0;
        const leftStart = -innerL / 2;

        for (let i = 0; i < doorSpec.count; i += 1) {
          const cx = leftStart + i * stepX + dw / 2;
          const isFrontTrack = i % 2 === 0;
          const doorZ = isFrontTrack ? safeP / 2 - 24 : safeP / 2 - 58;
          const doorIdx = eng.doors.length;

          const leafGroup = new THREE.Group();
          const restPos = new THREE.Vector3(
            cx * MM,
            (safeH / 2) * MM,
            doorZ * MM
          );
          leafGroup.position.copy(restPos);
          leafGroup.userData = {
            interactiveType: 'door',
            interactiveIndex: doorIdx,
          };

          if (doorFinish.isGlass) {
            addVitrineLeaf(leafGroup, dw, dh, E, 0, 0, 0);
          } else {
            addBoard(leafGroup, dw, dh, E, 0, 0, 0, doorMainMat);
          }

          // Vertical recessed gold profile grip
          const handleX = i === doorSpec.count - 1 ? dw / 2 - 20 : -dw / 2 + 20;
          addBoard(
            leafGroup,
            10,
            Math.min(340, dh * 0.24),
            12,
            handleX,
            0,
            E / 2 + 5,
            goldHardwareMat,
            false
          );

          // Calculate intuitive slide direction so front leaf glides over rear leaf cleanly
          const maxLeft = -innerL / 2 + dw / 2;
          const maxRight = innerL / 2 - dw / 2;
          const slideTargetX =
            i % 2 === 0
              ? Math.min(maxRight - cx, dw * 0.85)
              : Math.max(maxLeft - cx, -dw * 0.85);

          if (allOpen) {
            leafGroup.position.x = restPos.x + slideTargetX * MM;
          }

          furnitureGroup.add(leafGroup);
          eng.doors.push({
            kind: 'coulissante',
            object: leafGroup,
            restPos,
            targetDelta: slideTargetX * MM,
            currentProgress: allOpen ? 1 : 0,
            targetProgress: allOpen ? 1 : 0,
          });
        }
      }

      // Scale radial contact shadow nicely beneath furniture
      shadowPlane.scale.set(
        Math.max(1.2, safeL * MM * 1.45),
        Math.max(0.9, safeP * MM * 2.2),
        1
      );

      // Fit camera nicely when dimensions change substantially or on first build
      const totalH = safeH + safePlinthe;
      const boxMax = Math.max(safeL * MM, totalH * MM, safeP * MM);
      const targetY = (totalH * MM) * 0.5;
      const dist = Math.max(1.8, boxMax * 1.68);
      controls.target.set(0, targetY, 0);
      camera.position.set(dist * 0.52, targetY + dist * 0.28, dist * 0.96);
      eng.initialTarget.copy(controls.target);
      eng.initialCamPos.copy(camera.position);
      controls.update();

      eng.requestRender();
    }, [
      widthMm,
      heightMm,
      depthMm,
      thicknessMm,
      isNicheAssembly,
      backType,
      backMount,
      moduleSpecs,
      doorSpec,
      caissonFinish,
      doorFinish,
      plintheHeightMm,
      caissonShape,
      secondWidthMm,
      cornerOrientation,
      cornerShelfMode,
      wing1ShelfCount,
      wing2ShelfCount,
      wing1ShelfClearancesMm,
      wing2ShelfClearancesMm,
    ]);

    // 3. Respond to global Open/Close toggle smoothly without rebuilding geometry
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      const target = allOpen ? 1 : 0;
      eng.doors.forEach((d) => {
        d.targetProgress = target;
      });
      eng.drawers.forEach((dr) => {
        dr.targetProgress = target;
      });
      eng.requestRender();
    }, [allOpen]);

    // 4. Imperative HD PNG Export & Camera Reset API
    useImperativeHandle(ref, () => ({
      resetCamera: () => {
        const eng = engineRef.current;
        if (!eng) return;
        eng.camera.position.copy(eng.initialCamPos);
        eng.controls.target.copy(eng.initialTarget);
        eng.controls.update();
        eng.requestRender();
      },
      exportHighResPng: (meta: Export3DImageMeta) => {
        const eng = engineRef.current;
        if (!eng) return;

        // Render fresh frame synchronously
        eng.renderer.render(eng.scene, eng.camera);
        const glCanvas = eng.renderer.domElement;

        const outW = 1600;
        const outH = 1080;
        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Obsidian Studio Background
        ctx.fillStyle = '#141311';
        ctx.fillRect(0, 0, outW, outH);

        // Top Gold Accent Hairline
        ctx.fillStyle = '#D4AF37';
        ctx.fillRect(0, 0, outW, 6);

        // Header Area
        ctx.fillStyle = '#1C1A16';
        ctx.fillRect(0, 6, outW, 118);

        // SK KOUZINA Atelier Monogram Badge
        ctx.fillStyle = '#141311';
        ctx.strokeStyle = '#D4AF37';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(44, 28, 72, 72, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#D4AF37';
        ctx.font = 'bold 28px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const initials = (meta.workshopName || 'AT')
          .trim()
          .split(/\s+/)
          .map((w) => w[0] || '')
          .join('')
          .slice(0, 2)
          .toUpperCase() || 'AT';
        ctx.fillText(initials, 80, 65);

        // Workshop Brand Name & Subtitle
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
        ctx.fillText(meta.workshopName || 'ATELIER SUR MESURE', 134, 58);

        ctx.fillStyle = '#D4AF37';
        ctx.font = '600 16px system-ui, -apple-system, sans-serif';
        ctx.fillText(
          meta.workshopSubtitle || 'Cuisine & Dressing sur mesure',
          134,
          86
        );

        // Right Header: Project Title & Exact Dimensions
        ctx.textAlign = 'right';
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
        ctx.fillText(meta.title, outW - 44, 56);

        ctx.fillStyle = '#E6C58D';
        ctx.font = 'bold 19px monospace';
        ctx.fillText(meta.dimensionsText, outW - 44, 88);

        // Subtle Divider
        ctx.fillStyle = '#2E2B25';
        ctx.fillRect(0, 124, outW, 2);

        // Center 3D Render Snapshot (contain fit)
        const stageX = 32;
        const stageY = 136;
        const stageW = outW - 64;
        const stageH = outH - 252;

        const srcAspect = glCanvas.width / Math.max(1, glCanvas.height);
        const dstAspect = stageW / stageH;
        let drawW = stageW;
        let drawH = stageH;
        if (srcAspect > dstAspect) {
          drawH = stageW / srcAspect;
        } else {
          drawW = stageH * srcAspect;
        }
        const drawX = stageX + (stageW - drawW) / 2;
        const drawY = stageY + (stageH - drawH) / 2;

        ctx.drawImage(glCanvas, drawX, drawY, drawW, drawH);

        // Bottom Spec Footer Bar
        const footY = outH - 104;
        ctx.fillStyle = '#1C1A16';
        ctx.fillRect(0, footY, outW, 104);
        ctx.fillStyle = '#2E2B25';
        ctx.fillRect(0, footY, outW, 2);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#A8A398';
        ctx.font = '600 14px system-ui, sans-serif';
        ctx.fillText('FINITION & MATÉRIAUX', 44, footY + 34);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 19px system-ui, sans-serif';
        ctx.fillText(meta.finishText, 44, footY + 64);

        ctx.textAlign = 'center';
        ctx.fillStyle = '#A8A398';
        ctx.font = '600 14px system-ui, sans-serif';
        ctx.fillText('CONFIGURATION & FERRAGE', outW / 2 + 40, footY + 34);

        ctx.fillStyle = '#E6C58D';
        ctx.font = '600 18px system-ui, sans-serif';
        ctx.fillText(meta.hardwareText, outW / 2 + 40, footY + 64);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#D4AF37';
        ctx.font = 'bold 18px system-ui, sans-serif';
        ctx.fillText(
          meta.workshopPhone
            ? `Tél: ${meta.workshopPhone}`
            : meta.workshopName || 'Atelier Sur Mesure',
          outW - 44,
          footY + 56
        );

        const dataUrl = canvas.toDataURL('image/png');
        const slug = meta.title
          .replace(/[^a-zA-Z0-9_-]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 40);
        const link = document.createElement('a');
        link.href = dataUrl;
        link.download = `SK_KOUZINA_3D_${slug || 'Meuble'}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      },
    }));

    return (
      <div
        ref={containerRef}
        className="w-full h-[340px] sm:h-[360px] rounded-lg overflow-hidden bg-[#141311] select-none touch-none"
        aria-label="Aperçu 3D interactif du meuble"
      />
    );
  }
);

Furniture3DViewer.displayName = 'Furniture3DViewer';
