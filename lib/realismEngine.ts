/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import { WardrobeItem, ModelInfo, MaterialBlendComponent, MaterialName, SimulationDirective, MaterialProperties, FabricPhysics, TensionMap, DesignProperties, FitProfile } from '../types';
import { parseHeight } from './utils';

// --- BASELINE DATA & MATRICES (PHASE 4) ---

const BASELINE_MATERIAL_PROPERTIES: { [key in MaterialName]: Omit<MaterialProperties, 'blendDescription'> } = {
    'Cotton':    { sheen: 0.1, stretch: 0.05, wrinkleResistance: 0.3, lightInteraction: { specularResponse: 0.1, diffuseScattering: 0.8 } },
    'Polyester': { sheen: 0.6, stretch: 0.15, wrinkleResistance: 0.9, lightInteraction: { specularResponse: 0.5, diffuseScattering: 0.4 } },
    'Spandex':   { sheen: 0.4, stretch: 1.0,  wrinkleResistance: 0.6, lightInteraction: { specularResponse: 0.4, diffuseScattering: 0.5 } },
    'Denim':     { sheen: 0.2, stretch: 0.02, wrinkleResistance: 0.7, lightInteraction: { specularResponse: 0.2, diffuseScattering: 0.7 } },
    'Silk':      { sheen: 0.8, stretch: 0.05, wrinkleResistance: 0.2, lightInteraction: { specularResponse: 0.8, diffuseScattering: 0.2 } },
    'Leather':   { sheen: 0.7, stretch: 0.01, wrinkleResistance: 0.5, lightInteraction: { specularResponse: 0.7, diffuseScattering: 0.1 } },
    'Wool':      { sheen: 0.1, stretch: 0.20, wrinkleResistance: 0.8, lightInteraction: { specularResponse: 0.1, diffuseScattering: 0.9 } },
    'Sheer':     { sheen: 0.5, stretch: 0.10, wrinkleResistance: 0.4, lightInteraction: { specularResponse: 0.6, diffuseScattering: 0.3 } },
    'Other':     { sheen: 0.3, stretch: 0.10, wrinkleResistance: 0.5, lightInteraction: { specularResponse: 0.3, diffuseScattering: 0.6 } },
};

type FabricPhysicsMatrix = {
    [key in MaterialName | 'Other']?: {
        [key: string]: Omit<FabricPhysics, 'weightClass'>;
    };
};

const FABRIC_PHYSICS_MATRIX: FabricPhysicsMatrix = {
    'Cotton':    { '0-150':   { stretchFactor: 0.08, stiffness: 0.2, drapeFluidity: 0.8, wrinkleFactor: 0.9, massDensity: 0.3, bendRadius: 'sharp', anisotropicStretch: { warp: 0.03, weft: 0.08 }, surfaceMicrotexture: 'soft matte weave with fine fibers' }, '151-250': { stretchFactor: 0.05, stiffness: 0.4, drapeFluidity: 0.6, wrinkleFactor: 0.7, massDensity: 0.5, bendRadius: 'medium', anisotropicStretch: { warp: 0.02, weft: 0.05 }, surfaceMicrotexture: 'standard cotton weave' }, '251+':    { stretchFactor: 0.03, stiffness: 0.6, drapeFluidity: 0.4, wrinkleFactor: 0.5, massDensity: 0.8, bendRadius: 'broad', anisotropicStretch: { warp: 0.01, weft: 0.03 }, surfaceMicrotexture: 'heavy, dense weave' } },
    'Polyester': { '0-150':   { stretchFactor: 0.10, stiffness: 0.3, drapeFluidity: 0.7, wrinkleFactor: 0.2, massDensity: 0.2, bendRadius: 'sharp', anisotropicStretch: { warp: 0.10, weft: 0.10 }, surfaceMicrotexture: 'smooth, synthetic surface' }, '151-250': { stretchFactor: 0.08, stiffness: 0.5, drapeFluidity: 0.5, wrinkleFactor: 0.1, massDensity: 0.4, bendRadius: 'medium', anisotropicStretch: { warp: 0.08, weft: 0.08 }, surfaceMicrotexture: 'slight synthetic sheen' }, '251+':    { stretchFactor: 0.05, stiffness: 0.7, drapeFluidity: 0.3, wrinkleFactor: 0.1, massDensity: 0.7, bendRadius: 'broad', anisotropicStretch: { warp: 0.05, weft: 0.05 }, surfaceMicrotexture: 'heavy synthetic canvas' } },
    'Denim':     { '0-300':   { stretchFactor: 0.03, stiffness: 0.7, drapeFluidity: 0.3, wrinkleFactor: 0.4, massDensity: 0.7, bendRadius: 'broad', anisotropicStretch: { warp: 0.01, weft: 0.03 }, surfaceMicrotexture: 'visible diagonal twill weave' }, '301-500': { stretchFactor: 0.02, stiffness: 0.9, drapeFluidity: 0.1, wrinkleFactor: 0.2, massDensity: 0.9, bendRadius: 'broad', anisotropicStretch: { warp: 0.01, weft: 0.02 }, surfaceMicrotexture: 'heavy, rigid twill weave' }, '501+':    { stretchFactor: 0.01, stiffness: 1.0, drapeFluidity: 0.0, wrinkleFactor: 0.1, massDensity: 1.0, bendRadius: 'broad', anisotropicStretch: { warp: 0.0, weft: 0.01 }, surfaceMicrotexture: 'extremely rigid, raw denim texture' } },
    'Silk':      { 'any':     { stretchFactor: 0.02, stiffness: 0.1, drapeFluidity: 0.95, wrinkleFactor: 0.9, massDensity: 0.1, bendRadius: 'sharp', anisotropicStretch: { warp: 0.02, weft: 0.02 }, surfaceMicrotexture: 'smooth, high-sheen surface with subtle texture' } },
    'Leather':   { 'any':     { stretchFactor: 0.01, stiffness: 0.8, drapeFluidity: 0.2, wrinkleFactor: 0.3, massDensity: 0.8, bendRadius: 'broad', anisotropicStretch: { warp: 0.01, weft: 0.01 }, surfaceMicrotexture: 'smooth or pebbled grain with semi-gloss finish' } },
    'Wool':      { 'any':     { stretchFactor: 0.15, stiffness: 0.6, drapeFluidity: 0.5, wrinkleFactor: 0.2, massDensity: 0.7, bendRadius: 'broad', anisotropicStretch: { warp: 0.1, weft: 0.15 }, surfaceMicrotexture: 'soft, fuzzy texture with visible fibers' } },
    'Sheer':     { 'any':     { stretchFactor: 0.05, stiffness: 0.1, drapeFluidity: 0.9, wrinkleFactor: 0.6, massDensity: 0.1, bendRadius: 'sharp', anisotropicStretch: { warp: 0.05, weft: 0.05 }, surfaceMicrotexture: 'translucent, fine weave' } },
    'Other':     { 'any':     { stretchFactor: 0.05, stiffness: 0.5, drapeFluidity: 0.5, wrinkleFactor: 0.5, massDensity: 0.5, bendRadius: 'medium', anisotropicStretch: { warp: 0.05, weft: 0.05 }, surfaceMicrotexture: 'standard textile weave' } },
};


// --- LOGIC FUNCTIONS (PHASE 4) ---

function calculateMaterialProperties(blend: MaterialBlendComponent[]): MaterialProperties {
    if (!blend || blend.length === 0) {
        return { ...BASELINE_MATERIAL_PROPERTIES['Other'], blendDescription: 'Unknown Material' };
    }

    const hostComponent = blend.reduce((max, item) => item.percentage > max.percentage ? item : max, blend[0]);
    const otherComponents = blend.filter(item => item !== hostComponent);

    const finalProps: Omit<MaterialProperties, 'blendDescription'> = JSON.parse(JSON.stringify(BASELINE_MATERIAL_PROPERTIES[hostComponent.material]));

    for (const component of otherComponents) {
        const percentage = component.percentage / 100;
        const base = BASELINE_MATERIAL_PROPERTIES[component.material] || BASELINE_MATERIAL_PROPERTIES['Other'];
        switch (component.material) {
            case 'Spandex':
                finalProps.stretch = Math.min(1.0, finalProps.stretch + percentage * 5.0);
                finalProps.wrinkleResistance = Math.min(1.0, finalProps.wrinkleResistance + percentage * 2.0);
                break;
            default:
                finalProps.sheen += base.sheen * percentage;
                finalProps.stretch += base.stretch * percentage;
                finalProps.wrinkleResistance += base.wrinkleResistance * percentage;
                finalProps.lightInteraction.specularResponse += base.lightInteraction.specularResponse * percentage;
                finalProps.lightInteraction.diffuseScattering += base.lightInteraction.diffuseScattering * percentage;
                break;
        }
    }
    
    // Clamp all values to a 0-1 range
    const clamp = (val: number) => Math.max(0, Math.min(1, val));
    finalProps.sheen = clamp(finalProps.sheen);
    finalProps.stretch = clamp(finalProps.stretch);
    finalProps.wrinkleResistance = clamp(finalProps.wrinkleResistance);
    finalProps.lightInteraction.specularResponse = clamp(finalProps.lightInteraction.specularResponse);
    finalProps.lightInteraction.diffuseScattering = clamp(finalProps.lightInteraction.diffuseScattering);

    return {
        ...finalProps,
        blendDescription: blend.map(c => `${c.percentage}% ${c.material}`).join(' / ')
    };
}


function calculateFabricPhysics(garment: WardrobeItem): FabricPhysics | undefined {
    if (!garment.gsm) return undefined;

    const gsm = garment.gsm;
    let primaryMaterial = garment.materialBlend?.[0]?.material || 'Other';
    
    // Garment type can override material for physics simulation
    // e.g., a "Hoodie" is treated like heavy cotton fleece, regardless of blend.
    const garmentType = garment.garmentType?.toLowerCase();
    if (garmentType?.includes('hoodie') || garmentType?.includes('sweatshirt') || garmentType?.includes('sweatpant') || garmentType?.includes('jogger')) {
        primaryMaterial = 'Cotton'; // Treat as heavy fleece
    }
    if (garmentType?.includes('jean')) {
        primaryMaterial = 'Denim';
    }

    const matrix = FABRIC_PHYSICS_MATRIX[primaryMaterial] || FABRIC_PHYSICS_MATRIX['Other']!;
    
    const gsmRangeKey = Object.keys(matrix).find(range => {
        if (range === 'any') return true;
        const [min, max] = range.split('-').map(val => val === '+' ? Infinity : Number(val));
        return gsm >= min && (max === Infinity || gsm <= max);
    }) || 'any';

    const physics = matrix[gsmRangeKey];

    return {
        ...physics,
        weightClass: gsm < 180 ? 'Lightweight' : gsm < 300 ? 'Midweight' : 'Heavyweight',
    };
}

function calculateLengthTermination(garment: WardrobeItem, modelInfo: ModelInfo, selectedSizeLabel?: string): string {
    const fallback = 'at the hip';

    // Determine which model length to use as a reference based on garment category
    const isFullBodyGarment = garment.category === 'Full-Body';
    const modelLengthKey = isFullBodyGarment ? 'fullBodyLength_hps' : 'torsoLength_hps';
    const modelReferenceLengthStr = modelInfo.measurements?.[modelLengthKey];

    if (!modelReferenceLengthStr) {
        return fallback;
    }

    const modelReferenceLength = parseFloat(modelReferenceLengthStr);
    
    const sizeData = garment.measurements?.find(m => m.sizeLabel === selectedSizeLabel) || garment.measurements?.[0];
    if (!sizeData) {
        return fallback;
    }

    const garmentLengthMeasurement = sizeData.measurements.find(m => m.dimension.toLowerCase().includes('length'));
    if (!garmentLengthMeasurement?.value) {
        return fallback;
    }

    const garmentLength = garmentLengthMeasurement.value;

    if (!modelReferenceLength || modelReferenceLength === 0) {
        return fallback;
    }

    const ratio = garmentLength / modelReferenceLength;

    if (isFullBodyGarment) {
        if (ratio < 0.65) return 'at the mid-thigh (mini dress length)';
        if (ratio < 0.75) return 'just above the knee';
        if (ratio < 0.85) return 'at the knee';
        if (ratio < 0.95) return 'at the mid-calf (midi length)';
        if (ratio < 1.05) return 'at the ankle (maxi length)';
        return 'at floor length';
    } else { // Tops, Outerwear
        if (ratio < 0.8) return 'well above the waist (cropped length)';
        if (ratio < 0.95) return 'just above the waist';
        if (ratio < 1.05) return 'at the natural waist';
        if (ratio < 1.2) return 'at the hip';
        if (ratio < 1.4) return 'at the upper thigh (tunic length)';
        return 'at the mid-thigh';
    }
}

function calculateTensionMap(garment: WardrobeItem, modelInfo: ModelInfo, selectedSizeLabel?: string): TensionMap {
    const fitProfile = garment.fitProfile || {};
    const legacyFit = garment.fit;

    // Default fallback tension map
    const defaultMap: TensionMap = {
        torsoTension: { bustEaseInches: 2.5, underBustEaseInches: 2.7, waistEaseInches: 3.0 },
        sleeveProfile: { tightness: 'fitted', length: 'short' },
        shoulderFit: 'fitted_seam',
        lengthTermination: 'at the waist' // This will be overwritten
    };

    // --- Apply Fit Profile modifications (Primary) ---
    switch (fitProfile.torsoFit) {
        case 'Snug':
            defaultMap.torsoTension = { bustEaseInches: -1.0, underBustEaseInches: -0.8, waistEaseInches: -0.5 };
            break;
        case 'Fitted':
            defaultMap.torsoTension = { bustEaseInches: 1.0, underBustEaseInches: 1.2, waistEaseInches: 1.5 };
            break;
        case 'Relaxed':
            defaultMap.torsoTension = { bustEaseInches: 4.0, underBustEaseInches: 4.2, waistEaseInches: 4.5 };
            break;
        case 'Oversized':
            defaultMap.torsoTension = { bustEaseInches: 6.0, underBustEaseInches: 6.2, waistEaseInches: 6.5 };
            defaultMap.shoulderFit = 'drop_shoulder';
            break;
    }

    switch (fitProfile.sleeveFit) {
        case 'Cap':
            defaultMap.sleeveProfile = { tightness: 'compression', length: 'cap' };
            break;
        case 'Fitted':
            defaultMap.sleeveProfile.tightness = 'fitted';
            break;
        case 'Loose':
            defaultMap.sleeveProfile.tightness = 'loose';
            break;
    }

    // --- Apply Legacy fit modifications if no fitProfile exists ---
    if (Object.keys(fitProfile).length === 0) {
        switch (legacyFit) {
            case 'Slim':
                defaultMap.torsoTension = { bustEaseInches: 1.0, underBustEaseInches: 1.2, waistEaseInches: 1.5 };
                break;
            case 'Loose':
                defaultMap.torsoTension = { bustEaseInches: 4.0, underBustEaseInches: 4.2, waistEaseInches: 4.5 };
                defaultMap.shoulderFit = 'drop_shoulder';
                break;
            case 'Oversized':
                defaultMap.torsoTension = { bustEaseInches: 6.0, underBustEaseInches: 6.2, waistEaseInches: 6.5 };
                defaultMap.shoulderFit = 'drop_shoulder';
                break;
        }
    }
    
    // ALWAYS calculate the definitive length termination based on measurements.
    defaultMap.lengthTermination = calculateLengthTermination(garment, modelInfo, selectedSizeLabel);

    // --- Refine with measurements if available (Secondary) ---
    const heightInInches = modelInfo.height ? parseHeight(modelInfo.height) : null;
    if (!heightInInches || !garment.measurements || garment.measurements.length === 0) {
        return defaultMap; // Return early if we can't do numeric refinement
    }

    const sizeData = garment.measurements.find(m => m.sizeLabel === selectedSizeLabel) || garment.measurements[0];
    if (!sizeData) {
        return defaultMap;
    };

    const bustCirc = modelInfo.measurements?.bust ? parseFloat(modelInfo.measurements.bust) : heightInInches * 0.52;
    const underBustCirc = modelInfo.measurements?.underbust ? parseFloat(modelInfo.measurements.underbust) : bustCirc * 0.9;
    const waistCirc = modelInfo.measurements?.waist ? parseFloat(modelInfo.measurements.waist) : heightInInches * 0.45;
    
    const getMeasurement = (dim: string) => sizeData.measurements.find(m => m.dimension.toLowerCase().replace(/[\s_]/g, '').includes(dim))?.value;

    const garmentChest = getMeasurement('chest') || getMeasurement('bust');
    const garmentWaist = getMeasurement('waist') || garmentChest; // Fallback to chest for straight-cut items
    
    // If measurements are available, they provide a more accurate ease calculation
    if (garmentChest) {
        // Garment measurement is typically flat width, so double for circumference
        const garmentChestCirc = garmentChest * 2;
        const ease = parseFloat(((garmentChestCirc - bustCirc) / 2).toFixed(2));
        defaultMap.torsoTension.bustEaseInches = ease;
        // Estimate underbust ease by maintaining proportion or using a slight taper
        const bustToUnderBustRatio = underBustCirc / bustCirc;
        defaultMap.torsoTension.underBustEaseInches = parseFloat((( (garmentChestCirc * bustToUnderBustRatio) - underBustCirc) / 2).toFixed(2));
    }
    
    if (garmentWaist) {
        const garmentWaistCirc = garmentWaist * 2;
        defaultMap.torsoTension.waistEaseInches = parseFloat(((garmentWaistCirc - waistCirc) / 2).toFixed(2));
    }

    return defaultMap;
}

function getDesignProperties(garment: WardrobeItem): DesignProperties | undefined {
    if (!garment.designApplication || garment.designApplication === 'No Design') return undefined;
    
    let description = '';
    switch(garment.designApplication) {
        case 'Embroidery': description = 'has the raised, 3D texture of stitched embroidery, catching light on its threads.'; break;
        case 'Vinyl': description = 'sits on top of the fabric with a slight semi-gloss sheen, creating sharp creases.'; break;
        case 'Puff Print': description = 'is a 3D, raised puff print that should look soft and cast subtle shadows.'; break;
        case 'DTG': default: description = 'is printed directly into the fabric (DTG), so it should be matte and follow the fabric\'s folds perfectly.'; break;
    }
    return { description };
}

export function generateSimulationDirective(garment: WardrobeItem, modelInfo: ModelInfo, selectedSizeLabel?: string): SimulationDirective {
    return {
        materialProperties: calculateMaterialProperties(garment.materialBlend),
        fabricPhysics: calculateFabricPhysics(garment),
        tensionMap: calculateTensionMap(garment, modelInfo, selectedSizeLabel),
        designProperties: getDesignProperties(garment),
        fitProfile: garment.fitProfile,
    };
}
