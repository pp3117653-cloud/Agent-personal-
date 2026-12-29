import { useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Download, Box, AlertCircle } from 'lucide-react';
import * as THREE from 'three';
import type { Artifact } from '../../types/agent';
import { downloadDataUrl } from '../../utils/exporters';

interface Model3DRendererProps {
  artifact: Artifact;
}

export function Model3DRenderer({ artifact }: Model3DRendererProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const [animating, setAnimating] = useState(true);
  const [wireframe, setWireframe] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rotationHint, setRotationHint] = useState({ yaw: 1.05, pitch: 0.3, dist: 5.2 });

  const animRef = useRef(animating);
  animRef.current = animating;
  const orbitRef = useRef(rotationHint);
  orbitRef.current = rotationHint;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    setError(null);
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    } catch {
      setError('WebGL is unavailable in this browser context. Inspect the 3D scene script in the Code tab.');
      return;
    }

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 420;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = false;
    renderer.setClearColor(0x0f172a, 1);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x0f172a, 10, 26);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    cameraRef.current = camera;

    // Studio 3-point lighting
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 1.15);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(5, 8, 6);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x93c5fd, 0.65);
    rim.position.set(-5, 3, -5);
    scene.add(rim);

    // Subtle ground grid
    const grid = new THREE.GridHelper(14, 14, 0x334155, 0x1e293b);
    grid.position.y = -0.02;
    scene.add(grid);

    // Safe build of the agent's Three.js code
    let userAnimate: ((t: number) => void) | null = null;
    try {
      const builder = new Function('THREE', 'scene', artifact.content);
      const ret = builder(THREE, scene);
      if (typeof ret === 'function') {
        userAnimate = ret as (t: number) => void;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to execute 3D scene script.');
    }

    const updateCamera = () => {
      const { yaw, pitch, dist } = orbitRef.current;
      const y = Math.max(0.4, Math.sin(pitch) * dist);
      const horiz = Math.cos(pitch) * dist;
      camera.position.set(Math.sin(yaw) * horiz, y + 0.8, Math.cos(yaw) * horiz);
      camera.lookAt(0, 0.9, 0);
    };

    // Detect software WebGL (SwiftShader) so headless browsers never stall
    const gl = renderer.getContext();
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const glRenderer = debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /swiftshader|llvmpipe|software/i.test(glRenderer);

    updateCamera();
    if (userAnimate) userAnimate(0);
    renderer.render(scene, camera);

    let rafId = 0;
    const startTime = performance.now();
    let frameThrottle = 0;

    const loop = (now: number) => {
      if (isSoftwareGl && frameThrottle++ % 4 !== 0) {
        rafId = requestAnimationFrame(loop);
        return;
      }
      const t = (now - startTime) / 1000;
      if (animRef.current && userAnimate) {
        try {
          userAnimate(t);
        } catch {
          // Stop broken animation callback cleanly
          userAnimate = null;
        }
      }
      updateCamera();
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(loop);
    };
    if (!isSoftwareGl) {
      rafId = requestAnimationFrame(loop);
    }

    // Handle pointer orbit drag & wheel zoom
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      renderer.domElement.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      const next = {
        yaw: orbitRef.current.yaw - dx * 0.01,
        pitch: Math.max(0.05, Math.min(1.25, orbitRef.current.pitch + dy * 0.008)),
        dist: orbitRef.current.dist,
      };
      orbitRef.current = next;
      setRotationHint(next);
      if (isSoftwareGl) {
        updateCamera();
        renderer.render(scene, camera);
      }
    };
    const onUp = (e: PointerEvent) => {
      dragging = false;
      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const next = {
        ...orbitRef.current,
        dist: Math.max(2.2, Math.min(14, orbitRef.current.dist + e.deltaY * 0.004)),
      };
      orbitRef.current = next;
      setRotationHint(next);
      if (isSoftwareGl) {
        updateCamera();
        renderer.render(scene, camera);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerup', onUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    const resizeObs = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.render(scene, camera);
    });
    resizeObs.observe(container);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerup', onUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.dispose();
    };
  }, [artifact.content]);

  // Toggle wireframe cleanly without recreating the WebGL context
  useEffect(() => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    const camera = cameraRef.current;
    if (!scene || !renderer || !camera) return;
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if ('wireframe' in m) {
            (m as THREE.MeshStandardMaterial).wireframe = wireframe;
          }
        });
      }
    });
    renderer.render(scene, camera);
  }, [wireframe]);

  const handleSnapshot = () => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    const url = renderer.domElement.toDataURL('image/png');
    downloadDataUrl(url, artifact.filename.replace(/\.[^.]+$/, '') + '-3d.png');
  };

  const handleReset = () => {
    const reset = { yaw: 0.65, pitch: 0.35, dist: 5.5 };
    orbitRef.current = reset;
    setRotationHint(reset);
    if (rendererRef.current && sceneRef.current && cameraRef.current) {
      cameraRef.current.position.set(
        Math.sin(reset.yaw) * Math.cos(reset.pitch) * reset.dist,
        Math.sin(reset.pitch) * reset.dist + 0.8,
        Math.cos(reset.yaw) * Math.cos(reset.pitch) * reset.dist
      );
      cameraRef.current.lookAt(0, 0.9, 0);
      rendererRef.current.render(sceneRef.current, cameraRef.current);
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
          <Box className="w-3.5 h-3.5" />
          <span>Drag to orbit · Scroll to zoom</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setWireframe((w) => !w)}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              wireframe
                ? 'bg-blue-600 text-white border-blue-600'
                : 'text-zinc-700 dark:text-zinc-200 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            Wireframe
          </button>
          <button
            type="button"
            onClick={() => setAnimating((a) => !a)}
            aria-label={animating ? 'Pause 3D animation' : 'Play 3D animation'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
          >
            {animating ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {animating ? 'Pause' : 'Animate'}
          </button>
          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset 3D camera"
            className="w-8 h-8 inline-flex items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleSnapshot}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md hover:bg-zinc-800 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            PNG Snapshot
          </button>
        </div>
      </div>

      {error && (
        <div className="mx-4 mt-3 flex items-start gap-2 px-3 py-2 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-md">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex-1 p-4 bg-zinc-950 flex items-center justify-center">
        <div
          ref={containerRef}
          data-testid="threejs-viewport"
          className="w-full h-full min-h-[360px] rounded-lg overflow-hidden cursor-grab active:cursor-grabbing border border-zinc-800"
        />
      </div>
    </div>
  );
}
