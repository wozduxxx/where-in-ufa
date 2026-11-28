"use client";

import { ContactShadows, OrbitControls, Outlines, useGLTF } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { models, type ModelConfig } from "./models";

// Мультяшные цвета по именам материалов из Blender
const COLORS: Record<string, string> = {
  white: "#F4F1EA",
  red: "#D2433B",
  glass: "#33405A",
  gold: "#E2B246",
  wood: "#7A4A2A",
  stone: "#D8D6CF",
  ground: "#DCDAD3",
  blue: "#2F57B8",
  relief: "#A79E8C",
  brick: "#B0482F",
  roof: "#4A5058",
};

// Трёхступенчатый градиент для мультяшного света: создаётся один раз на всё приложение
let gradient: THREE.DataTexture | null = null;
function toonGradient() {
  if (gradient) return gradient;
  const data = new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]);
  gradient = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  gradient.minFilter = THREE.NearestFilter;
  gradient.magFilter = THREE.NearestFilter;
  gradient.needsUpdate = true;
  return gradient;
}

// Материалы общие для всех моделей: повторное открытие карточки не пересоздаёт шейдеры
const toonCache = new Map<string, THREE.MeshToonMaterial>();
function toon(name: string) {
  let m = toonCache.get(name);
  if (!m) {
    m = new THREE.MeshToonMaterial({ color: COLORS[name] ?? "#ffffff", gradientMap: toonGradient() });
    toonCache.set(name, m);
  }
  return m;
}

function Model({ url, onLoaded }: { url: string; onLoaded: () => void }) {
  const { scene } = useGLTF(url);
  const meshes = useMemo(() => {
    const list: { geometry: THREE.BufferGeometry; material: THREE.Material; key: string; matrix: THREE.Matrix4 }[] = [];
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const name = (mesh.material as THREE.Material).name;
      list.push({ geometry: mesh.geometry, material: toon(name), key: mesh.uuid, matrix: mesh.matrixWorld.clone() });
    });
    return list;
  }, [scene]);
  // «готово» — когда модель реально на сцене, а не когда создан холст
  useEffect(() => onLoaded(), [onLoaded]);
  return (
    <group position={[0, -0.02, 0]}>
      {meshes.map((m) => (
        <mesh key={m.key} geometry={m.geometry} material={m.material} matrixAutoUpdate={false} matrix={m.matrix}>
          <Outlines thickness={0.025} color="#2F3237" angle={Math.PI / 5} />
        </mesh>
      ))}
    </group>
  );
}

/** Двигает DOM-реплику за проекцией якоря на модели и держит её внутри рамки, не на кнопках. */
function BubbleTracker({ bubble, anchor }: { bubble: RefObject<HTMLDivElement | null>; anchor: [number, number, number] }) {
  const { camera, size } = useThree();
  const a = useMemo(() => new THREE.Vector3(...anchor), [anchor]);
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const el = bubble.current;
    if (!el) return;
    v.copy(a).project(camera);
    const behind = v.z > 1;
    const x = ((v.x + 1) / 2) * size.width;
    const y = ((1 - v.y) / 2) * size.height;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    let left = x + 14;
    let side: "l" | "r" = "l";
    if (left + w > size.width - 8) {
      left = x - w - 14;
      side = "r";
    }
    left = Math.max(8, Math.min(size.width - w - 8, left));
    const top = Math.max(8, Math.min(size.height - h - 64, y - h - 6));
    el.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0)`;
    el.dataset.side = side;
    el.style.opacity = behind ? "0" : "1";
  });
  return null;
}

export type SceneApi = { reset: () => void };

export function ModelCanvas({
  config,
  autoRotate,
  bubble,
  apiRef,
  onReady,
}: {
  config: ModelConfig;
  autoRotate: boolean;
  bubble: RefObject<HTMLDivElement | null>;
  apiRef: RefObject<SceneApi | null>;
  onReady: () => void;
}) {
  const controls = useRef<OrbitControlsImpl>(null);
  useEffect(() => {
    apiRef.current = { reset: () => controls.current?.reset() };
  }, [apiRef]);
  return (
    <Canvas
      dpr={[1, 1.75]}
      camera={{ position: config.camera, fov: 34, near: 0.1, far: 90 }}
      gl={{ antialias: true, powerPreference: "low-power", alpha: true }}
      onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
      aria-label={`Трёхмерная модель ${config.title}, её можно вращать`}
    >
      <hemisphereLight args={["#ffffff", "#c9c3b4", 1.4]} />
      <directionalLight position={[6, 10, 6]} intensity={2.2} />
      <Model url={config.url} onLoaded={onReady} />
      <ContactShadows position={[0, 0.005, 0]} scale={config.shadowScale} blur={2.4} opacity={0.38} far={6} frames={1} resolution={512} color="#2f3237" />
      <OrbitControls
        ref={controls}
        target={config.target}
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        minDistance={config.minDistance}
        maxDistance={config.maxDistance}
        minPolarAngle={0.45}
        maxPolarAngle={1.45}
        autoRotate={autoRotate}
        autoRotateSpeed={0.6}
        makeDefault
      />
      <BubbleTracker bubble={bubble} anchor={config.anchor} />
    </Canvas>
  );
}

/** Подгрузить модель заранее (пока человек читает карточку): повторное открытие мгновенное. */
export function preloadModel(slug: string) {
  const c = models[slug];
  if (c) useGLTF.preload(c.url);
}
