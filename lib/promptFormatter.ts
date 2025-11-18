/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import { SimulationDirective, TensionMap, FabricPhysics, MaterialProperties, DesignProperties, WardrobeItem, FitProfile } from '../types';

function formatFitProfile(profile: FitProfile | undefined): string {
    if (!profile || Object.keys(profile).length === 0) return '';
    let intent = `- **CRITICAL FIT INTENT:** This is a **${profile.style || 'Standard'}** style garment, designed to be **${profile.length || 'Standard'}** in length with a **${profile.torsoFit || 'Fitted'}** torso.\n`;
    if (profile.silhouette) {
        intent += `  - It has a **${profile.silhouette}** silhouette.\n`;
    }
    return intent;
}


function formatTensionMap(map: TensionMap): string {
    let fitProfile = `- **FITMENT & TENSION MAP:** Execute the following zoned physical fit mapping.\n`;
    
    const { bustEaseInches, waistEaseInches, underBustEaseInches } = map.torsoTension;
    fitProfile += `  - **Torso Tension:**\n`;
    fitProfile += `    - The garment MUST have **${bustEaseInches > 0 ? '+' : ''}${bustEaseInches?.toFixed(2)} inches of ease at the bust**.\n`;
    fitProfile += `    - It MUST have **${underBustEaseInches > 0 ? '+' : ''}${underBustEaseInches?.toFixed(2)} inches of ease at the under-bust**.\n`;
    fitProfile += `    - It MUST have **${waistEaseInches > 0 ? '+' : ''}${waistEaseInches?.toFixed(2)} inches of ease at the waist**.\n`;
    fitProfile += `    - Render the fabric drape according to these ease values (e.g., negative ease will be taut, large positive ease will create folds).\n`;

    if (bustEaseInches < -0.5) { // Threshold for significant compression
        fitProfile += `  - **CRITICAL BODY RESPONSE (Compression):** This is a high-tension, snug fit garment.\n`;
        fitProfile += `    - You MUST render realistic compression of the soft tissue underneath the garment. For the bust area, this means the breasts should be slightly compressed and reshaped by the garment's tight fit, appearing contained within it. The effect must be natural, not exaggerated.\n`;
        fitProfile += `    - The fabric must not clip through the body; it must visibly press into it.\n`;
    }
    
    const { tightness, length } = map.sleeveProfile;
    fitProfile += `  - **Sleeve Profile:**\n`;
    switch (tightness) {
        case 'compression': fitProfile += `    - The sleeves are under **compression fit (negative ease)**. Render them as taut, conforming to the arm's muscle definition.\n`; break;
        case 'loose': fitProfile += `    - The sleeves are **loose**. Render them with significant drape and folds.\n`; break;
        case 'fitted': default: fitProfile += `    - The sleeves are **fitted** to the arm, with minimal ease. Render them following the arm's contour with small, natural creases.\n`; break;
    }
    fitProfile += `    - The sleeves are **${length}** length.\n`;
    
    if (map.shoulderFit === 'drop_shoulder') {
        fitProfile += `  - **Shoulders:** This is a **drop-shoulder** garment. The shoulder seam MUST be rendered displaced laterally off the model's natural shoulder tip.\n`;
    } else {
        fitProfile += `  - **Shoulders:** The shoulder seam is **fitted**. It MUST sit directly on the model's natural acromion bone.\n`;
    }

    fitProfile += `  - **CRITICAL HEMLINE RULING:** The final rendered hemline of the garment MUST terminate **${map.lengthTermination}**. This is an absolute physical constraint based on the garment's real-world length and is not open to artistic interpretation.\n`;
    
    return fitProfile;
}

function formatFabricPhysics(physics: FabricPhysics | undefined, gsm: number | undefined): string {
    if (!physics) return '';
    
    let desc = `- **FABRIC PHYSICS (GSM: ${gsm}):**\n`;
    
    desc += `  - **Structure & Bending:** Stiffness is ${physics.stiffness?.toFixed(1)}/1.0. This fabric creates **${physics.bendRadius}-radius folds**. Do not render sharp, angular creases unless the material is thin and has low wrinkle resistance.\n`;
    if (physics.anisotropicStretch) {
        desc += `  - **Anisotropic Stretch (${(physics.anisotropicStretch.weft * 100)?.toFixed(0)}% weft / ${(physics.anisotropicStretch.warp * 100)?.toFixed(0)}% warp):** The fabric has different stretch properties along its weave. It will stretch more horizontally around the body but hang more tautly under gravity vertically.\n`;
    }
    desc += `  - **Surface Micro-texture:** The surface is not perfectly smooth. Render it with the texture of a **'${physics.surfaceMicrotexture}'**, which should be visible in highlights and close-ups.\n`;
    desc += `  - **Gravity & Mass:** Mass Density is ${physics.massDensity?.toFixed(1)}/1.0. Render the garment's hang and motion with a realistic sense of weight.\n`;
    
    return desc;
}

function formatMaterialProperties(props: MaterialProperties): string {
    let desc = `- **MATERIAL DEFINITION (Blend: ${props.blendDescription}):**\n`;

    if (props.lightInteraction) {
        desc += `  - **Light Interaction (Specular: ${props.lightInteraction.specularResponse?.toFixed(1)}, Diffuse: ${props.lightInteraction.diffuseScattering?.toFixed(1)}):**\n`;
        if (props.lightInteraction.specularResponse > 0.6) desc += `    - Render sharp, defined highlights (specular reflections) characteristic of a satin, silk, or leather-like finish.\n`;
        else if (props.lightInteraction.specularResponse > 0.3) desc += `    - Render soft, scattered highlights (a subtle sheen or luster).\n`;
        else desc += `    - Render a mostly matte surface with diffuse light and minimal specular highlights.\n`;
    }
    
    if (props.stretch > 0.3) desc += `  - **Elasticity:** High stretch content. The fabric must conform closely to the body's shape, especially at tension points, forming soft, stretched folds rather than sharp angular creases.\n`;
    
    if (props.wrinkleResistance < 0.4) desc += `  - **Wrinkling:** This material is prone to wrinkling; render fine, natural micro-creases and memory folds, especially around joints.\n`;

    return desc;
}

function formatDesignProperties(props: DesignProperties | undefined): string {
    if (!props) return '';
    return `- **DESIGN APPLICATION:** The graphic on the garment ${props.description}\n`;
}

/**
 * Takes a structured SimulationDirective and formats it into a rich,
 * technical, and unambiguous directive for the Gemini prompt.
 */
export function formatDirectiveForPrompt(directive: SimulationDirective, garmentInfo: Pick<WardrobeItem, 'gsm' | 'garmentType'>): string {
    let description = "--- \n**INITIATE VIRTUAL GARMENT SIMULATION DIRECTIVE:**\n";

    if (garmentInfo.garmentType) {
        description += `- **GARMENT TYPE:** This is a **${garmentInfo.garmentType}**. The simulation must respect the typical construction and fit of this type of clothing (e.g., a Hoodie has a hood and cuffs, Jeans are structured, etc.).\n`;
    }
    
    description += formatFitProfile(directive.fitProfile);
    description += formatTensionMap(directive.tensionMap);
    description += formatFabricPhysics(directive.fabricPhysics, garmentInfo.gsm);
    description += formatMaterialProperties(directive.materialProperties);
    description += formatDesignProperties(directive.designProperties);

    description += 'Render all texture, lighting interaction, and drape according to this physical simulation directive.\n';
    return description;
}
