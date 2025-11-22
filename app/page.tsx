'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

type PyodideInstance = {
  runPythonAsync: (code: string) => Promise<unknown>;
  globals: {
    set: (name: string, value: unknown) => void;
    get: (name: string) => unknown;
    delete?: (name: string) => void;
  };
};

type GenerationResult = {
  script: string;
  summary: string;
  insights: string[];
  stats: Record<string, string | number>;
};

type BuildingParameters = {
  conceptName: string;
  style: string;
  usage: string;
  floors: number;
  floorHeight: number;
  width: number;
  depth: number;
  glazingRatio: number;
  roofType: string;
  climate: string;
  location: string;
  amenities: string;
  coreShape: string;
  facadeTone: string;
  plazaSize: number;
};

declare global {
  interface Window {
    loadPyodide?: (options: { indexURL: string }) => Promise<PyodideInstance>;
    __pyodideInstance?: PyodideInstance;
    __pyodideLoadingPromise?: Promise<PyodideInstance>;
  }
}

const PYODIDE_VERSION = '0.24.1';
const PYODIDE_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/pyodide.js`;

const PYTHON_SOURCE = `
import json
import math
import textwrap

def clamp(value, min_value, max_value):
    return max(min_value, min(max_value, value))

def parse_amenities(raw):
    if not raw:
        return []
    if isinstance(raw, str):
        parts = [segment.strip().lower().replace(' ', '_') for segment in raw.split(',')]
    else:
        parts = [str(segment).strip().lower().replace(' ', '_') for segment in raw]
    return [part for part in parts if part]

def compute_energy_profile(floors, glazing_ratio, climate, amenities, roof_type):
    base_score = 72.0
    base_score += max(0, 18 - floors) * 0.6
    base_score -= max(0, floors - 12) * 0.9
    base_score -= glazing_ratio * 15.0
    passive_bonus = {
        'temperate': 4.0,
        'cold': -6.0,
        'hot': -2.0,
        'arid': -4.0,
        'tropical': -3.0
    }
    base_score += passive_bonus.get(climate.lower(), 0.0)
    upgrades = {
        'green_roof': 6.5,
        'solar_panels': 7.5,
        'double_skin': 5.5,
        'atrium': 3.0,
        'rainwater_capture': 2.5,
        'passive_shading': 5.0,
    }
    for item in amenities:
        base_score += upgrades.get(item, 0.0)
    if roof_type == 'green':
        base_score += 5.5
    elif roof_type == 'sawtooth':
        base_score += 2.5
    return clamp(round(base_score, 1), 20.0, 98.0)

def derive_style_palette(style, facade_tone):
    tone_lookup = {
        'warm_neutral': (0.72, 0.62, 0.54),
        'cool_concrete': (0.66, 0.69, 0.72),
        'stone': (0.64, 0.6, 0.53),
        'corten': (0.58, 0.33, 0.21),
        'terra_cotta': (0.76, 0.42, 0.28),
        'limestone': (0.86, 0.83, 0.78)
    }
    base_colors = {
        'contemporary': tone_lookup.get(facade_tone, (0.74, 0.74, 0.74)),
        'parametric': (0.82, 0.82, 0.86),
        'brutalist': (0.57, 0.57, 0.58),
        'neo_gothic': (0.55, 0.55, 0.62),
        'biophilic': (0.62, 0.72, 0.59),
        'mediterranean': (0.74, 0.67, 0.55),
        'art_deco': (0.81, 0.74, 0.63),
        'industrial': (0.6, 0.6, 0.58)
    }
    glazing_colors = {
        'default': (0.33, 0.55, 0.73),
        'industrial': (0.45, 0.55, 0.67),
        'biophilic': (0.28, 0.52, 0.42),
        'mediterranean': (0.36, 0.58, 0.74)
    }
    accent = {
        'contemporary': (0.12, 0.13, 0.17),
        'parametric': (0.11, 0.11, 0.15),
        'brutalist': (0.09, 0.09, 0.1),
        'neo_gothic': (0.21, 0.2, 0.23),
        'biophilic': (0.09, 0.16, 0.1),
        'mediterranean': (0.26, 0.2, 0.16),
        'art_deco': (0.24, 0.2, 0.17),
        'industrial': (0.23, 0.23, 0.23)
    }
    glass = glazing_colors.get(style, glazing_colors['default'])
    return base_colors.get(style, base_colors['contemporary']), glass, accent.get(style, accent['contemporary'])

def roof_profile_snippet(roof_type, width, depth, total_height):
    if roof_type == 'sawtooth':
        return f\"\"\"
# Sawtooth roof modules
for tooth in range(4):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, {total_height:.3f} + 0.75))
    module = bpy.context.active_object
    module.name = f\"AI_RoofSawtooth_{{tooth}}\"
    module.scale = ({width / 8:.3f}, {depth / 2:.3f}, 0.35)
    module.location.x = -{width / 2:.3f} + (tooth + 0.5) * {width / 4:.3f}
    module.rotation_euler[1] = math.radians(35 if tooth % 2 == 0 else -20)
    module.data.materials.append(glass_mat if tooth % 2 == 0 else facade_mat)
\"\"\"
    if roof_type == 'green':
        return f\"\"\"
# Extensive green roof layer
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, {total_height:.3f} + 0.15))
roof = bpy.context.active_object
roof.name = "AI_GreenRoof"
roof.scale = ({width / 2:.3f}, {depth / 2:.3f}, 0.01)
if len(roof.data.materials) == 0:
    roof.data.materials.append(facade_mat)
\"\"\"
    if roof_type == 'sloped':
        return f\"\"\"
# Sloped roof volume
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, {total_height:.3f} + 0.6))
roof = bpy.context.active_object
roof.name = "AI_SlopedRoof"
roof.scale = ({width / 2:.3f}, {depth / 2:.3f}, 0.25)
roof.rotation_euler[1] = math.radians(10)
roof.data.materials.append(facade_mat)
\"\"\"
    return ""

def passive_elements_snippet(glazing_ratio, climate, width, depth, floors, floor_height):
    elements = []
    if glazing_ratio > 0.45:
        elements.append(\"\"\"# Horizontal sunshades for high glazing ratio
for floor in range(floors):
    level = floor * floor_height + floor_height * 0.95
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, {depth / 2 + 0.45:.3f}, level))
    shade = bpy.context.active_object
    shade.name = f"AI_SunshadeFront_{{floor}}"
    shade.scale = ({width / 2:.3f}, {glazing_ratio * 0.35:.3f}, 0.01)
    shade.data.materials.append(facade_mat)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, -{depth / 2 + 0.45:.3f}, level))
    back = bpy.context.active_object
    back.name = f"AI_SunshadeRear_{{floor}}"
    back.scale = ({width / 2:.3f}, {glazing_ratio * 0.35:.3f}, 0.01)
    back.data.materials.append(facade_mat)
\"\"\")
    if climate in {'hot', 'arid', 'tropical'}:
        elements.append(\"\"\"# Vertical fins to mitigate solar gain
fins = max(4, int(width // 3))
for idx in range(fins):
    offset = -{width / 2:.3f} + (idx + 0.5) * {width / (max(4, int(width // 3))):.3f}
    bpy.ops.mesh.primitive_cube_add(size=1, location=(offset, {depth / 2 + 0.35:.3f}, {floors * floor_height / 2:.3f}))
    fin = bpy.context.active_object
    fin.name = f"AI_FinFront_{{idx}}"
    fin.scale = ({width / max(9, fins * 2):.3f}, 0.05, {floors * floor_height / 2:.3f})
    fin.data.materials.append(facade_mat)
\"\"\")
    return "\\n".join(elements)

def generate_building_ai_response(payload_json: str) -> str:
    try:
        payload = json.loads(payload_json)
    except json.JSONDecodeError:
        return json.dumps({"error": "Payload is not valid JSON."})

    floors = max(1, int(payload.get("floors", 6)))
    footprint_width = clamp(float(payload.get("width", 18.0)), 6.0, 90.0)
    footprint_depth = clamp(float(payload.get("depth", 12.0)), 6.0, 70.0)
    floor_height = clamp(float(payload.get("floorHeight", payload.get("floor_height", 3.5))), 2.8, 6.0)
    glazing_ratio = clamp(float(payload.get("glazingRatio", payload.get("glazing_ratio", 0.42))), 0.18, 0.75)
    style = str(payload.get("style", "contemporary")).lower()
    usage = str(payload.get("usage", "mixed-use")).lower()
    roof_type = str(payload.get("roofType", payload.get("roof_type", "flat"))).lower()
    climate = str(payload.get("climate", "temperate")).lower()
    location = str(payload.get("location", "urban core"))
    amenities = parse_amenities(payload.get("amenities", []))
    core_shape = str(payload.get("coreShape", payload.get("core_shape", "rectilinear"))).lower()
    facade_tone = str(payload.get("facadeTone", payload.get("facade_tone", "cool_concrete"))).lower()
    concept_name = str(payload.get("conceptName", "AI Tower")).strip() or "AI Tower"
    plaza_multiplier = clamp(float(payload.get("plazaSize", payload.get("plaza_size", 1.4))), 0.8, 4.0)

    total_height = floors * floor_height
    bay_width = clamp(footprint_width / clamp(float(payload.get("fenestrationDensity", footprint_width / 3.6)), 3.0, 10.0), 2.4, 6.5)
    window_columns = max(3, int(round(footprint_width / bay_width)))
    window_width = clamp(footprint_width / window_columns * 0.72, 1.2, 4.2)
    window_height = clamp(floor_height * glazing_ratio, 2.0, floor_height * 0.92)
    sill_height = clamp(floor_height * (0.22 if style in {"contemporary", "parametric"} else 0.28), 0.4, floor_height * 0.45)
    plan_efficiency = clamp(0.62 + glazing_ratio * 0.18 - (floors * 0.004), 0.55, 0.89)
    structural_grid = clamp(window_columns * 1.5, 6.0, 12.0)
    energy_score = compute_energy_profile(floors, glazing_ratio, climate, amenities, roof_type)
    side_column_count = max(2, int(round(footprint_depth / max(3.0, min(5.2, footprint_depth / 3.2)))))
    side_column_spacing = footprint_depth / side_column_count
    bevel_width = 0.12 if style in {'contemporary', 'biophilic', 'mediterranean'} else 0.08
    bevel_segments = 4 if style == 'parametric' else 2
    core_scale_x = structural_grid / (2.1 if core_shape in {'elliptical', 'atrium'} else 2.0)
    core_scale_y = structural_grid / (2.35 if core_shape == 'triangular' else 2.2)
    facade_color, glass_color, accent_color = derive_style_palette(style, facade_tone)

    material_block = f\"\"\"# Materials
facade_mat = bpy.data.materials.new(name="AI_Facade")
facade_mat.use_nodes = True
facade_bsdf = facade_mat.node_tree.nodes.get("Principled BSDF")
facade_bsdf.inputs["Base Color"].default_value = ({facade_color[0]:.3f}, {facade_color[1]:.3f}, {facade_color[2]:.3f}, 1.0)
facade_bsdf.inputs["Roughness"].default_value = 0.52
facade_bsdf.inputs["Sheen"].default_value = 0.15

glass_mat = bpy.data.materials.new(name="AI_Glass")
glass_mat.use_nodes = True
glass_bsdf = glass_mat.node_tree.nodes.get("Principled BSDF")
glass_bsdf.inputs["Transmission"].default_value = 0.96
glass_bsdf.inputs["Base Color"].default_value = ({glass_color[0]:.3f}, {glass_color[1]:.3f}, {glass_color[2]:.3f}, 1.0)
glass_bsdf.inputs["Roughness"].default_value = 0.08

accent_mat = bpy.data.materials.new(name="AI_Accent")
accent_mat.use_nodes = True
accent_bsdf = accent_mat.node_tree.nodes.get("Principled BSDF")
accent_bsdf.inputs["Base Color"].default_value = ({accent_color[0]:.3f}, {accent_color[1]:.3f}, {accent_color[2]:.3f}, 1.0)
accent_bsdf.inputs["Metallic"].default_value = 0.65
accent_bsdf.inputs["Roughness"].default_value = 0.28
\"\"\"

    sunshade_block = passive_elements_snippet(glazing_ratio, climate, footprint_width, footprint_depth, floors, floor_height)
    roof_block = roof_profile_snippet(roof_type, footprint_width, footprint_depth, total_height)

    script = textwrap.dedent(f\"\"\"
import bpy
import math
from mathutils import Vector

def ensure_collection(name: str):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection

collection = ensure_collection("AI_Generated_Architecture")

# Clear previous objects
for obj in list(collection.objects):
    bpy.data.objects.remove(obj, do_unlink=True)

{material_block}

# Building core
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, {floor_height / 2:.3f}))
core = bpy.context.active_object
core.name = "{concept_name}_Core"
core.scale = ({footprint_width / 2:.3f}, {footprint_depth / 2:.3f}, {floor_height / 2:.3f})
bpy.ops.object.transform_apply(scale=True)

bpy.ops.object.modifier_add(type='ARRAY')
core.modifiers['Array'].use_relative_offset = True
core.modifiers['Array'].relative_offset_displace = (0.0, 0.0, 1.0)
core.modifiers['Array'].count = {floors}
bpy.ops.object.modifier_apply(modifier='Array')
core.data.materials.append(facade_mat)
collection.objects.link(core)

# Edge refinement
bpy.ops.object.select_all(action='DESELECT')
core.select_set(True)
bpy.context.view_layer.objects.active = core
bpy.ops.object.modifier_add(type='BEVEL')
bevel = core.modifiers[-1]
bevel.width = {bevel_width:.2f}
bevel.segments = {bevel_segments}
bevel.profile = 0.7
bpy.ops.object.modifier_apply(modifier=bevel.name)

# Facade detail grids
window_columns = {window_columns}
window_width = {window_width:.3f}
window_height = {window_height:.3f}
sill_height = {sill_height:.3f}
bay_width = {footprint_width / window_columns:.3f}

for side in ['front', 'back']:
    side_offset = {footprint_depth / 2:.3f} * (1 if side == 'front' else -1)
    normal_y = 0.01 if side == 'front' else -0.01
    for level in range({floors}):
        z = level * {floor_height:.3f} + sill_height + window_height / 2
        for bay in range(window_columns):
            x = -{footprint_width / 2:.3f} + (bay + 0.5) * bay_width
            bpy.ops.mesh.primitive_plane_add(size=1, location=(x, side_offset + normal_y, z))
            glass = bpy.context.active_object
            glass.name = f"{concept_name}_Window_{{side}}_{{level}}_{{bay}}"
            glass.scale = (window_width / 2, 0.01, window_height / 2)
            glass.rotation_euler[0] = math.radians(90)
            if len(glass.data.materials) == 0:
                glass.data.materials.append(glass_mat)
            else:
                glass.data.materials[0] = glass_mat
            collection.objects.link(glass)

for side in ['east', 'west']:
    side_offset = {footprint_width / 2:.3f} * (1 if side == 'east' else -1)
    normal_x = 0.01 if side == 'east' else -0.01
    for level in range({floors}):
        z = level * {floor_height:.3f} + sill_height + window_height / 2
        for bay in range({side_column_count}):
            y = -{footprint_depth / 2:.3f} + (bay + 0.5) * {side_column_spacing:.3f}
            bpy.ops.mesh.primitive_plane_add(size=1, location=(side_offset + normal_x, y, z))
            glass = bpy.context.active_object
            glass.name = f"{concept_name}_Window_{{side}}_{{level}}_{{bay}}"
            glass.scale = (0.01, window_width / 2, window_height / 2)
            glass.rotation_euler[1] = math.radians(90)
            if len(glass.data.materials) == 0:
                glass.data.materials.append(glass_mat)
            else:
                glass.data.materials[0] = glass_mat
            collection.objects.link(glass)

{sunshade_block}

{roof_block}

# Core accent volume
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, {total_height / 2:.3f}))
core_sheath = bpy.context.active_object
core_sheath.name = "{concept_name}_CoreSheath"
core_sheath.scale = ({core_scale_x:.3f}, {core_scale_y:.3f}, {total_height / 2:.3f})
if len(core_sheath.data.materials) == 0:
    core_sheath.data.materials.append(accent_mat)
else:
    core_sheath.data.materials[0] = accent_mat
collection.objects.link(core_sheath)

# Ground plane & context
context_size = max({footprint_width:.3f}, {footprint_depth:.3f}) * 3.6
bpy.ops.mesh.primitive_circle_add(vertices=48, radius=context_size * {plaza_multiplier:.3f}, location=(0, 0, 0))
plaza = bpy.context.active_object
plaza.name = "{concept_name}_Plaza"
plaza.rotation_euler[0] = math.radians(90)
if len(plaza.data.materials) == 0:
    plaza.data.materials.append(facade_mat)
collection.objects.link(plaza)

bpy.ops.mesh.primitive_plane_add(size=context_size * 3.5, location=(0, 0, -0.01))
ground = bpy.context.active_object
ground.name = "{concept_name}_Context"
if len(ground.data.materials) == 0:
    ground.data.materials.append(accent_mat)
collection.objects.link(ground)

# Lighting cue
bpy.ops.object.light_add(type='SUN', radius=1.2, location=(context_size, context_size, context_size * 0.5))
sun = bpy.context.active_object
sun.data.energy = 4.2
sun.rotation_euler = (math.radians(45), math.radians(-35), math.radians(25))
collection.objects.link(sun)
\"\"\").strip()

    insights = [
        f"\\ud83c\\udf0d {concept_name} is a {floors}-storey {usage.replace('-', ' ')} tower optimised with a plan efficiency of {plan_efficiency * 100:.1f}%.",
        f"\\ud83d\\udd0b Energy performance is estimated at {energy_score}/100 with glazing ratio {glazing_ratio:.2f}.",
        f"\\ud83c\\udfd9\\ufe0f Facade modulation uses {window_columns} vertical bays to maintain a bay width of {bay_width:.2f} m."
    ]
    if amenities:
        formatted = ", ".join(a.replace('_', ' ') for a in amenities)
        insights.append(f"\\ud83c\\udf3f Integrated amenities include: {formatted}.")
    insights.append(f"\\ud83c\\udf1f Suitable for {climate} climates within {location}.")

    stats = {
        "Total Height (m)": round(total_height, 2),
        "Typical Floor Height (m)": round(floor_height, 2),
        "Width x Depth (m)": f"{footprint_width:.1f} × {footprint_depth:.1f}",
        "Glazing Ratio": f"{glazing_ratio * 100:.1f}%",
        "Structural Grid (m)": round(structural_grid, 2),
        "Plan Efficiency": f"{plan_efficiency * 100:.1f}%",
        "Energy Score": energy_score
    }

    payload = {
        "script": script,
        "summary": f"{concept_name}: {floors}-storey {style.replace('_', ' ')} {usage} concept for {location}.",
        "insights": insights,
        "stats": stats
    }
    return json.dumps(payload)
`;

const DEFAULT_PARAMS: BuildingParameters = {
  conceptName: 'Aurora Habitat',
  style: 'contemporary',
  usage: 'mixed-use',
  floors: 14,
  floorHeight: 3.7,
  width: 28,
  depth: 20,
  glazingRatio: 0.46,
  roofType: 'green',
  climate: 'temperate',
  location: 'harborfront innovation district',
  amenities: 'green_roof, solar_panels, passive_shading',
  coreShape: 'rectilinear',
  facadeTone: 'cool_concrete',
  plazaSize: 1.6
};

const STYLE_OPTIONS = [
  { value: 'contemporary', label: 'Contemporary' },
  { value: 'parametric', label: 'Parametric' },
  { value: 'brutalist', label: 'Brutalist' },
  { value: 'neo_gothic', label: 'Neo-Gothic' },
  { value: 'biophilic', label: 'Biophilic' },
  { value: 'mediterranean', label: 'Mediterranean' },
  { value: 'art_deco', label: 'Art Deco' },
  { value: 'industrial', label: 'Industrial' }
];

const USAGE_OPTIONS = [
  { value: 'mixed-use', label: 'Mixed-use' },
  { value: 'residential', label: 'Residential' },
  { value: 'commercial', label: 'Commercial' },
  { value: 'hospitality', label: 'Hospitality' },
  { value: 'cultural', label: 'Cultural' },
  { value: 'office', label: 'Office' }
];

const ROOF_OPTIONS = [
  { value: 'flat', label: 'Flat' },
  { value: 'green', label: 'Green Roof' },
  { value: 'sawtooth', label: 'Sawtooth' },
  { value: 'sloped', label: 'Sloped' },
  { value: 'crown', label: 'Crown Lantern' }
];

const CLIMATE_OPTIONS = [
  { value: 'temperate', label: 'Temperate' },
  { value: 'cold', label: 'Cold' },
  { value: 'hot', label: 'Hot' },
  { value: 'arid', label: 'Arid' },
  { value: 'tropical', label: 'Tropical' }
];

const FACADE_TONES = [
  { value: 'cool_concrete', label: 'Cool Concrete' },
  { value: 'warm_neutral', label: 'Warm Neutral' },
  { value: 'stone', label: 'Stone' },
  { value: 'corten', label: 'Corten Steel' },
  { value: 'terra_cotta', label: 'Terra Cotta' },
  { value: 'limestone', label: 'Limestone' }
];

async function ensurePyodide(): Promise<PyodideInstance> {
  if (typeof window === 'undefined') {
    throw new Error('Pyodide can only be loaded in the browser environment.');
  }
  if (window.__pyodideInstance) {
    return window.__pyodideInstance;
  }
  if (!window.__pyodideLoadingPromise) {
    window.__pyodideLoadingPromise = (async () => {
      if (!window.loadPyodide) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement('script');
          script.src = PYODIDE_URL;
          script.async = true;
          script.onload = () => resolve();
          script.onerror = () => reject(new Error('Failed to load Pyodide runtime.'));
          document.head.appendChild(script);
        });
      }
      const instance = await window.loadPyodide?.({
        indexURL: `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`
      });
      if (!instance) {
        throw new Error('Pyodide runtime failed to initialise.');
      }
      await instance.runPythonAsync(PYTHON_SOURCE);
      window.__pyodideInstance = instance;
      return instance;
    })();
  }
  const instance = await window.__pyodideLoadingPromise;
  window.__pyodideInstance = instance;
  return instance;
}

export default function Page() {
  const [params, setParams] = useState<BuildingParameters>(DEFAULT_PARAMS);
  const [pyodide, setPyodide] = useState<PyodideInstance | null>(null);
  const [pyStatus, setPyStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [pyError, setPyError] = useState<string | null>(null);
  const [result, setResult] = useState<GenerationResult | null>(null);
  const [isGenerating, setGenerating] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'copied'>('idle');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const instance = await ensurePyodide();
        if (!cancelled) {
          setPyodide(instance);
          setPyStatus('ready');
        }
      } catch (error) {
        if (!cancelled) {
          setPyStatus('error');
          setPyError(error instanceof Error ? error.message : String(error));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const updateParam = useCallback(
    <K extends keyof BuildingParameters>(key: K, value: BuildingParameters[K]) => {
      setParams((previous) => ({
        ...previous,
        [key]: value
      }));
    },
    []
  );

  const handleGenerate = useCallback(async () => {
    if (!pyodide) {
      return;
    }
    setGenerating(true);
    setCopyState('idle');
    try {
      pyodide.globals.set('payload_json', JSON.stringify(params));
      const raw = await pyodide.runPythonAsync('generate_building_ai_response(payload_json)');
      let output: string;
      if (typeof raw === 'string') {
        output = raw;
      } else if (raw && typeof raw === 'object' && 'toString' in raw) {
        output = String(raw);
        if ('destroy' in raw && typeof (raw as { destroy?: () => void }).destroy === 'function') {
          (raw as { destroy(): void }).destroy();
        }
      } else {
        output = JSON.stringify(raw);
      }
      const parsed = JSON.parse(output) as GenerationResult;
      setResult(parsed);
      setPyStatus('ready');
      setPyError(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setPyStatus('error');
      setPyError(message);
    } finally {
      try {
        pyodide.globals.delete?.('payload_json');
      } catch {
        // Swallow cleanup issues.
      }
      setGenerating(false);
    }
  }, [params, pyodide]);

  const handleCopy = useCallback(async () => {
    if (!result?.script) {
      return;
    }
    try {
      await navigator.clipboard.writeText(result.script);
      setCopyState('copied');
      setTimeout(() => setCopyState('idle'), 1600);
    } catch (error) {
      console.error('Failed to copy script', error);
    }
  }, [result]);

  const handleDownload = useCallback(() => {
    if (!result?.script) {
      return;
    }
    const blob = new Blob([result.script], { type: 'text/x-python' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    const slug =
      params.conceptName.replace(/[^a-z0-9]+/gi, '_').replace(/_{2,}/g, '_').replace(/^_|_$/g, '') ||
      'architect_assistant';
    link.download = `${slug}.py`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
  }, [params.conceptName, result]);

  const paramPreview = useMemo(
    () =>
      `Floors: ${params.floors} × ${params.floorHeight.toFixed(2)} m | Footprint: ${params.width.toFixed(
        1
      )} × ${params.depth.toFixed(1)} m | Glazing ${(params.glazingRatio * 100).toFixed(1)}%`,
    [params]
  );

  const statusLabel = useMemo(() => {
    if (pyStatus === 'loading') {
      return 'Loading embedded Python runtime…';
    }
    if (pyStatus === 'error') {
      return pyError ?? 'Python runtime error';
    }
    return 'Ready to synthesise architectural script.';
  }, [pyError, pyStatus]);

  return (
    <main className="page">
      <section className="hero">
        <div>
          <h1>Architectural Synthesis Assistant</h1>
          <p>
            Describe your concept and let the Python-powered generator craft a Blender script for a
            realistic architectural massing complete with facade logic, passive strategies, and
            contextual staging.
          </p>
        </div>
        <aside>
          <span className={`status-pill status-${pyStatus}`}>{statusLabel}</span>
          <small>{paramPreview}</small>
        </aside>
      </section>

      <div className="content">
        <section className="panel form-panel">
          <header>
            <h2>Design Brief</h2>
            <p>Adjust parameters to guide spatial proportion, facade articulation, and performance.</p>
          </header>
          <div className="form-grid">
            <label className="field">
              <span>Concept Name</span>
              <input
                type="text"
                value={params.conceptName}
                onChange={(event) => updateParam('conceptName', event.target.value)}
                placeholder="E.g. Aurora Habitat"
              />
            </label>
            <label className="field">
              <span>Location Context</span>
              <input
                type="text"
                value={params.location}
                onChange={(event) => updateParam('location', event.target.value)}
                placeholder="Downtown waterfront"
              />
            </label>
            <label className="field">
              <span>Architectural Style</span>
              <select
                value={params.style}
                onChange={(event) => updateParam('style', event.target.value)}
              >
                {STYLE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Program Typology</span>
              <select
                value={params.usage}
                onChange={(event) => updateParam('usage', event.target.value)}
              >
                {USAGE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Climate</span>
              <select
                value={params.climate}
                onChange={(event) => updateParam('climate', event.target.value)}
              >
                {CLIMATE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Facade Tone</span>
              <select
                value={params.facadeTone}
                onChange={(event) => updateParam('facadeTone', event.target.value)}
              >
                {FACADE_TONES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Floors</span>
              <input
                type="number"
                min={1}
                max={60}
                step={1}
                value={params.floors}
                onChange={(event) => updateParam('floors', Number(event.target.value))}
              />
            </label>
            <label className="field">
              <span>Floor Height (m)</span>
              <input
                type="number"
                min={2.8}
                max={6}
                step={0.1}
                value={params.floorHeight}
                onChange={(event) => updateParam('floorHeight', Number(event.target.value))}
              />
            </label>
            <label className="field">
              <span>Footprint Width (m)</span>
              <input
                type="number"
                min={8}
                max={90}
                step={0.5}
                value={params.width}
                onChange={(event) => updateParam('width', Number(event.target.value))}
              />
            </label>
            <label className="field">
              <span>Footprint Depth (m)</span>
              <input
                type="number"
                min={8}
                max={70}
                step={0.5}
                value={params.depth}
                onChange={(event) => updateParam('depth', Number(event.target.value))}
              />
            </label>
            <label className="field">
              <span>Glazing Ratio</span>
              <input
                type="number"
                min={0.18}
                max={0.75}
                step={0.01}
                value={params.glazingRatio}
                onChange={(event) => updateParam('glazingRatio', Number(event.target.value))}
              />
            </label>
            <label className="field">
              <span>Roof Strategy</span>
              <select
                value={params.roofType}
                onChange={(event) => updateParam('roofType', event.target.value)}
              >
                {ROOF_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Core Form</span>
              <select
                value={params.coreShape}
                onChange={(event) => updateParam('coreShape', event.target.value)}
              >
                <option value="rectilinear">Rectilinear</option>
                <option value="elliptical">Elliptical</option>
                <option value="triangular">Triangular</option>
                <option value="atrium">Atrium</option>
              </select>
            </label>
            <label className="field field-wide">
              <span>Performance Features</span>
              <input
                type="text"
                value={params.amenities}
                onChange={(event) => updateParam('amenities', event.target.value)}
                placeholder="green_roof, double_skin, passive_shading"
              />
              <small>Comma-separated keywords steering passive systems &amp; amenities.</small>
            </label>
            <label className="field">
              <span>Plaza Multiplier</span>
              <input
                type="number"
                min={0.8}
                max={4}
                step={0.1}
                value={params.plazaSize}
                onChange={(event) => updateParam('plazaSize', Number(event.target.value))}
              />
            </label>
          </div>
          <div className="actions">
            <button
              type="button"
              className="primary"
              disabled={!pyodide || pyStatus !== 'ready' || isGenerating}
              onClick={handleGenerate}
            >
              {isGenerating ? 'Synthesising geometry…' : 'Generate Blender Script'}
            </button>
            <small className="hint">
              The assistant bundles a full Blender-ready Python script tailored to your parameters.
            </small>
          </div>
        </section>

        <section className="panel result-panel">
          <header>
            <h2>Output</h2>
            <p>
              Receive a narrative summary, envelope metrics, and a Python script ready for execution
              inside Blender.
            </p>
          </header>

          {pyStatus === 'error' && (
            <div className="alert error">
              <strong>Runtime issue:</strong> {pyError}
            </div>
          )}

          {result ? (
            <>
              <article className="summary">
                <h3>{result.summary}</h3>
                <ul>
                  {result.insights.map((insight, index) => (
                    <li key={index}>{insight}</li>
                  ))}
                </ul>
              </article>

              <div className="stat-grid">
                {Object.entries(result.stats).map(([label, value]) => (
                  <div key={label} className="stat">
                    <span className="stat-label">{label}</span>
                    <span className="stat-value">{value}</span>
                  </div>
                ))}
              </div>

              <div className="code-toolbar">
                <button type="button" onClick={handleCopy} className="ghost">
                  {copyState === 'copied' ? 'Copied!' : 'Copy Script'}
                </button>
                <button type="button" onClick={handleDownload} className="ghost">
                  Download .py
                </button>
              </div>
              <pre className="script-preview">
                <code>{result.script}</code>
              </pre>
            </>
          ) : (
            <div className="placeholder">
              <p>
                Configure the left-hand parameters and run the generator to materialise a Blender
                script. The assistant will wire up volumetrics, facade logic, and passive elements
                on your behalf.
              </p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
