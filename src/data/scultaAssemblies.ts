export interface ScultaTemplateItem {
  id: string;
  label: string;
  category: 'single' | 'assembly';
  tag: string;
  partsCount: number;
  note: string;
  code: string;
}

export interface ScultaSavedModel {
  id: string;
  name: string;
  code: string;
  scene: boolean;
  savedAt: string;
}

export const SCULTA_SINGLE_PRESETS: ScultaTemplateItem[] = [
  {
    id: 'flange',
    label: 'Steel Flange',
    category: 'single',
    tag: 'Bracket',
    partsCount: 1,
    note: 'Beveled mounting plate with center bore',
    code: `units("mm")
flange = box(80, 40, 8)
  | cut(cyl(10, 20))
  | bevel(vertical, 2.5)
  | mat("steel", color=(0.55, 0.68, 0.85), metallic=0.9, roughness=0.25)`,
  },
  {
    id: 'gear',
    label: 'Spur Gear',
    category: 'single',
    tag: 'Mechanical',
    partsCount: 1,
    note: '18-tooth brass involute spur gear',
    code: `units("mm")
drive_gear = gear(18, module=2.0, h=10, bore=6)
  | mat("brass", color=(0.86, 0.68, 0.30), metallic=0.88, roughness=0.28)`,
  },
  {
    id: 'bolt',
    label: 'Threaded Bolt',
    category: 'single',
    tag: 'Fastener',
    partsCount: 1,
    note: 'Hex head fused to helical 3D thread',
    code: `units("mm")
head = cyl(10, 6, segs=6, z0=20.5)
shaft = thread(4.2, 5.2, 1.8, 12, segs=28)
bolt = shaft
  | add(head)
  | mat("chrome", color=(0.78, 0.82, 0.88), metallic=0.95, roughness=0.18)`,
  },
  {
    id: 'hex-nut',
    label: 'Hex Nut',
    category: 'single',
    tag: 'Fastener',
    partsCount: 1,
    note: 'Titanium chamfered hexagonal nut',
    code: `units("mm")
nut = cyl(14, 10, segs=6)
  | cut(cyl(7, 20, segs=32))
  | bevel(top_rim, 0.8)
  | mat("titanium", color=(0.68, 0.72, 0.78), metallic=0.92, roughness=0.22)`,
  },
  {
    id: 'housing',
    label: 'Pipe Housing',
    category: 'single',
    tag: 'Enclosure',
    partsCount: 1,
    note: 'Anodized cylindrical sleeve',
    code: `units("mm")
housing = pipe(28, 19, 36, segs=40)
  | bevel(top_rim, 1.8)
  | bevel(bottom_rim, 1.8)
  | mat("anodized", color=(0.18, 0.45, 0.85), metallic=0.75, roughness=0.32)`,
  },
  {
    id: 'stand',
    label: 'Desk Stand',
    category: 'single',
    tag: 'Consumer',
    partsCount: 1,
    note: 'Solid two-piece angled phone stand',
    code: `units("mm")
base = box(70, 50, 6) | bevel(vertical, 3)
back = box(70, 6, 55, at=(0, -18, 25)) | bevel(top_rim, 2)
stand = base
  | add(back)
  | mat("slate", color=(0.24, 0.28, 0.36), metallic=0.2, roughness=0.55)`,
  },
];

export const SCULTA_MULTI_ASSEMBLIES: ScultaTemplateItem[] = [
  {
    id: 'asm-gear-pair',
    label: 'Meshing Gear Pair',
    category: 'assembly',
    tag: 'Drivetrain',
    partsCount: 5,
    note: 'Twin meshing gears mounted on steel pins and plate',
    code: `units("mm")
base_plate = box(96, 44, 6, z0=0) | bevel(vertical, 3) | mat("slate", color=(0.24,0.28,0.34), metallic=0.3, roughness=0.6)
pin_a = cyl(4, 18, z0=6, at=(-16,0,0)) | mat("steel", color=(0.75,0.78,0.82), metallic=0.9, roughness=0.2)
pin_b = cyl(4, 18, z0=6, at=(16,0,0)) | mat("steel", color=(0.75,0.78,0.82), metallic=0.9, roughness=0.2)
gear_a = gear(16, module=2.0, h=10, bore=4.2) | move(-16, 0, 11) | mat("brass", color=(0.88,0.68,0.28), metallic=0.88, roughness=0.25)
gear_b = gear(16, module=2.0, h=10, bore=4.2) | rot(0,0,11.25) | move(16, 0, 11) | mat("copper", color=(0.82,0.48,0.32), metallic=0.86, roughness=0.28)`,
  },
  {
    id: 'asm-cubesat',
    label: 'Solar CubeSat',
    category: 'assembly',
    tag: 'Aerospace',
    partsCount: 6,
    note: 'Gold-foil satellite bus with solar wings and dish',
    code: `units("mm")
chassis = box(60, 60, 60, z0=0) | bevel(sharp, 2) | mat("gold_foil", color=(0.84,0.68,0.26), metallic=0.85, roughness=0.32)
panel_l = box(54, 2, 54, at=(0,-31,30)) | mat("solar", color=(0.10,0.22,0.48), metallic=0.6, roughness=0.25)
panel_r = box(54, 2, 54, at=(0,31,30)) | mat("solar", color=(0.10,0.22,0.48), metallic=0.6, roughness=0.25)
wing_l = box(72, 2, 48, at=(-66,0,30)) | mat("solar", color=(0.12,0.28,0.58), metallic=0.65, roughness=0.22)
wing_r = box(72, 2, 48, at=(66,0,30)) | mat("solar", color=(0.12,0.28,0.58), metallic=0.65, roughness=0.22)
dish = cone(2, 10, 8, segs=24, z0=60) | mat("silver", color=(0.80,0.84,0.88), metallic=0.9, roughness=0.2)`,
  },
  {
    id: 'asm-drone-frame',
    label: 'Quadcopter Frame',
    category: 'assembly',
    tag: 'Robotics',
    partsCount: 9,
    note: 'X-frame carbon arms with 4 anodized motor bells',
    code: `units("mm")
hub = cyl(26, 8, segs=8, z0=0) | bevel(top_rim, 1.2) | mat("carbon", color=(0.18,0.20,0.24), metallic=0.35, roughness=0.5)
arm1 = box(84, 9, 6, at=(46,0,0)) | rot(0,0,45) | mat("carbon", color=(0.22,0.24,0.28), metallic=0.35, roughness=0.5)
arm2 = box(84, 9, 6, at=(46,0,0)) | rot(0,0,135) | mat("carbon", color=(0.22,0.24,0.28), metallic=0.35, roughness=0.5)
arm3 = box(84, 9, 6, at=(46,0,0)) | rot(0,0,225) | mat("carbon", color=(0.22,0.24,0.28), metallic=0.35, roughness=0.5)
arm4 = box(84, 9, 6, at=(46,0,0)) | rot(0,0,315) | mat("carbon", color=(0.22,0.24,0.28), metallic=0.35, roughness=0.5)
motor1 = pipe(11, 7, 10, segs=24, at=(62,62,3)) | mat("red_alu", color=(0.82,0.22,0.22), metallic=0.82, roughness=0.26)
motor2 = pipe(11, 7, 10, segs=24, at=(-62,62,3)) | mat("red_alu", color=(0.82,0.22,0.22), metallic=0.82, roughness=0.26)
motor3 = pipe(11, 7, 10, segs=24, at=(-62,-62,3)) | mat("blue_alu", color=(0.20,0.48,0.86), metallic=0.82, roughness=0.26)
motor4 = pipe(11, 7, 10, segs=24, at=(62,-62,3)) | mat("blue_alu", color=(0.20,0.48,0.86), metallic=0.82, roughness=0.26)`,
  },
  {
    id: 'asm-bearing-mount',
    label: 'Bearing Mount',
    category: 'assembly',
    tag: 'Industrial',
    partsCount: 3,
    note: '4-bolt baseplate, anodized collar, and steel bearing',
    code: `units("mm")
plate = box(90, 50, 8, z0=0) | bevel(vertical, 4) | cut(cyl(4, 16, at=(-34,-15,0))) | cut(cyl(4, 16, at=(34,-15,0))) | cut(cyl(4, 16, at=(-34,15,0))) | cut(cyl(4, 16, at=(34,15,0))) | mat("dark_alu", color=(0.22,0.26,0.32), metallic=0.75, roughness=0.35)
collar = pipe(20, 13, 22, segs=36, z0=8) | bevel(top_rim, 1.5) | mat("blue_alu", color=(0.20,0.48,0.86), metallic=0.8, roughness=0.28)
bearing = pipe(12.8, 7.5, 10, segs=32, z0=19) | mat("steel", color=(0.82,0.84,0.88), metallic=0.95, roughness=0.16)`,
  },
  {
    id: 'asm-bolt-nut',
    label: 'Bolt & Nut Kit',
    category: 'assembly',
    tag: 'Fasteners',
    partsCount: 2,
    note: 'Matched chrome threaded bolt with titanium hex nut',
    code: `units("mm")
head = cyl(10, 6, segs=6, z0=20.5)
shaft = thread(4.2, 5.2, 1.8, 12, segs=24)
bolt = shaft | add(head) | mat("chrome", color=(0.78,0.82,0.88), metallic=0.95, roughness=0.18)
nut = cyl(10.5, 6.5, segs=6, z0=6, at=(26,0,0)) | cut(cyl(5.2, 16, segs=24, at=(26,0,0))) | mat("titanium", color=(0.58,0.65,0.74), metallic=0.9, roughness=0.25)`,
  },
  {
    id: 'asm-desk-organizer',
    label: 'Desk Organizer',
    category: 'assembly',
    tag: 'Product',
    partsCount: 3,
    note: 'Walnut tray, matte pen cup, and hollow note holder',
    code: `units("mm")
tray = box(110, 68, 5, z0=0) | bevel(vertical, 4) | mat("walnut", color=(0.45,0.30,0.19), metallic=0.05, roughness=0.7)
cup = pipe(20, 17, 68, segs=32, at=(-30,0,5)) | bevel(top_rim, 1) | mat("matte_black", color=(0.18,0.20,0.24), metallic=0.1, roughness=0.65)
holder = box(42, 42, 26, at=(24,0,18)) | cut(box(34, 34, 24, at=(24,0,22))) | bevel(vertical, 2) | mat("cream", color=(0.88,0.85,0.80), metallic=0.05, roughness=0.6)`,
  },
];

export const SCULTA_SAVED_MODELS_KEY = 'atelier_sculta_saved_models_v1';
export const BROWSER_BOOKMARKS_KEY = 'atelier_browser_bookmarks_v1';
