
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import { GoogleGenAI, GenerateContentResponse, Modality, Type } from "@google/genai";
import { WardrobeItem, ModelInfo, ShootTemplate, SizeMeasurement, RenderStyle, GarmentView, CampaignBrief, CampaignModel, SavedModel, IdentifiedItem, ProductGarment, GarmentVariant, MaterialName, Fit, DesignApplication, Gender, GarmentCategory, UserDefinedProperty, Variation, FlatLaySettings, FeatureSpotlight, MarketingCopy, VisualFeature, Physique, FitProfile, BodyShape, AIFitAnalysis } from "../types";
import { generateSimulationDirective } from "../lib/realismEngine";
import { formatDirectiveForPrompt } from "../lib/promptFormatter";
import { SceneOverrides } from '../components/PosePanel';

const API_TIMEOUT = 60000; // 60 seconds

// Base enums for dynamic schema creation
const GENDERS: Gender[] = ['Unisex', 'Male', 'Female'];
const CATEGORIES: GarmentCategory[] = ['Top', 'Bottom', 'Full-Body', 'Outerwear', 'Accessory', 'Footwear'];
const MATERIALS: MaterialName[] = ['Cotton', 'Polyester', 'Spandex', 'Denim', 'Silk', 'Leather', 'Wool', 'Sheer', 'Other'];
const FITS: Fit[] = ['Slim', 'Regular', 'Loose', 'Oversized'];
const DESIGN_APPLICATIONS: DesignApplication[] = ['DTG', 'Embroidery', 'Screen Print', 'Puff Print', 'No Design'];
const WEAVE_TYPES = ['Jersey', 'Twill', 'Pique', 'Slub', 'Rib-Knit', 'Fleece', 'French Terry'];
const MANUFACTURING_FINISHES = ['None', 'Garment-Dyed', 'Stonewashed', 'Brushed Fleece'];
const CONSTRUCTION_DETAILS = ['flatlock_seams', 'ribbed_cuffs', 'raw_hem', 'double_stitched_seams'];


const BASELINE_CONSTRAINTS = `
CRITICAL ANATOMICAL & QUALITY REQUIREMENTS:
- The entire pose must be physically possible for a human body.
- All joints (shoulders, elbows, hips, knees, ankles) must bend naturally in anatomically correct directions. Do not create broken or backward-bending limbs.
- All limbs must be properly proportioned and visibly connected to the torso at their respective joints. Do not create floating or disconnected body parts.
- The head must sit naturally on the neck and be properly connected to the shoulders.
- The spine must maintain a natural alignment and not be impossibly twisted.
- Weight distribution must appear physically stable and realistic for the pose. Feet should be firmly on the ground unless the pose involves jumping or lifting a leg.
- All hands and feet must be fully visible and anatomically correct (e.g., 5 fingers per hand).
- Clothing and hair must hang and drape naturally according to gravity.
`;

const callGeminiWithTimeout = async <T>(
    geminiCall: Promise<T>,
    signal?: AbortSignal
): Promise<T> => {
    return new Promise(async (resolve, reject) => {
        const timeoutId = setTimeout(() => {
            reject(new DOMException('The request timed out after 60 seconds.', 'TimeoutError'));
        }, API_TIMEOUT);

        const handleAbort = () => {
            clearTimeout(timeoutId);
            reject(new DOMException('Operation cancelled by user.', 'AbortError'));
        };

        signal?.addEventListener('abort', handleAbort);

        try {
            const result = await geminiCall;
            clearTimeout(timeoutId);
            resolve(result);
        } catch (error) {
            clearTimeout(timeoutId);
            reject(error);
        } finally {
            signal?.removeEventListener('abort', handleAbort);
        }
    });
};

const fileToPart = async (file: File) => {
    const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = error => reject(error);
    });
    const { mimeType, data } = dataUrlToParts(dataUrl);
    return { inlineData: { mimeType, data } };
};

const dataUrlToParts = (dataUrl: string) => {
    const arr = dataUrl.split(',');
    if (arr.length < 2) throw new Error("Invalid data URL");
    const mimeMatch = arr[0].match(/:(.*?);/);
    if (!mimeMatch || !mimeMatch[1]) throw new Error("Could not parse MIME type from data URL");
    return { mimeType: mimeMatch[1], data: arr[1] };
}

const dataUrlToPart = (dataUrl: string) => {
    const { mimeType, data } = dataUrlToParts(dataUrl);
    return { inlineData: { mimeType, data } };
}

const handleApiResponse = (response: GenerateContentResponse): string => {
    if (response.promptFeedback?.blockReason) {
        const { blockReason, blockReasonMessage } = response.promptFeedback;
        const errorMessage = `Request was blocked. Reason: ${blockReason}. ${blockReasonMessage || ''}`;
        throw new Error(errorMessage);
    }

    // Find the first image part in any candidate
    for (const candidate of response.candidates ?? []) {
        const imagePart = candidate.content?.parts?.find(part => part.inlineData);
        if (imagePart?.inlineData) {
            const { mimeType, data } = imagePart.inlineData;
            return `data:${mimeType};base64,${data}`;
        }
    }

    const finishReason = response.candidates?.[0]?.finishReason;
    if (finishReason && finishReason !== 'STOP') {
        const errorMessage = `Image generation stopped unexpectedly. Reason: ${finishReason}. This often relates to safety settings.`;
        throw new Error(errorMessage);
    }
    const textFeedback = response.text?.trim();
    const errorMessage = `The AI model did not return an image. ` + (textFeedback ? `The model responded with text: "${textFeedback}"` : "This can happen due to safety filters or if the request is too complex. Please try a different item.");
    throw new Error(errorMessage);
};

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY! });
const imageModel = 'gemini-2.5-flash-image';
const textModel = 'gemini-2.5-flash';

// NEW: Internal function for the "Analyze" step.
const analyzeGarmentVisuals = async (garmentImageUrl: string, signal?: AbortSignal): Promise<{
    garmentType: string;
    sleeveLength: string;
    garmentLength: string;
}> => {
    const imagePart = dataUrlToPart(garmentImageUrl);
    const textPrompt = `You are a fashion technical designer. Analyze the provided garment image and return its key structural features.
- What is the garment type? (e.g., Hoodie, T-Shirt, Jeans)
- What is the sleeve length? (e.g., Full-length, Short-sleeve, Sleeveless)
- What is the garment's overall length? (e.g., Waist-length, Cropped, Hip-length, Knee-length)
Your response MUST be a valid JSON object. Do not include any other text or markdown.`;

    const schema = {
        type: Type.OBJECT,
        properties: {
            garmentType: { type: Type.STRING },
            sleeveLength: { type: Type.STRING },
            garmentLength: { type: Type.STRING },
        },
        required: ['garmentType', 'sleeveLength', 'garmentLength']
    };

    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: textModel,
        contents: { parts: [{ text: textPrompt }, imagePart] },
        config: { responseMimeType: "application/json", responseSchema: schema },
    }), signal);

    try {
        return JSON.parse(response.text);
    } catch (e) {
        console.error("Failed to parse JSON from analyzeGarmentVisuals:", response.text, e);
        // Return a safe default if analysis fails
        return { garmentType: "Garment", sleeveLength: "Not specified", garmentLength: "Not specified" };
    }
};

// New Analysis Functions for Campaign Director
export const analyzeStyleReference = async (imageFile: File, signal?: AbortSignal): Promise<{ vibe: string, suggestedName?: string }> => {
    const imagePart = await fileToPart(imageFile);
    const prompt = `You are a high-end fashion art director. Analyze this campaign reference image.
    
    1. Extract a concise but descriptive 'vibe' (lighting, mood, setting, color palette).
    2. Suggest a creative 'Campaign Name' based on the aesthetic.

    Return ONLY a JSON object.`;

    const schema = {
        type: Type.OBJECT,
        properties: {
            vibe: { type: Type.STRING },
            suggestedName: { type: Type.STRING }
        },
        required: ['vibe']
    };

    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: textModel,
        contents: { parts: [{ text: prompt }, imagePart] },
        config: { responseMimeType: "application/json", responseSchema: schema },
    }), signal);

    return JSON.parse(response.text);
};

export const analyzeShotReference = async (imageFile: File, signal?: AbortSignal): Promise<{ visualPrompt: string }> => {
    const imagePart = await fileToPart(imageFile);
    const prompt = `You are a director of photography. Analyze this image and write a precise 'visual prompt' to recreate this specific shot.
    Focus on: Pose, Camera Angle (low/high/eye-level), Framing (close-up/full-body), and interaction with environment.
    
    Return ONLY a JSON object.`;

    const schema = {
        type: Type.OBJECT,
        properties: {
            visualPrompt: { type: Type.STRING }
        },
        required: ['visualPrompt']
    };

    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: textModel,
        contents: { parts: [{ text: prompt }, imagePart] },
        config: { responseMimeType: "application/json", responseSchema: schema },
    }), signal);

    return JSON.parse(response.text);
};

async function verifyModelIdentity(
    originalModelUrl: string,
    generatedImageUrl: string,
    signal?: AbortSignal
): Promise<{ isConsistent: boolean; discrepancies: string[] }> {
    const originalModelPart = dataUrlToPart(originalModelUrl);
    const generatedImagePart = dataUrlToPart(generatedImageUrl);

    const prompt = `You are an expert biometric and continuity analyst. Compare the person in the 'Original Model Image' to the person in the 'Generated Image'. Perform a multi-faceted identity consistency check.

1.  **Facial Identity:** Are the key facial features (eye shape and color, nose structure, mouth shape, jawline) consistent?
2.  **Body Shape:** Is the overall body shape, physique, and proportions (e.g., 'Pear' shape, shoulder-to-waist ratio) consistent?
3.  **Skin Tone:** Is the skin tone identical?

Your response MUST be a valid JSON object with a boolean \`isConsistent\` and an array \`discrepancies\` listing any specific issues you found (e.g., 'Face appears wider', 'Body physique is slimmer', 'Eyes are a different color').`;

    const schema = {
        type: Type.OBJECT,
        properties: {
            isConsistent: { type: Type.BOOLEAN },
            discrepancies: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['isConsistent', 'discrepancies']
    };

    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: textModel,
        contents: { parts: [{ text: prompt }, originalModelPart, generatedImagePart] },
        config: { responseMimeType: "application/json", responseSchema: schema },
    }), signal);

    try {
        const parsed = JSON.parse(response.text);
        if (typeof parsed.isConsistent === 'boolean' && Array.isArray(parsed.discrepancies)) {
            return parsed;
        }
        console.warn("Failed to parse identity verification, assuming consistency.", parsed);
        return { isConsistent: true, discrepancies: [] };
    } catch (e) {
        console.error("Failed to parse JSON from verifyModelIdentity:", response.text, e);
        return { isConsistent: true, discrepancies: [] };
    }
}


export const analyzePoseFromImage = async (imageFile: File, signal?: AbortSignal): Promise<{
    poseDescription: string;
    backgroundDescription: string;
    lightingDescription: string;
    cameraLensSuggestion: string;
}> => {
    const imagePart = await fileToPart(imageFile);
    const textPrompt = `You are an expert art director and pose analyst for a high-end fashion photoshoot. Your task is to analyze the provided image and deconstruct it into a set of clear, actionable instructions for a virtual model photoshoot.

Analyze the following aspects:
1.  **Pose:** Describe the main subject's pose in detail. Use imperative commands as if you were instructing a model. Be specific about limb placement, body angle, head tilt, and expression.
2.  **Background:** Describe the environment or background behind the model.
3.  **Lighting:** Describe the lighting style (e.g., "soft studio light," "dramatic side lighting," "golden hour sunlight").
4.  **Camera & Lens:** Based on the perspective and field of view, suggest an appropriate camera lens from these options: '35mm f/2.0 (Wide)', '50mm f/1.4 (Standard)', '85mm f/1.8 (Portrait)', '135mm f/2.0 (Telephoto)'.

CRITICAL RULE: Your response MUST be a valid JSON object that strictly adheres to the provided schema. Do not include any other text, explanations, or markdown formatting.`;

    const schema = {
        type: Type.OBJECT,
        properties: {
            poseDescription: {
                type: Type.STRING,
                description: "A detailed, imperative description of the model's pose."
            },
            backgroundDescription: {
                type: Type.STRING,
                description: "A description of the scene's background."
            },
            lightingDescription: {
                type: Type.STRING,
                description: "A description of the lighting style."
            },
            cameraLensSuggestion: {
                type: Type.STRING,
                description: "A suggested camera lens (e.g., '85mm f/1.8 (Portrait)')."
            }
        },
        required: ['poseDescription', 'backgroundDescription', 'lightingDescription', 'cameraLensSuggestion']
    };

    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: textModel, // Use text model as it's multimodal with image input
        contents: { parts: [{ text: textPrompt }, imagePart] },
        config: {
            responseMimeType: "application/json",
            responseSchema: schema,
        },
    }), signal);

    try {
        const parsed = JSON.parse(response.text);
        // Add a check to ensure the suggested lens is one of the valid options
        const validLenses = ['35mm f/2.0 (Wide)', '50mm f/1.4 (Standard)', '85mm f/1.8 (Portrait)', '135mm f/2.0 (Telephoto)'];
        if (!validLenses.includes(parsed.cameraLensSuggestion)) {
            // Fallback to a default if the model hallucinates
            parsed.cameraLensSuggestion = '85mm f/1.8 (Portrait)';
        }
        return parsed;
    } catch (e) {
        console.error("Failed to parse JSON from analyzePoseFromImage:", response.text, e);
        throw new Error("The AI failed to analyze the pose. The response was not in the expected JSON format.");
    }
};

export const analyzeModelFromImage = async (imageFile: File, signal?: AbortSignal): Promise<{
    description: string;
    gender: Gender;
    physique: Physique;
    height: string;
}> => {
    const imagePart = await fileToPart(imageFile);
    const textPrompt = `You are an expert casting director and character artist. Your task is to analyze the provided image of a person and extract their key physical attributes for a virtual model creation tool.

**Analysis Steps:**
1.  **Overall Impression:** Form a holistic view of the person's appearance.
2.  **Detailed Description:** Write a detailed, flattering, and descriptive paragraph for the 'description' field. Focus on facial features, hair style and color, skin tone, and overall aesthetic.
3.  **Infer Gender:** Determine the model's gender from the options: 'Female', 'Male', 'Unisex'.
4.  **Infer Physique:** Classify their body type from the options: 'Slim', 'Average', 'Athletic', 'Curvy'.
5.  **Estimate Height:** Provide a realistic height estimation in feet and inches (e.g., "5ft 9in").

**CRITICAL RULES:**
- Your response MUST be a valid JSON object that strictly adheres to the provided schema.
- Do not include any other text, explanations, or markdown formatting.`;

    const schema = {
        type: Type.OBJECT,
        properties: {
            description: {
                type: Type.STRING,
                description: "A detailed, flattering description of the person's physical appearance."
            },
            gender: {
                type: Type.STRING,
                enum: ['Female', 'Male', 'Unisex']
            },
            physique: {
                type: Type.STRING,
                enum: ['Slim', 'Average', 'Athletic', 'Curvy']
            },
            height: {
                type: Type.STRING,
                description: "An estimated height in feet and inches (e.g., '5ft 10in')."
            }
        },
        required: ['description', 'gender', 'physique', 'height']
    };

    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: textModel,
        contents: { parts: [{ text: textPrompt }, imagePart] },
        config: {
            responseMimeType: "application/json",
            responseSchema: schema,
        },
    }), signal);

    try {
        const parsed = JSON.parse(response.text);
        // Basic validation
        if (typeof parsed.description === 'string' && ['Female', 'Male', 'Unisex'].includes(parsed.gender)) {
            return parsed;
        }
        throw new Error("Parsed JSON has invalid data types.");
    } catch (e) {
        console.error("Failed to parse JSON from analyzeModelFromImage:", response.text, e);
        throw new Error("The AI failed to analyze the model. The response was not in the expected JSON format.");
    }
};

export const generateFeatureImage = async (garmentImage: string, prompt: string, signal?: AbortSignal): Promise<string> => {
    const garmentPart = dataUrlToPart(garmentImage);
    const fullPrompt = `You are an expert product photographer specializing in hyper-realistic macro shots.
    - **TASK:** Given a full image of a garment for context and a specific instruction, you must generate a NEW, ultra-realistic, high-resolution macro photograph that focuses ONLY on the described detail.
    - **INSTRUCTION:** "${prompt}"
    - **CONTEXT IMAGE:** The provided image of the full garment. Use this to understand the garment's material, color, and construction.
    - **CRITICAL RULES:**
        1. The output image MUST be a close-up that visually represents the instruction. Do not show the full garment.
        2. The lighting MUST be clean, neutral studio light that showcases the material's quality.
        3. Do NOT include any people, models, or body parts.
        4. Return ONLY the final, photorealistic image.`;
    
    const parts = [{ text: fullPrompt }, garmentPart];

    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: imageModel,
        contents: { parts },
        config: {
            responseModalities: [Modality.IMAGE],
        },
    }), signal);

    return handleApiResponse(response);
};

export const generateMarketingCopy = async (garment: WardrobeItem, variant: GarmentVariant, signal?: AbortSignal): Promise<MarketingCopy> => {
    const garmentData = JSON.stringify({
        name: garment.name,
        description: garment.description,
        type: garment.garmentType,
        category: garment.category,
        fit: garment.fit,
        materialBlend: garment.materialBlend,
        gsm: garment.gsm,
        construction_details: garment.construction_details,
        manufacturing_finish: garment.manufacturing_finish,
    }, null, 2);

    const prompt = `You are an expert e-commerce copywriter for a modern, minimalist fashion brand. Your tone is clean, informative, and aspirational.

Given the following technical JSON data for a garment, including a free-text 'description', your task is to generate compelling marketing copy. The 'description' field is the most important source of truth for the product's unique character.

**Chain of Thought:**
1.  **Analyze Data:** Review all provided garment data. Prioritize the 'description' field for creative and unique details. Use the other fields for technical accuracy.
2.  **Generate "Features":** Based primarily on the 'description' and supplemented by other data, create exactly 4 concise, benefit-oriented bullet points. For each bullet point, ALSO generate a short, descriptive prompt that a separate image generation AI can use to create a photorealistic macro shot visually representing that feature.
3.  **Generate "Details":** Write 2-3 sentences providing more context. This section should feel like the main product description paragraph. Use the 'description' field as your main inspiration.
4.  **Generate "Materials & Care":**
    *   Format the \`materialBlend\` into a human-readable "Fabric details" string.
    *   Generate a standard set of "Washing instructions" suitable for the primary material (e.g., cotton or denim). Include common advice like "Machine wash cold," "Wash dark colors separately," "Do not tumble dry."

**Garment Data:**
${garmentData}

**CRITICAL RULES:**
-   You MUST respond ONLY with a valid JSON object that strictly matches the schema. Do not include any other text, explanations, or markdown formatting.
-   The copy should be engaging and suitable for a product page on a website.`;

    const schema = {
        type: Type.OBJECT,
        properties: {
            features: {
                type: Type.ARRAY,
                description: "Exactly 4 features, each with text and an image prompt.",
                items: {
                    type: Type.OBJECT,
                    properties: {
                        text: { type: Type.STRING, description: "The user-facing feature description." },
                        image_prompt: { type: Type.STRING, description: "A detailed prompt for an image AI to generate a macro shot of this feature (e.g., 'A macro shot of the thick, ribbed cuffs')." }
                    },
                    required: ['text', 'image_prompt']
                }
            },
            details: {
                type: Type.ARRAY,
                description: "2-3 sentences for the main 'Details' description paragraph.",
                items: { type: Type.STRING }
            },
            materials_care: {
                type: Type.OBJECT,
                properties: {
                    fabric_details: {
                        type: Type.ARRAY,
                        description: "A formatted string detailing the fabric composition.",
                        items: { type: Type.STRING }
                    },
                    washing_instructions: {
                        type: Type.ARRAY,
                        description: "A list of standard washing and care instructions.",
                        items: { type: Type.STRING }
                    }
                },
                required: ['fabric_details', 'washing_instructions']
            }
        },
        required: ['features', 'details', 'materials_care']
    };

    const textResponse: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: textModel,
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: schema,
        },
    }), signal);

    let parsedTextData;
    try {
        parsedTextData = JSON.parse(textResponse.text);
    } catch (e) {
        console.error("Failed to parse JSON from generateMarketingCopy text step:", textResponse.text, e);
        throw new Error("The AI failed to generate marketing copy in the expected format.");
    }

    const garmentImage = variant.views.front;
    const imagePromises = parsedTextData.features.map((feature: { text: string, image_prompt: string }) => 
        generateFeatureImage(garmentImage, feature.image_prompt, signal)
    );

    const imageUrls = await Promise.all(imagePromises);

    const visualFeatures: VisualFeature[] = parsedTextData.features.map((feature: any, index: number) => ({
        id: `vf-${Date.now()}-${index}`,
        text: feature.text,
        image_prompt: feature.image_prompt,
        imageUrl: imageUrls[index],
    }));

    return {
        features: visualFeatures,
        details: parsedTextData.details,
        materials_care: parsedTextData.materials_care,
    };
};

export const generateCampaignCaptions = async (garments: WardrobeItem[], vibe: string, signal?: AbortSignal): Promise<{ technical: string; vibe: string; story: string; }> => {
    const garmentDescriptions = garments.map(g => `${g.name} (${g.materialBlend.map(m => m.material).join(', ')})`).join(', ');
    const prompt = `You are a social media manager for a fashion brand. Create 3 distinct caption options for an Instagram post featuring: ${garmentDescriptions}.
    
    Campaign Vibe: ${vibe}
    
    Output 3 captions:
    1. Technical: Focus on fabric, quality, and utility.
    2. Vibe: Short, punchy, cool.
    3. Story: A longer, narrative paragraph setting a mood.

    Return ONLY a valid JSON object.`;

    const schema = {
        type: Type.OBJECT,
        properties: {
            technical: { type: Type.STRING },
            vibe: { type: Type.STRING },
            story: { type: Type.STRING },
        },
        required: ['technical', 'vibe', 'story']
    };

    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: textModel,
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: schema,
        },
    }), signal);

    try {
        return JSON.parse(response.text);
    } catch (e) {
        throw new Error("Failed to generate captions.");
    }
};


export const generateScene = async (
    modelInfo: ModelInfo, 
    garments: ProductGarment[], 
    wardrobe: WardrobeItem[], 
    template: ShootTemplate, 
    size?: string, 
    overrides?: SceneOverrides, 
    signal?: AbortSignal,
    skipVerification?: boolean
): Promise<{ imageUrl: string; success: boolean; discrepancies: string[] }> => {
    
    // This case handles generating a bare model or a model in neutral athletic wear.
    if (garments.length === 0 || overrides?.generateBareModel) {
        const poseInstruction = overrides?.poseInstruction || template.posePresets[0].instruction;
        const attireInstruction = overrides?.generateBareModel
            ? `**ATTIRE:** The model must be anatomically correct and rendered without any garments or clothing. The result should be tasteful and suitable for a professional fashion context, avoiding any explicit content.`
            : `**ATTIRE:** The model must be wearing simple, form-fitting, neutral gray athletic wear (a tank top and shorts).`;
        const posePrompt = `
            **TASK: Create a Posed Model Image**
            **CRITICAL IDENTITY LOCK:** You MUST use the provided base model image as the definitive source for the person's identity. Preserve their exact facial features, body shape, and skin tone. Do not change the person.
            
            **POSE INSTRUCTION:** Your ONLY task is to change the model's pose to: "${poseInstruction}".
            
            ${attireInstruction}
            **BACKGROUND:** The background must be a clean, seamless, light gray studio background.
            
            ${BASELINE_CONSTRAINTS}
            Return ONLY the final image of the posed model.
        `;

        const modelImagePart = dataUrlToPart(modelInfo.imageUrl);
        const poseParts = [{ text: posePrompt }, modelImagePart];

        const poseResponse: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
            model: imageModel,
            contents: { parts: poseParts },
            config: { responseModalities: [Modality.IMAGE] },
        }), signal);
        
        const imageUrl = handleApiResponse(poseResponse);
        return { imageUrl, success: true, discrepancies: [] };
    }

    // --- Bypassing verification loop for faster previews ---
    if (skipVerification) {
        const modelImagePart = dataUrlToPart(modelInfo.imageUrl);
        const garmentImageParts: any[] = [];
        const poseInstruction = overrides?.poseInstruction || template.posePresets[0].instruction;

        let tryOnPrompt = `
            **TASK: Virtual Try-On & Posing**
            **CRITICAL IDENTITY LOCK:** The provided base model image is the definitive source for the person's identity. You MUST NOT change the person's face, body shape, or skin tone.
            
            **INSTRUCTIONS:** Your task is to perform the following actions in a single step:
            1.  Re-pose the model according to the pose instruction.
            2.  Apply the provided garments realistically onto the newly posed model, following all physics and structural directives.
            
            **POSE INSTRUCTION:** "${poseInstruction}"
            
            **BACKGROUND:** ${overrides?.backgroundDescription || template.backgroundStyle.description}
            **LIGHTING:** ${overrides?.lightingStyle || template.lightingDirection}
            **LENS & FRAMING:** ${overrides?.lens || '85mm f/1.8 (Portrait)'}
        `;

        const garmentAnalysisPromises = garments.map(garmentRef => {
            const garment = wardrobe.find(g => g.id === garmentRef.garmentId);
            const variant = garment?.variants.find(v => v.id === garmentRef.variantId);
            if (garment && variant) {
                return analyzeGarmentVisuals(variant.views.front, signal);
            }
            return Promise.resolve(null);
        });
        
        const garmentAnalyses = await Promise.all(garmentAnalysisPromises);

        for (let i = 0; i < garments.length; i++) {
            const garmentRef = garments[i];
            const garment = wardrobe.find(g => g.id === garmentRef.garmentId);
            const variant = garment?.variants.find(v => v.id === garmentRef.variantId);
            const analysis = garmentAnalyses[i];

            if (garment && variant) {
                garmentImageParts.push(dataUrlToPart(variant.views.front));
                
                const simulationDirective = generateSimulationDirective(garment, modelInfo, size);
                const physicsDescription = formatDirectiveForPrompt(simulationDirective, garment);
                
                let structuralDirective = '';
                if (analysis) {
                    structuralDirective = `
---
**EXPLICIT GARMENT STRUCTURE (from pre-analysis):**
- Garment Type: ${analysis.garmentType}
- Sleeve Length: ${analysis.sleeveLength}
- Garment Length: ${analysis.garmentLength}
CRITICAL: You MUST render this garment with **${analysis.sleeveLength} sleeves**. This is not optional.
---
`;
                }

                tryOnPrompt += `
---
GARMENT TO ADD: ${garment.name} (${variant.colorName})
${structuralDirective}
${physicsDescription}
`;
                if (garment.additionalViews && garment.additionalViews.length > 0) {
                    tryOnPrompt += `---
ADDITIONAL CONTEXTUAL IMAGES FOR ${garment.name}: The following images show details of this garment's construction, material, and texture. CRITICAL: Use these images to inform the physical properties (texture, drape, stitching) of the garment, but IGNORE their original color. Apply the learned physical details to the '${variant.colorName}' colorway.
`;
                    for (const addView of garment.additionalViews) {
                        if (addView.imageUrl) {
                            garmentImageParts.push(dataUrlToPart(addView.imageUrl));
                        }
                    }
                }
            }
        }

        if (overrides?.generalEditPrompt) {
            tryOnPrompt += `\nCREATIVE EDIT: ${overrides.generalEditPrompt}\n`;
        }
        
        tryOnPrompt += `\n${BASELINE_CONSTRAINTS}`;
        tryOnPrompt += `\nReturn ONLY the final image.`;
        
        const tryOnParts = [{ text: tryOnPrompt }, modelImagePart, ...garmentImageParts];

        const tryOnResponse: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
            model: imageModel,
            contents: { parts: tryOnParts },
            config: {
                responseModalities: [Modality.IMAGE],
            },
        }), signal);
        
        const generatedImageUrl = handleApiResponse(tryOnResponse);
        return { imageUrl: generatedImageUrl, success: true, discrepancies: [] };
    }


    // --- Identity Verification & Correction Loop ---
    const MAX_RETRIES = 20; // 1 initial attempt + 19 retries
    let lastDiscrepancies: string[] = [];
    
    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
        let correctionDirective = '';
        if (attempt > 0 && lastDiscrepancies.length > 0) {
            correctionDirective = `**CORRECTION DIRECTIVE (from previous attempt):** Your last attempt failed the identity check. The following discrepancies were noted: ${JSON.stringify(lastDiscrepancies)}.
**CRITICAL:** You MUST correct these specific issues in this new generation. The model's face and body MUST perfectly match the provided base model image. This is your highest priority. Now, follow the original instructions below:
---
`;
        }

        const modelImagePart = dataUrlToPart(modelInfo.imageUrl);
        const garmentImageParts: any[] = [];
        const poseInstruction = overrides?.poseInstruction || template.posePresets[0].instruction;

        let tryOnPrompt = `
            ${correctionDirective}
            **TASK: Virtual Try-On & Posing**
            **CRITICAL IDENTITY LOCK:** The provided base model image is the definitive source for the person's identity. You MUST NOT change the person's face, body shape, or skin tone.
            
            **INSTRUCTIONS:** Your task is to perform the following actions in a single step:
            1.  Re-pose the model according to the pose instruction.
            2.  Apply the provided garments realistically onto the newly posed model, following all physics and structural directives.
            
            **POSE INSTRUCTION:** "${poseInstruction}"
            
            **BACKGROUND:** ${overrides?.backgroundDescription || template.backgroundStyle.description}
            **LIGHTING:** ${overrides?.lightingStyle || template.lightingDirection}
            **LENS & FRAMING:** ${overrides?.lens || '85mm f/1.8 (Portrait)'}
        `;

        const garmentAnalysisPromises = garments.map(garmentRef => {
            const garment = wardrobe.find(g => g.id === garmentRef.garmentId);
            const variant = garment?.variants.find(v => v.id === garmentRef.variantId);
            if (garment && variant) {
                return analyzeGarmentVisuals(variant.views.front, signal);
            }
            return Promise.resolve(null);
        });
        
        const garmentAnalyses = await Promise.all(garmentAnalysisPromises);

        for (let i = 0; i < garments.length; i++) {
            const garmentRef = garments[i];
            const garment = wardrobe.find(g => g.id === garmentRef.garmentId);
            const variant = garment?.variants.find(v => v.id === garmentRef.variantId);
            const analysis = garmentAnalyses[i];

            if (garment && variant) {
                garmentImageParts.push(dataUrlToPart(variant.views.front));
                
                const simulationDirective = generateSimulationDirective(garment, modelInfo, size);
                const physicsDescription = formatDirectiveForPrompt(simulationDirective, garment);
                
                let structuralDirective = '';
                if (analysis) {
                    structuralDirective = `
---
**EXPLICIT GARMENT STRUCTURE (from pre-analysis):**
- Garment Type: ${analysis.garmentType}
- Sleeve Length: ${analysis.sleeveLength}
- Garment Length: ${analysis.garmentLength}
CRITICAL: You MUST render this garment with **${analysis.sleeveLength} sleeves**. This is not optional.
---
`;
                }

                tryOnPrompt += `
---
GARMENT TO ADD: ${garment.name} (${variant.colorName})
${structuralDirective}
${physicsDescription}
`;
                if (garment.additionalViews && garment.additionalViews.length > 0) {
                    tryOnPrompt += `---
ADDITIONAL CONTEXTUAL IMAGES FOR ${garment.name}: The following images show details of this garment's construction, material, and texture. CRITICAL: Use these images to inform the physical properties (texture, drape, stitching) of the garment, but IGNORE their original color. Apply the learned physical details to the '${variant.colorName}' colorway.
`;
                    for (const addView of garment.additionalViews) {
                        if (addView.imageUrl) {
                            garmentImageParts.push(dataUrlToPart(addView.imageUrl));
                        }
                    }
                }
            }
        }

        if (overrides?.generalEditPrompt) {
            tryOnPrompt += `\nCREATIVE EDIT: ${overrides.generalEditPrompt}\n`;
        }
        
        tryOnPrompt += `\n${BASELINE_CONSTRAINTS}`;
        tryOnPrompt += `\nReturn ONLY the final image.`;
        
        const tryOnParts = [{ text: tryOnPrompt }, modelImagePart, ...garmentImageParts];

        // --- Generation ---
        const tryOnResponse: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
            model: imageModel,
            contents: { parts: tryOnParts },
            config: {
                responseModalities: [Modality.IMAGE],
            },
        }), signal);
        
        const generatedImageUrl = handleApiResponse(tryOnResponse);

        // --- Verification ---
        const verificationResult = await verifyModelIdentity(modelInfo.imageUrl, generatedImageUrl, signal);
        
        if (verificationResult.isConsistent) {
            return { imageUrl: generatedImageUrl, success: true, discrepancies: [] };
        } else {
            lastDiscrepancies = verificationResult.discrepancies;
            if (attempt === MAX_RETRIES - 1) {
                return {
                    imageUrl: generatedImageUrl,
                    success: false,
                    discrepancies: lastDiscrepancies
                };
            }
            // Continue loop...
        }
    }
    
    throw new Error("Generation loop completed without a result.");
};

export const generateInpaintingEdit = async (imageUrl: string, maskDataUrl: string, prompt: string, signal?: AbortSignal): Promise<string> => {
    const imagePart = dataUrlToPart(imageUrl);
    const textPart = { text: `Perform a localized edit on the image. The user's instruction for the edit is: "${prompt}". Apply this change only to the area contextually relevant to the prompt. For example, if the prompt is 'add a necklace', apply it to the neck.` };
    
    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: imageModel,
        contents: { parts: [imagePart, textPart] },
        config: {
            responseModalities: [Modality.IMAGE],
        },
    }), signal);
    return handleApiResponse(response);
};

export const generateFlatLayImage = async (garment: WardrobeItem, variant: GarmentVariant, settings: Omit<FlatLaySettings, 'variantId'>, signal?: AbortSignal): Promise<string> => {
    const garmentPart = dataUrlToPart(variant.views[settings.view || 'front']);

    let prompt = `Create a photorealistic e-commerce flat lay image of the provided garment.

**INSTRUCTIONS:**
- **Garment:** Use the provided image of the '${garment.name}'.
- **Layout:** Arrange it in a '${settings.layout}' style.
- **Background:** Place it on a '${settings.background}' surface.
- **Lighting:** Illuminate the scene with '${settings.lighting}'.
`;

    if (settings.props && settings.props.length > 0) {
        prompt += `- **Props:** Include the following props to style the scene: ${settings.props.join(', ')}.\n`;
    }

    prompt += `\nReturn ONLY the final, high-quality image.`;
    
    const parts = [{ text: prompt }, garmentPart];


    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: imageModel,
        contents: { parts },
        config: {
            responseModalities: [Modality.IMAGE],
        },
    }), signal);
    
    return handleApiResponse(response);
};

export const generateCampaignScene = async (models: CampaignModel[], brief: CampaignBrief, savedModels: SavedModel[], wardrobe: WardrobeItem[], signal?: AbortSignal): Promise<{ imageUrl: string, usedGarmentIds: string[] }> => {
    let fullPrompt = `Create a single, cohesive, photorealistic fashion campaign image based on the following art direction.

**OVERALL BRIEF:**
- **Objective:** ${brief.objective}
- **Scene & Location:** ${brief.prompt}
- **Lighting:** ${brief.lighting}
- **Camera & Lens:** ${brief.cameraLens}
- **Framing & Crop:** ${brief.framingAndCrop || 'Full body shot'}

**MODELS & STYLING:**
The following images are provided in order: the first text prompt describes all models and garments, then all model images are provided, then all garment images are provided. You must correctly map the garments to the models.
`;

    const modelPrompts: string[] = [];
    const modelImageParts: any[] = [];
    const garmentImageParts: any[] = [];
    const usedGarmentIds = new Set<string>();

    models.forEach((modelSetup, index) => {
        const modelInfo = savedModels.find(m => m.id === modelSetup.modelId);
        if (!modelInfo) {
            throw new Error(`Could not find saved model with ID ${modelSetup.modelId} for campaign slot ${index + 1}.`);
        }
        
        modelImageParts.push(dataUrlToPart(modelInfo.imageUrl));
        
        let modelDescription = `\n**Model ${index + 1} (reference image ${index + 1}):**\n`;
        modelDescription += `- **Pose & Interaction:** ${modelSetup.poseInstruction}\n`;
        
        if (modelSetup.outfit.length > 0) {
            modelDescription += `- **Outfit & Physics Simulation:**\n`;
            modelSetup.outfit.forEach(garmentRef => {
                usedGarmentIds.add(garmentRef.garmentId);
                const garment = wardrobe.find(g => g.id === garmentRef.garmentId);
                const variant = garment?.variants.find(v => v.id === garmentRef.variantId);
                if (garment && variant) {
                    garmentImageParts.push(dataUrlToPart(variant.views.front));
                    
                    const simulationDirective = generateSimulationDirective(garment, modelInfo, garmentRef.size);
                    const physicsDescription = formatDirectiveForPrompt(simulationDirective, garment);

                    modelDescription += `
---
GARMENT FOR MODEL ${index + 1}: ${garment.name} (${variant.colorName})
Apply this garment (the corresponding image from the garment image sequence) to Model ${index + 1} using the following physics simulation:
${physicsDescription}
`;
                }
            });
        }
        modelPrompts.push(modelDescription);
    });

    fullPrompt += modelPrompts.join('');
    fullPrompt += `\n${BASELINE_CONSTRAINTS}\n\nCombine all these elements into one final image. Return ONLY the image.`;
    
    const parts = [{ text: fullPrompt }, ...modelImageParts, ...garmentImageParts];

    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: imageModel,
        contents: { parts },
        config: {
            responseModalities: [Modality.IMAGE],
        },
    }), signal);
    
    const imageUrl = handleApiResponse(response);
    return { imageUrl, usedGarmentIds: Array.from(usedGarmentIds) };
};

export const generateImageLabel = async (imageDataUrl: string, signal?: AbortSignal): Promise<string> => {
    const imagePart = dataUrlToPart(imageDataUrl);
    const prompt = "Analyze this image which is a close-up of a garment detail. Provide a short, concise, descriptive label of 3-5 words for what is shown. For example: 'Collar stitching detail', 'Sleeve cuff embroidery', 'Fabric texture close-up', 'Button on placket'. Respond with ONLY the label text, nothing else.";

    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: textModel,
        contents: { parts: [imagePart, { text: prompt }] },
    }), signal);

    const text = response.text;
    if (!text) {
        throw new Error("AI did not return a valid label.");
    }
    return text.trim();
};

export const isPersonInImage = async (image: File, signal?: AbortSignal): Promise<boolean> => {
    const imagePart = await fileToPart(image);
    const prompt = "Does this image contain a person, a mannequin, or parts of a human body? Respond with only 'YES' or 'NO'.";
    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: textModel,
        contents: { parts: [imagePart, { text: prompt }] },
    }), signal);

    const text = response.text;
    if (!text) return false;
    return text.trim().toUpperCase() === "YES";
};

export const identifyGarmentsInImage = async (image: File, signal?: AbortSignal): Promise<IdentifiedItem[]> => {
    const imagePart = await fileToPart(image);
    const prompt = `You are an expert fashion AI assistant. Your task is to analyze an image of a person and identify all the distinct articles of clothing they are wearing.

**Chain of Thought:**
1.  **Scan the Image:** Look for the person in the image.
2.  **Identify Clothing Items:** Systematically identify each separate piece of clothing. Start from the top (e.g., headwear) and move down to the bottom (e.g., footwear). Examples include hats, glasses, t-shirts, jackets, pants, skirts, shoes, etc.
3.  **Describe and Locate:** For each item you find, create a concise, descriptive label (e.g., "white short-sleeve t-shirt", "light-wash blue jeans"). Then, determine the precise bounding box that tightly encloses only that item. The box coordinates must be normalized from 0.0 to 1.0 in the format [y_min, x_min, y_max, x_max].
4.  **Format Output:** Compile all identified items into a JSON object that strictly adheres to the provided schema.

**CRITICAL RULES:**
-   If no clothing items can be clearly identified, return an empty array for the 'items' property.
-   Do not include accessories like watches or jewelry unless they are very prominent. Focus on main clothing articles.
-   Ensure bounding boxes are as tight as possible around each item.
-   Respond ONLY with the valid JSON object.`;
    
    const schema = {
        type: Type.OBJECT,
        properties: {
            items: {
                type: Type.ARRAY,
                items: {
                    type: Type.OBJECT,
                    properties: {
                        label: { type: Type.STRING },
                        box: {
                            type: Type.ARRAY,
                            items: { type: Type.NUMBER }
                        }
                    },
                    required: ['label', 'box']
                }
            }
        },
        required: ['items']
    };

    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: textModel,
        contents: { parts: [imagePart, { text: prompt }] },
        config: {
            responseMimeType: "application/json",
            responseSchema: schema,
        },
    }), signal);

    try {
        const parsed = JSON.parse(response.text);
        if (parsed && Array.isArray(parsed.items)) {
            return parsed.items.filter((item: any) => Array.isArray(item.box) && item.box.length === 4);
        }
        return [];
    } catch (e) {
        console.error("Failed to parse JSON from identifyGarmentsInImage:", response.text, e);
        return []; // Return empty array on parse failure
    }
};

export const extractGarmentFromSelection = async (imageFile: File, box: number[], signal?: AbortSignal): Promise<string> => {
    const imageUrl = URL.createObjectURL(imageFile);
    const image = new Image();
    image.src = imageUrl;
    await new Promise(resolve => image.onload = resolve);
    URL.revokeObjectURL(imageUrl);

    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error("Could not get canvas context");

    ctx.drawImage(image, 0, 0);
    
    const [yMin, xMin, yMax, xMax] = box;
    ctx.strokeStyle = '#00FF00'; // Bright green
    ctx.lineWidth = Math.max(8, image.naturalWidth * 0.01); // Make line width responsive
    ctx.strokeRect(
        xMin * canvas.width,
        yMin * canvas.height,
        (xMax - xMin) * canvas.width,
        (yMax - yMin) * canvas.height
    );

    const boxedImageDataUrl = canvas.toDataURL('image/jpeg', 0.9);
    const imagePart = dataUrlToPart(boxedImageDataUrl);

    const prompt = `You are an expert digital tailor and photo retoucher. Your task is to extract the clothing item located inside the bright green bounding box.
    1.  **Isolate:** Meticulously isolate the garment inside the box.
    2.  **Reconstruct:** Intelligently fill in any parts of the garment that are occluded by arms, hair, or other objects, using the visible context of the person's pose.
    3.  **Neutralize Lighting:** Remove all shadows and highlights cast *onto* the garment to create a flat, evenly-lit product image.
    4.  **Output:** Return ONLY a PNG of the clean, reconstructed garment on a perfectly transparent background.`;

    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: imageModel,
        contents: { parts: [imagePart, { text: prompt }] },
        config: {
            responseModalities: [Modality.IMAGE],
        },
    }), signal);

    return handleApiResponse(response);
};

export const removeModelFromImage = async (imageFile: File, contextImages: File[], signal?: AbortSignal): Promise<string> => {
    const imagePart = await fileToPart(imageFile);
    const contextParts = await Promise.all(contextImages.map(fileToPart));

    const prompt = `
    TASK: You are an expert photo editor. Your job is to analyze the primary input image, which contains a person wearing a garment, and create a clean, model-free product shot of ONLY the garment.

    CHAIN OF THOUGHT:
    1.  **Identify the Garment:** In the primary image, identify the main article of clothing being worn.
    2.  **Remove the Model:** Completely remove the human model from the image.
    3.  **Reconstruct the Garment:** This is the most critical step. Intelligently reconstruct any parts of the garment that were previously hidden by the model's body, arms, hair, etc. Use the visible parts of the garment as context. If additional context images are provided, use them to understand the garment's full shape, texture, and details to make the reconstruction more accurate.
    4.  **Neutralize Lighting:** Remove shadows and highlights cast by the model. The final garment should be evenly lit, as if in a studio.
    5.  **Final Output:** Place the fully reconstructed, clean garment onto a perfectly transparent background.

    INPUTS:
    - The first image is the primary image containing the model.
    - All subsequent images are context images showing other views of the same garment to aid in reconstruction.

    CRITICAL RULES:
    -   The final image MUST NOT contain any part of the human model (no skin, hair, limbs).
    -   The output MUST be a PNG with a transparent background.
    -   Return ONLY the final image. Do not add text or other artifacts.`;

    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: imageModel,
        contents: { parts: [{ text: prompt }, imagePart, ...contextParts] },
        config: {
            responseModalities: [Modality.IMAGE],
        },
    }), signal);
    
    return handleApiResponse(response);
};


export const segmentGarment = async (garmentImage: File, signal?: AbortSignal): Promise<string> => {
    const garmentImagePart = await fileToPart(garmentImage);
    const prompt = "Isolate the primary clothing item in this image and make the background transparent. Return only the PNG of the cutout garment.";

    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: imageModel,
        contents: { parts: [garmentImagePart, { text: prompt }] },
        config: {
            responseModalities: [Modality.IMAGE],
        },
    }), signal);
    return handleApiResponse(response);
};

export const generateGarmentImageFromPrompt = async (description: string, signal?: AbortSignal): Promise<string> => {
    const prompt = `Create a photorealistic, studio-quality image of the following clothing item on a perfectly transparent background: "${description}". The item should be facing forward, laid flat, and mostly wrinkle-free, like a product photo for an e-commerce website. Return ONLY the PNG image with a transparent background.`;

    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: imageModel,
        contents: { parts: [{ text: prompt }] },
        config: {
            responseModalities: [Modality.IMAGE],
        },
    }), signal);
    return handleApiResponse(response);
};


export const analyzeSizeChartImage = async (chartImage: File, signal?: AbortSignal): Promise<Omit<SizeMeasurement, 'id'>[]> => {
    const chartImagePart = await fileToPart(chartImage);
    const prompt = `You are an expert data extraction AI specializing in fashion size charts. Analyze the provided image and convert it into a structured JSON array.

**CRITICAL ANALYSIS STEPS:**
1.  **Identify Measurement Types:** Scrutinize the headers. Actively look for pairs of related measurements that distinguish between body recommendations and actual garment dimensions.
    *   **'body' type:** Keywords like "To Fit...", "Body Measurement", "Recommended for...".
    *   **'garment' type:** Keywords like "Garment Measurement", "Flat Width", "Half Measure", or just the dimension name itself (e.g., "Chest") when a corresponding "To Fit Chest" is also present. If a dimension is listed only once, assume it's a 'garment' measurement.
2.  **Standardize Dimensions:** For each measurement column, standardize its \`dimension\` name (e.g., "Chest (Half Measure)" becomes "chest"). Crucially, add a \`type\` property, labeling it as either **'body'** or **'garment'** based on your analysis in step 1.
3.  **Process Rows:** For each size row (S, M, L), extract all numeric values for each dimension you've identified. Handle ranges by taking the average.
4.  **Determine Units:** Look for 'in', 'cm', inches, or centimeters. Default to 'in' if ambiguous.
5.  **Format Output:** Construct the JSON array according to the schema. Ensure every measurement object includes the \`type\` property.

**CRITICAL RULES:**
- Return ONLY the final, clean JSON array. Do not include any other text, explanations, or markdown formatting.
- The output MUST conform to the provided JSON schema.`;

    const schema = {
        type: Type.ARRAY,
        items: {
            type: Type.OBJECT,
            properties: {
                sizeLabel: { type: Type.STRING },
                unit: { type: Type.STRING, enum: ['in', 'cm'] },
                measurements: {
                    type: Type.ARRAY,
                    items: {
                        type: Type.OBJECT,
                        properties: {
                            dimension: { type: Type.STRING, description: 'The standardized name of the measurement dimension (e.g., "chest", "length").' },
                            value: { type: Type.NUMBER, description: 'The numeric value of the measurement.' },
                            type: { type: Type.STRING, enum: ['body', 'garment'], description: "The type of measurement: 'body' (recommendation) or 'garment' (actual size)." }
                        },
                        required: ['dimension', 'value', 'type']
                    }
                }
            },
            required: ['sizeLabel', 'unit', 'measurements']
        }
    };
    
    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: textModel,
        contents: { parts: [chartImagePart, { text: prompt }] },
        config: {
            responseMimeType: "application/json",
            responseSchema: schema
        },
    }), signal);
    
    try {
        const parsedJson = JSON.parse(response.text);
        if (Array.isArray(parsedJson)) {
            return parsedJson as Omit<SizeMeasurement, 'id'>[];
        }
        throw new Error("AI returned data in an unexpected format.");
    } catch (e) {
        console.error("Failed to parse JSON from Gemini:", response.text);
        throw new Error("The AI failed to analyze the size chart. Please ensure the image is clear and try again.");
    }
};

export const analyzeGarmentDescription = async (description: string, userDefinedProperties: UserDefinedProperty[], signal?: AbortSignal): Promise<Partial<WardrobeItem>> => {
    const prompt = `You are an expert fashion product manager AI. Your task is to analyze the following product description text and intelligently extract its properties into a structured JSON object.

**Chain of Thought:**
1.  **Read the Description:** Carefully read the entire text provided.
2.  **Extract Key Properties:** Identify and extract details for style name, description, gender, category, materials, fabric weight (GSM), design, and construction.
3.  **Infer Fabric Physics:** Based on keywords like '4-way stretch', 'heavyweight fleece', 'light and airy linen', 'crisp poplin', and the material blend, generate a 'Fabric Physics Profile' with scores for \`stretchFactor\`, \`weightClass\`, \`drapeFluidity\`, and \`wrinkleFactor\`.
4.  **Infer Fit Profile:** Based on keywords like "shrunken," "cropped," "snug fit," "oversized," "draped," and "cap sleeves," determine the intended Fit Profile. Populate the \`fitProfile\` object with the most appropriate values for \`style\`, \`silhouette\`, \`length\`, \`torsoFit\`, and \`sleeveFit\`.
5.  **Map to Schema:** Convert all extracted and generated information into the strict JSON format required. Use the provided 'enum' values for known properties. If a property isn't mentioned, omit it from the JSON.

**CRITICAL RULES:**
-   Respond ONLY with a valid JSON object. Do not include any surrounding text or markdown.
-   Adhere strictly to the provided JSON schema.
-   Make intelligent inferences for the Fit and Fabric profiles.
`;

    // Base schema with standard enums
    const schema = {
        type: Type.OBJECT,
        properties: {
            name: { type: Type.STRING, description: "The style name of the garment." },
            description: { type: Type.STRING, description: "An engaging, one-paragraph marketing description for the product." },
            gender: { type: Type.STRING, enum: GENDERS },
            category: { type: Type.STRING, enum: CATEGORIES },
            garmentType: { type: Type.STRING, description: "The specific type of garment, e.g., T-Shirt, Hoodie, Jeans." },
            materialBlend: {
                type: Type.ARRAY,
                description: "The blend of materials.",
                items: {
                    type: Type.OBJECT,
                    properties: {
                        material: { type: Type.STRING, enum: MATERIALS },
                        percentage: { type: Type.INTEGER }
                    },
                    required: ['material', 'percentage']
                }
            },
            gsm: { type: Type.INTEGER, description: "Fabric weight in grams per square meter." },
            fit: { type: Type.STRING, description: "e.g., Slim, Regular, Relaxed Fit" },
            fitProfile: {
                type: Type.OBJECT,
                description: "The intended fit and style of the garment.",
                properties: {
                    style: { type: Type.STRING, enum: ['Standard', 'Shrunken', 'Cropped', 'Bodycon', 'Muscle Fit', 'Draped'] },
                    silhouette: { type: Type.STRING, enum: ['A-Line', 'Tube', 'Tapered', 'Straight'] },
                    length: { type: Type.STRING, enum: ['Cropped', 'Waist-Length', 'Standard', 'Tunic'] },
                    torsoFit: { type: Type.STRING, enum: ['Snug', 'Fitted', 'Relaxed', 'Oversized'] },
                    sleeveFit: { type: Type.STRING, enum: ['Cap', 'Fitted', 'Standard', 'Loose'] }
                }
            },
            fabricPhysics: {
                type: Type.OBJECT,
                properties: {
                    stretchFactor: { type: Type.NUMBER, description: "Stretch factor from 0.0 (no stretch) to 1.0 (4-way stretch)." },
                    weightClass: { type: Type.STRING, enum: ['Lightweight', 'Midweight', 'Heavyweight'] },
                    drapeFluidity: { type: Type.NUMBER, description: "Drape from 0.0 (stiff) to 1.0 (fluid)." },
                    wrinkleFactor: { type: Type.NUMBER, description: "How easily it creases from 0.0 (no) to 1.0 (easily)." }
                }
            },
            designApplication: { type: Type.STRING, description: "e.g., DTG, Embroidery" },
            weave_type: { type: Type.STRING, description: "e.g., Jersey, Twill, Boucle" },
            manufacturing_finish: { type: Type.STRING, description: "e.g., Garment-Dyed, Stonewashed" },
            construction_details: { type: Type.ARRAY, items: { type: Type.STRING, enum: CONSTRUCTION_DETAILS } },
        }
    };
    
    // Dynamically update enums with user-defined properties
    const learnableProperties: (keyof WardrobeItem)[] = ['fit', 'weave_type', 'manufacturing_finish', 'designApplication'];
    const knownValues: { [key: string]: readonly string[] } = {
        'fit': FITS,
        'weave_type': WEAVE_TYPES,
        'manufacturing_finish': MANUFACTURING_FINISHES,
        'designApplication': DESIGN_APPLICATIONS,
    };

    for (const prop of learnableProperties) {
        if (schema.properties[prop]) {
            const customValues = userDefinedProperties.filter(p => p.property === prop).map(p => p.value);
            (schema.properties[prop] as any).enum = [...new Set([...knownValues[prop], ...customValues])];
        }
    }


    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: textModel,
        contents: { parts: [{ text: prompt }, { text: `\n\nPRODUCT DESCRIPTION TO ANALYZE:\n\n${description}` }] },
        config: {
            responseMimeType: "application/json",
            responseSchema: schema
        },
    }), signal);
    
    try {
        const parsedJson = JSON.parse(response.text);
        return parsedJson as Partial<WardrobeItem>;
    } catch (e) {
        console.error("Failed to parse JSON from Gemini (analyzeGarmentDescription):", response.text, e);
        throw new Error("The AI failed to analyze the description. The response was not in the expected JSON format.");
    }
};

export const suggestFitProfileFromData = async (garmentData: Partial<WardrobeItem>, signal?: AbortSignal): Promise<FitProfile> => {
    const prompt = `You are an expert fashion technical designer. Your task is to analyze the following structured JSON data for a garment and determine its intended \`FitProfile\`.

**Chain of Thought:**
1.  **Analyze Holistically:** Review all provided data: name, description, materials, and especially the size chart measurements.
2.  **Infer from Keywords:** Look for keywords in the name and description like "shrunken," "cropped," "snug fit," "oversized," "draped," and "cap sleeves" to determine the intended style.
3.  **Infer from Measurements:** This is critical. Compare the garment's measurements (like chest width) to standard body measurements for its size. If a 'chest' measurement on a size 'M' t-shirt is only 18 inches (36" circumference), it implies a 'Snug' or 'Shrunken' fit. If a 'length' measurement is unusually short, it implies a 'Cropped' length. A very large chest measurement implies 'Oversized'.
4.  **Populate the Profile:** Based on your expert analysis, populate the \`fitProfile\` object with the most appropriate values for \`style\`, \`silhouette\`, \`length\`, \`torsoFit\`, and \`sleeveFit\`.
5.  **Format Output:** Return ONLY a valid JSON object representing the Fit Profile.

**Garment Data to Analyze:**
${JSON.stringify(garmentData, null, 2)}

**CRITICAL RULES:**
-   Respond ONLY with a valid JSON object matching the FitProfile schema. Do not include any surrounding text or markdown.
-   Make intelligent inferences to fill all fields of the FitProfile.
`;

    const schema = {
        type: Type.OBJECT,
        description: "The intended fit and style of the garment.",
        properties: {
            style: { type: Type.STRING, enum: ['Standard', 'Shrunken', 'Cropped', 'Bodycon', 'Muscle Fit', 'Draped'] },
            silhouette: { type: Type.STRING, enum: ['A-Line', 'Tube', 'Tapered', 'Straight'] },
            length: { type: Type.STRING, enum: ['Cropped', 'Waist-Length', 'Standard', 'Tunic'] },
            torsoFit: { type: Type.STRING, enum: ['Snug', 'Fitted', 'Relaxed', 'Oversized'] },
            sleeveFit: { type: Type.STRING, enum: ['Cap', 'Fitted', 'Standard', 'Loose'] }
        }
    };

    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: textModel,
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: schema
        },
    }), signal);
    
    try {
        const parsedJson = JSON.parse(response.text);
        return parsedJson as FitProfile;
    } catch (e) {
        console.error("Failed to parse JSON from Gemini (suggestFitProfileFromData):", response.text, e);
        throw new Error("The AI failed to suggest a fit profile. The response was not in the expected JSON format.");
    }
};

export const researchGarmentProperty = async (
    term: string,
    property: 'weave_type' | 'manufacturing_finish' | 'fit' | 'designApplication',
    signal?: AbortSignal
): Promise<{ description: string, simulation_params?: any }> => {
    let researchPrompt = `You are a textile physicist and 3D simulation expert. Your task is to analyze a fashion-related term that was not in our system's presets. The term is "${term}", and it was provided for the "${property}" property of a garment.

**Your Goal:**
1.  Use Google Search to understand what this term means in a fashion/textile context.
2.  Provide a concise, easy-to-understand description for the user.
3.  If applicable, infer the physical properties this term implies for a realistic 3D simulation.

**CRITICAL RULES:**
- Return ONLY a valid JSON object adhering to the schema.
- Do not make up simulation parameters if they are not directly implied by the term.
`;

    let researchSchema: any = {
        type: Type.OBJECT,
        properties: {
            description: {
                type: Type.STRING,
                description: "A user-friendly explanation of what this term means."
            },
        },
        required: ['description']
    };

    // Add specific simulation parameters for relevant properties
    if (property === 'weave_type') {
        researchSchema.properties.simulation_params = {
            type: Type.OBJECT,
            description: "Physical properties for 3D simulation, if inferable.",
            properties: {
                stiffness: { type: Type.NUMBER, description: "0.0 (fluid) to 1.0 (rigid)" },
                drapeFluidity: { type: Type.NUMBER, description: "0.0 (no drape) to 1.0 (high fluidity)" },
                wrinkleFactor: { type: Type.NUMBER, description: "0.0 (no wrinkles) to 1.0 (high wrinkling)" },
                surfaceMicrotexture: { type: Type.STRING, description: "e.g., 'looped, knobby surface'" },
            }
        };
    }

    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: textModel,
        contents: { parts: [{ text: researchPrompt }] },
        config: {
            tools: [{ googleSearch: {} }],
            responseMimeType: "application/json",
            responseSchema: researchSchema,
        },
    }), signal);

    try {
        return JSON.parse(response.text);
    } catch (e) {
        console.error("Failed to parse JSON from researchGarmentProperty:", response.text, e);
        throw new Error("The AI failed to research the term.");
    }
};

export const learnMeasurementSynonym = async (
    newTerm: string,
    knownCanonicalTerms: string[],
    signal?: AbortSignal
): Promise<string> => {
    const prompt = `You are a fashion and tailoring expert. Your task is to map a new, unknown garment measurement term to one of the following standard canonical terms.
    
    New Term: "${newTerm}"
    
    Standard Canonical Terms: [${knownCanonicalTerms.join(', ')}]
    
    Which standard term does "${newTerm}" most closely correspond to? For example, 'sleeve opening' corresponds to 'sleeve', and 'low hip' corresponds to 'hips'. If it does not correspond to any of the provided terms, respond with only the word "unknown".
    
    Respond with ONLY the single matching canonical term in lowercase or "unknown".`;

    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: textModel,
        contents: prompt,
    }), signal);

    const result = response.text.trim().toLowerCase();
    
    // Return result even if it's 'unknown'
    if (knownCanonicalTerms.includes(result) || result === 'unknown') {
        return result;
    }

    // If it hallucinated a term not in the list, treat as unknown
    console.warn(`Gemini returned an unexpected term: '${result}' for new term '${newTerm}'. Treating as unknown.`);
    return 'unknown';
};


export const analyzePose = async (modelImageUrl: string, signal?: AbortSignal): Promise<{ sides: string[]; confidence: number; }> => {
    const modelImagePart = dataUrlToPart(modelImageUrl);
    const prompt = "Analyze the person in this image. Determine which sides of their body are primarily visible from the options: 'front', 'back', 'left', 'right'. Also provide a confidence score (0.0 to 1.0) for your analysis. For example, for a three-quarters turn, the answer would include 'front' and 'right'. Respond ONLY with a valid JSON object matching the provided schema.";

    const schema = {
        type: Type.OBJECT,
        properties: {
            visible_sides: {
                type: Type.ARRAY,
                items: { type: Type.STRING, enum: ['front', 'back', 'left', 'right'] }
            },
            confidence: {
                type: Type.NUMBER,
                description: 'A score from 0.0 to 1.0 representing the confidence of the analysis.'
            }
        },
        required: ['visible_sides', 'confidence']
    };

    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: textModel,
        contents: { parts: [modelImagePart, { text: prompt }] },
        config: {
            responseMimeType: "application/json",
            responseSchema: schema
        },
    }), signal);

    try {
        const parsed = JSON.parse(response.text);
        if (parsed && Array.isArray(parsed.visible_sides) && typeof parsed.confidence === 'number') {
            return { sides: parsed.visible_sides, confidence: parsed.confidence };
        }
    } catch (e) {
        console.error("Failed to parse JSON from analyzePose:", response.text, e);
    }

    throw new Error("AI did not return a valid pose analysis.");
};

export const generateModelMeasurements = async (modelImageUrl: string, height: string, gender: Gender, physique: Physique, signal?: AbortSignal): Promise<{ [key: string]: string }> => {
    const modelImagePart = dataUrlToPart(modelImageUrl);
    let prompt: string;
    let schema: any;

    const physiqueDescriptions: { [key in Physique]: string } = {
        'Slim': 'a slim, slender physique with a lower body fat percentage and narrower frame.',
        'Average': 'a healthy, realistic, and relatable physique suitable for a commercial fashion brand.',
        'Athletic': 'an athletic, toned build with more defined musculature and potentially broader shoulders.',
        'Curvy': 'a curvy physique with a more defined waist-to-hip ratio and fuller bust and hips.',
    };

    const basePrompt = `You are an expert in 3D scanning and human anthropometry. Your task is to generate a comprehensive and realistic set of body measurements by analyzing the provided model image.

**Chain of Thought (Your internal process):**
1.  **Analyze Image:** Visually analyze the provided image of the model. Note their body shape, proportions, and how they align with the provided 'physique' description.
2.  **Establish Scale:** Use the provided real-world \`height\` as the ground truth. Your entire calculation will be based on this.
3.  **Identify Anatomical Landmarks:** Mentally (or digitally) place key landmarks on the image: top of head, ankles, High Point of Shoulder (HPS), natural waist, etc.
4.  **Calculate Proportional Lengths (CRITICAL LOGIC):**
    *   Start with the total \`height\`.
    *   The \`fullBodyLength_hps\` (High Point of Shoulder to ankle) MUST be realistically less than the total \`height\`. A typical human head and neck is about 9-10 inches. Your final \`fullBodyLength_hps\` value MUST NOT exceed \`total height in inches - 9\`. For example, if height is 69 inches, the value cannot be more than 60 inches. This is an unbreakable physical rule.
    *   The \`torsoLength_hps\` (High Point of Shoulder to waist) MUST be a realistic fraction of the \`fullBodyLength_hps\` based on your visual analysis of their torso-to-leg ratio.
5.  **Estimate Circumferences:** Based on the visual width of the model at the bust, waist, and hips, and considering their overall physique, calculate realistic **circumference** measurements. These are not flat widths; they wrap around the 3D body.
6.  **Finalize and Format:** Consolidate all measurements, ensuring they are not only visually proportional to the image but also fall within a standard, believable range for a healthy adult of that physique.

**Model Context:**
- **Height:** ${height}
- **Gender:** ${gender}
- **Physique:** ${physique} - The model in the image has ${physiqueDescriptions[physique]}

**CRITICAL RULES:**
-   Your calculations MUST be derived from the visual evidence in the image. The measurements must be a plausible representation of the person shown.
-   The \`fullBodyLength_hps\` measurement MUST BE SIGNIFICANTLY LESS than the total \`height\`. This is non-negotiable and physically enforced by your chain of thought.
-   ALL numeric values must be strings ending with " in" (e.g., "34 in").
-   Respond ONLY with a valid JSON object that strictly matches the schema. Do not include any other text, explanations, or markdown formatting.`;


    if (gender === 'Female') {
        prompt = `${basePrompt}
- Bust, underbust, waist, and hips MUST be **circumference** measurements.
- Include a standard US bra size (e.g., 34C). The underbust circumference should correspond to the bra band size.`;

        schema = {
            type: Type.OBJECT,
            properties: {
                bust: { type: Type.STRING, description: "Bust circumference at the fullest point in inches (e.g., '36 in'). This is the overbust measurement." },
                underbust: { type: Type.STRING, description: "Underbust circumference in inches (e.g., '32 in'). This corresponds to the bra band size." },
                braSize: { type: Type.STRING, description: "Standard US bra size combining band and cup (e.g., '32D')." },
                waist: { type: Type.STRING, description: "Waist circumference at the narrowest point in inches (e.g., '28 in')." },
                hips: { type: Type.STRING, description: "Hip circumference at the widest point in inches (e.g., '38 in')." },
                inseam: { type: Type.STRING, description: "Inseam length from crotch to ankle in inches (e.g., '32 in')." },
                outseam: { type: Type.STRING, description: "Outseam length from waist to ankle in inches (e.g., '40 in')." },
                sleeveLength: { type: Type.STRING, description: "Sleeve length from shoulder to wrist in inches (e.g., '24 in')." },
                shoulderWidth: { type: Type.STRING, description: "Shoulder width from one acromion bone to the other in inches (e.g., '16 in')." },
                torsoLength_hps: { type: Type.STRING, description: "Torso length from High Point Shoulder (HPS) to waist in inches (e.g., '17 in')." },
                fullBodyLength_hps: { type: Type.STRING, description: "Full body length from High Point Shoulder (HPS) to ankle in inches (e.g., '58 in')." },
            },
            required: ['bust', 'underbust', 'braSize', 'waist', 'hips', 'inseam', 'outseam', 'sleeveLength', 'shoulderWidth', 'torsoLength_hps', 'fullBodyLength_hps']
        };
    } else { // Male or Unisex
        prompt = `${basePrompt}
- Chest, waist, and hips MUST be **circumference** measurements.`;

        schema = {
            type: Type.OBJECT,
            properties: {
                chest: { type: Type.STRING, description: "Chest circumference in inches (e.g., '38 in')." },
                waist: { type: Type.STRING, description: "Waist circumference at the narrowest point in inches (e.g., '32 in')." },
                hips: { type: Type.STRING, description: "Hip circumference at the widest point in inches (e.g., '40 in')." },
                inseam: { type: Type.STRING, description: "Inseam length from crotch to ankle in inches (e.g., '32 in')." },
                outseam: { type: Type.STRING, description: "Outseam length from waist to ankle in inches (e.g., '42 in')." },
                sleeveLength: { type: Type.STRING, description: "Sleeve length from shoulder to wrist in inches (e.g., '25 in')." },
                shoulderWidth: { type: Type.STRING, description: "Shoulder width from one acromion bone to the other in inches (e.g., '18 in')." },
                torsoLength_hps: { type: Type.STRING, description: "Torso length from High Point Shoulder (HPS) to waist in inches (e.g., '18 in')." },
                fullBodyLength_hps: { type: Type.STRING, description: "Full body length from High Point Shoulder (HPS) to ankle in inches (e.g., '60 in')." },
            },
            required: ['chest', 'waist', 'hips', 'inseam', 'outseam', 'sleeveLength', 'shoulderWidth', 'torsoLength_hps', 'fullBodyLength_hps']
        };
    }

    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: textModel,
        contents: { parts: [{ text: prompt }, modelImagePart] },
        config: {
            responseMimeType: "application/json",
            responseSchema: schema,
        },
    }), signal);

    try {
        const parsed = JSON.parse(response.text);
        if (typeof parsed === 'object' && parsed !== null) {
            return parsed;
        }
        throw new Error("AI returned data in an unexpected format.");
    } catch (e) {
        console.error("Failed to parse JSON from generateModelMeasurements:", response.text, e);
        throw new Error("The AI failed to generate model measurements. The response was not in the expected JSON format.");
    }
};

export const generateAdditionalModelMeasurements = async (
    existingMeasurements: { [key: string]: string },
    newDimensions: string[],
    height: string,
    gender: Gender,
    physique: Physique,
    signal?: AbortSignal
): Promise<{ [key: string]: string }> => {

    const prompt = `You are an expert in human anthropometry. Given a model's existing body measurements, height, gender, and physique, your task is to generate realistic values for a new set of specified dimensions.

**Chain of Thought:**
1.  **Analyze Context:** Review the provided height, gender, physique, and existing measurements to understand the model's overall body shape and proportions.
2.  **Calculate New Dimensions:** For each new dimension requested, calculate a realistic and proportional value that is consistent with the provided context.
3.  **Format Output:** Return ONLY a valid JSON object containing the newly generated measurements.

**Model Context:**
-   **Height:** ${height}
-   **Gender:** ${gender}
-   **Physique:** ${physique}
-   **Existing Measurements:**
${JSON.stringify(existingMeasurements, null, 2)}

**New Dimensions to Generate:**
${newDimensions.join(', ')}

**CRITICAL RULES:**
-   CRITICAL: Do NOT generate any measurements with the prefix 'To fit'. Generate only the actual, standard body dimensions requested (e.g., 'thigh', 'calf', 'bicep').
-   The new measurements MUST be anatomically proportional to the existing ones.
-   ALL numeric values must be strings ending with " in" (e.g., "15.5 in").
-   Respond ONLY with a valid JSON object that strictly matches the schema. Do not include any other text, explanations, or markdown.`;

    const schema: any = {
        type: Type.OBJECT,
        properties: {},
        required: newDimensions,
    };

    for (const dim of newDimensions) {
        schema.properties[dim] = {
            type: Type.STRING,
            description: `The measurement for ${dim} in inches (e.g., "15.5 in").`,
        };
    }

    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: textModel,
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: schema,
        },
    }), signal);

    try {
        const parsed = JSON.parse(response.text);
        if (typeof parsed === 'object' && parsed !== null) {
            return parsed;
        }
        throw new Error("AI returned additional measurements in an unexpected format.");
    } catch (e) {
        console.error("Failed to parse JSON from generateAdditionalModelMeasurements:", response.text, e);
        throw new Error("The AI failed to generate the additional model measurements.");
    }
};

export const getAIFitAnalysisFromGemini = async (
    garment: WardrobeItem, 
    modelInfo: ModelInfo, 
    selectedSizeLabel: string,
    signal?: AbortSignal
): Promise<AIFitAnalysis> => {
    
    const garmentData = {
        name: garment.name,
        description: garment.description,
        category: garment.category,
        fitProfile: garment.fitProfile,
        materialBlend: garment.materialBlend,
        gsm: garment.gsm,
        measurements: garment.measurements
    };

    const modelData = {
        height: modelInfo.height,
        physique: modelInfo.physique,
        bodyShape: modelInfo.bodyShape,
        measurements: modelInfo.measurements,
        fitPreference: modelInfo.fitPreference,
    };
    
    const prompt = `
        You are an expert fashion technical designer and master tailor. Your task is to provide a detailed, human-readable fit analysis for a specific garment size on a specific model.

        **CONTEXT:**
        - You are analyzing how a size "${selectedSizeLabel}" garment will fit a model.
        - You have access to the garment's technical data, including its intended 'fitProfile' and full size chart.
        - You have the model's full body measurements and their overall body shape.

        **CHAIN OF THOUGHT (Your internal process):**
        1.  **Understand Garment Intent:** Look at the garment's \`fitProfile\`. Is it meant to be 'Oversized', 'Cropped', 'Snug'? This is the target look.
        2.  **Understand Model Shape:** Look at the model's \`bodyShape\`. A 'Pear' shape fits differently into a 'Straight' cut garment than an 'Hourglass' shape.
        3.  **Core Analysis (Measurement Comparison):**
            *   For the selected size ("${selectedSizeLabel}"), find the garment's key measurements (e.g., chest, waist, length, sleeve).
            *   Compare these garment measurements to the model's corresponding body measurements. Calculate the "ease" (difference).
            *   For circumferential measurements like 'chest', be aware that the garment measurement might be a "flat" or "half" measure. If the model's chest is ~38" and the garment's chest is ~21", the garment is a flat measure and its full circumference is 42". The ease is +4 inches.
        4.  **Synthesize Findings:** Combine your understanding of the garment's intent, the model's shape, and the numerical ease calculation.
        5.  **Write Descriptions:**
            *   **Torso:** Based on chest/waist ease and the intended fit, describe how it will drape. Is it relaxed? Is it tight across the bust?
            *   **Sleeves:** How do the sleeves fit?
            *   **Length:** Where will the hem fall on the model? Use the model's height and torso length vs. the garment's length.
            *   **Potential Issues:** This is critical. Flag any potential problem areas. For example: "Given the model's 'Pear' shape and the garment's 'Straight' cut, the hem may be tighter at the hips." or "The bust measurement provides only 1 inch of ease, which will be a very snug fit across the chest."
        6.  **Formulate Recommendation:** Conclude with a clear, final recommendation. Does this size achieve the intended look for this model?

        **PROVIDED DATA:**
        - **Garment Data:** ${JSON.stringify(garmentData, null, 2)}
        - **Model Data:** ${JSON.stringify(modelData, null, 2)}

        **CRITICAL RULES:**
        -   Your response MUST be a valid JSON object that strictly adheres to the provided schema.
        -   Do not include any other text, explanations, or markdown formatting.
        -   The analysis must be insightful, combining qualitative style assessment with quantitative measurement data.
    `;

    const schema = {
        type: Type.OBJECT,
        properties: {
            overallFit: { type: Type.STRING, description: "A short, summary phrase for the overall fit (e.g., 'A Little Roomy', 'True to Size', 'Snug Fit')." },
            torsoFitDescription: { type: Type.STRING, description: "Detailed description of how the garment fits on the torso (chest, waist)." },
            sleeveFitDescription: { type: Type.STRING, description: "Description of how the sleeves fit." },
            lengthDescription: { type: Type.STRING, description: "Description of where the garment's hem will land on the model." },
            potentialIssues: { type: Type.ARRAY, items: { type: Type.STRING }, description: "A list of potential fit problems or areas to watch out for." },
            finalRecommendation: { type: Type.STRING, description: "A concluding recommendation for the user." },
        },
        required: ['overallFit', 'torsoFitDescription', 'sleeveFitDescription', 'lengthDescription', 'potentialIssues', 'finalRecommendation']
    };

    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: textModel,
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: schema,
        },
    }), signal);

    try {
        const parsed = JSON.parse(response.text);
        return parsed as AIFitAnalysis;
    } catch (e) {
        console.error("Failed to parse JSON from getAIFitAnalysisFromGemini:", response.text, e);
        throw new Error("The AI failed to provide a fit analysis in the expected format.");
    }
};

export const generateModelImage = async (userImage: File, signal?: AbortSignal): Promise<string> => {
    const userImagePart = await fileToPart(userImage);
    const prompt = `You are an expert fashion photographer AI. Transform the person in this image into a full-body fashion model photo suitable for an e-commerce website. The background must be a clean, neutral studio backdrop (light gray, #f0f0f0). The person should have a neutral, professional model expression. Preserve the person's identity, unique features, and body type, but place them in a standard, relaxed standing model pose. The final image must be photorealistic.
    
    ${BASELINE_CONSTRAINTS}
    
    Return ONLY the final image.`;
    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: imageModel,
        contents: { parts: [userImagePart, { text: prompt }] },
        config: {
            responseModalities: [Modality.IMAGE],
        },
    }), signal);
    return handleApiResponse(response);
}

export const generateModelFromDescription = async (
    description: string, 
    gender: Gender, 
    physique: Physique, 
    height: string, 
    signal?: AbortSignal
): Promise<string> => {
    const prompt = `
        You are an expert fashion photographer AI. Your task is to generate a full-body fashion model photo based on a detailed text description.

        **CRITICAL REQUIREMENTS:**
        1.  **Identity & Appearance:** The model's appearance MUST strictly adhere to this description: "${description}".
        2.  **Context:** The model is a ${gender}, with a height of ${height} and a ${physique} physique. Use this to inform proportions.
        3.  **Pose:** The model must be in a standard, relaxed, full-body standing pose, facing the camera directly.
        4.  **Background:** The background MUST be a clean, seamless, neutral studio backdrop (light gray, #f0f0f0).
        5.  **Expression:** The model should have a neutral, professional expression.
        6.  **Realism:** The final image must be photorealistic and indistinguishable from a high-end photograph.
        
        ${BASELINE_CONSTRAINTS}
        
        Return ONLY the final image. Do not add any text or other elements.
    `;
    
    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: imageModel,
        contents: { parts: [{ text: prompt }] },
        config: {
            responseModalities: [Modality.IMAGE],
        },
    }), signal);
    
    return handleApiResponse(response);
}

export const refineModelRealism = async (modelImageUrl: string, signal?: AbortSignal): Promise<string> => {
    const modelImagePart = dataUrlToPart(modelImageUrl);
    const prompt = `You are a world-class digital portrait artist and retoucher. Your task is to enhance the realism of the provided generated model image to make it indistinguishable from a high-end photograph.

**CRITICAL RULE:** Do NOT change the person's identity, facial features, pose, clothing, or background. Your only task is to add high-fidelity, subtle details.

**Focus on these enhancements:**
1.  **Skin Texture:** Add natural-looking skin pores, subtle imperfections, and micro-textures. Eliminate any "airbrushed" or overly smooth appearance.
2.  **Eyes:** Ensure the eyes have a lifelike, complex "catchlight" (reflection), making them look vibrant and real.
3.  **Lighting & Shadows:** Refine the lighting to create soft, natural micro-shadows (e.g., under the chin, around the nose) that enhance the facial structure and add depth.

Return ONLY the refined, ultra-realistic image.`;
    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: imageModel,
        contents: { parts: [modelImagePart, { text: prompt }] },
        config: {
            responseModalities: [Modality.IMAGE],
        },
    }), signal);
    return handleApiResponse(response);
}

export const analyzePhysique = async (modelImageUrl: string, signal?: AbortSignal): Promise<Physique> => {
    const modelImagePart = dataUrlToPart(modelImageUrl);
    const prompt = "Analyze the physique of the person in this image. Categorize their body type into one of the following: 'Slim', 'Average', 'Athletic', 'Curvy'. Respond ONLY with the chosen category as a JSON object.";
    
    const schema = {
        type: Type.OBJECT,
        properties: {
            physique: {
                type: Type.STRING,
                enum: ['Slim', 'Average', 'Athletic', 'Curvy']
            }
        },
        required: ['physique']
    };

    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: textModel,
        contents: { parts: [modelImagePart, { text: prompt }] },
        config: {
            responseMimeType: "application/json",
            responseSchema: schema
        },
    }), signal);

    try {
        const parsed = JSON.parse(response.text);
        if (parsed && parsed.physique) {
            return parsed.physique;
        }
    } catch (e) {
        console.error("Failed to parse JSON from analyzePhysique:", response.text, e);
    }
    
    // Fallback if parsing fails
    return 'Average';
};

export const analyzeBodyShape = async (modelImageUrl: string, signal?: AbortSignal): Promise<BodyShape> => {
    const modelImagePart = dataUrlToPart(modelImageUrl);
    const prompt = "Analyze the body shape of the person in this image. Categorize their silhouette into one of the following: 'Rectangle', 'V-Taper' (shoulders wider than hips), 'Hourglass' (defined waist with similar bust/hip measurements), 'Pear' (hips wider than bust/shoulders), or 'Apple' (waist is less defined, carrying weight in the midsection). Respond ONLY with the chosen category as a JSON object.";
    
    const schema = {
        type: Type.OBJECT,
        properties: {
            bodyShape: {
                type: Type.STRING,
                enum: ['Rectangle', 'V-Taper', 'Hourglass', 'Pear', 'Apple']
            }
        },
        required: ['bodyShape']
    };

    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: textModel,
        contents: { parts: [modelImagePart, { text: prompt }] },
        config: {
            responseMimeType: "application/json",
            responseSchema: schema
        },
    }), signal);

    try {
        const parsed = JSON.parse(response.text);
        if (parsed && parsed.bodyShape) {
            return parsed.bodyShape;
        }
    } catch (e) {
        console.error("Failed to parse JSON from analyzeBodyShape:", response.text, e);
    }
    
    // Fallback if parsing fails
    return 'Rectangle';
};

export const enhanceFabricRealism = async (modelInfo: ModelInfo, imageUrl: string, garment: WardrobeItem, signal?: AbortSignal): Promise<string> => {
    const imagePart = dataUrlToPart(imageUrl);
    const directive = generateSimulationDirective(garment, modelInfo);
    const physicsPrompt = formatDirectiveForPrompt(directive, garment);
    
    const prompt = `
    TASK: Enhance the realism of the clothing in this image based on its physical properties.

    CONTEXT: The model is wearing a '${garment.name}'.
    
    ${physicsPrompt}

    CRITICAL REQUIREMENTS:
    1.  **Re-render Fabric:** Using the simulation directive, re-render the garment to add photorealistic micro-wrinkles, fabric texture (like weave or knit patterns), and accurate light interaction (sheen, shadows).
    2.  **Preserve Pose & Model:** Do NOT change the model's pose, face, body, or the background. This is a texture and lighting enhancement ONLY for the garment.
    3.  **OUTPUT:** Return ONLY the final, enhanced image.
    `;

    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: imageModel,
        contents: { parts: [imagePart, { text: prompt }] },
        config: {
            responseModalities: [Modality.IMAGE],
        },
    }), signal);
    
    return handleApiResponse(response);
};

export const humanizeModelOnImage = async (imageUrl: string, signal?: AbortSignal): Promise<string> => {
    const imagePart = dataUrlToPart(imageUrl);
    const prompt = `
    TASK: Enhance the realism of the person in this image, focusing on skin and hair.

    CRITICAL REQUIREMENTS:
    1.  **Skin Texture:** Add hyper-realistic skin details to all visible skin. This includes subtle pores, fine lines, and natural variations in skin tone. Do not over-smooth the skin; it must look real and un-retouched.
    2.  **Hair:** Refine the hair to look more natural. Add individual strands, flyaways, and realistic highlights and shadows.
    3.  **Preserve Identity:** Do NOT change the model's face, body shape, pose, clothing, or background. This is a texture enhancement only.
    4.  **OUTPUT:** Return ONLY the final, enhanced image.
    `;
    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: imageModel,
        contents: { parts: [imagePart, { text: prompt }] },
        config: {
            responseModalities: [Modality.IMAGE],
        },
    }), signal);

    return handleApiResponse(response);
};

export const upscaleAndFinalizeImage = async (imageUrl: string, renderStyle: RenderStyle, context?: { modelInfo: ModelInfo; topGarment?: WardrobeItem, variation: Variation }, signal?: AbortSignal): Promise<string> => {
    const imagePart = dataUrlToPart(imageUrl);
    
    let stylePrompt = '';
    switch (renderStyle) {
        case 'Studio Portrait':
            stylePrompt = 'Re-render the image in the style of a high-end studio portrait. Use soft, flattering lighting (like a large softbox and a fill light). The background should be a clean, neutral studio seamless paper. The overall mood should be professional and polished.';
            break;
        case 'Editorial Film':
            stylePrompt = 'Re-render the image in the style of an editorial fashion photo shot on 35mm film. Introduce subtle film grain, a slightly desaturated color palette with rich blacks, and cinematic lighting. The mood should be artistic and evocative.';
            break;
        case 'Digital Clean':
        default:
            stylePrompt = 'Upscale the image to 4K resolution. Enhance details, sharpness, and clarity for a crisp, clean digital look. Ensure colors are vibrant and accurate. Maintain the existing lighting and background, but render them in higher fidelity.';
            break;
    }

    let physicsPrompt = '';
    if (context?.topGarment) {
        const directive = generateSimulationDirective(context.topGarment, context.modelInfo, context.variation.metadata.size);
        physicsPrompt = formatDirectiveForPrompt(directive, context.topGarment);
    }
    
    const prompt = `
    TASK: Upscale the provided image to 4K resolution and apply a specific artistic style.

    **STYLE DIRECTIVE:** ${stylePrompt}
    
    **PHYSICS & REALISM DIRECTIVE (if applicable):**
    ${physicsPrompt}

    CRITICAL REQUIREMENTS:
    1.  **UPSCALE:** The final output image must be high resolution (approximately 4K).
    2.  **STYLE:** Strictly adhere to the Style Directive.
    3.  **REALISM:** If a physics directive is provided, use it to enhance fabric texture, drape, and lighting on the final upscaled image.
    4.  **PRESERVE INTEGRITY:** Do NOT change the model's identity, pose, or the fundamental composition of the image.
    5.  **OUTPUT:** Return ONLY the final, high-resolution image.
    `;
    
    const response: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: imageModel,
        contents: { parts: [{ text: prompt }, imagePart] },
        config: {
            responseModalities: [Modality.IMAGE],
        },
    }), signal);
    
    return handleApiResponse(response);
};

export const generateFeatureSpotlight = async (garment: WardrobeItem, variant: GarmentVariant, signal?: AbortSignal): Promise<FeatureSpotlight[]> => {
    const garmentImagePart = dataUrlToPart(variant.views.front);

    const textPrompt = `You are a fashion expert. Analyze the provided garment image. Identify 3-4 key visual features that a customer would care about. For each feature, provide a short "name" and a detailed "image_prompt" for an AI to generate a photorealistic macro shot of that feature.

    **Garment Info:**
    - Name: ${garment.name}
    - Type: ${garment.garmentType}
    - Materials: ${garment.materialBlend.map(m => `${m.percentage}% ${m.material}`).join(', ')}

    **CRITICAL RULES:**
    - Respond ONLY with a valid JSON object matching the schema.
    - The "name" should be a concise label (e.g., "Ribbed Cuffs", "Collar Detail").
    - The "image_prompt" must be descriptive enough to generate a close-up image.
    `;

    const schema = {
        type: Type.OBJECT,
        properties: {
            features: {
                type: Type.ARRAY,
                items: {
                    type: Type.OBJECT,
                    properties: {
                        name: { type: Type.STRING },
                        image_prompt: { type: Type.STRING }
                    },
                    required: ['name', 'image_prompt']
                }
            }
        },
        required: ['features']
    };

    const textResponse: GenerateContentResponse = await callGeminiWithTimeout(ai.models.generateContent({
        model: textModel,
        contents: { parts: [garmentImagePart, { text: textPrompt }] },
        config: {
            responseMimeType: "application/json",
            responseSchema: schema
        },
    }), signal);

    let parsedFeatures: { name: string; image_prompt: string }[];
    try {
        parsedFeatures = JSON.parse(textResponse.text).features;
    } catch (e) {
        console.error("Failed to parse features from text model:", textResponse.text);
        throw new Error("AI failed to identify features for the garment.");
    }
    
    const imagePromises = parsedFeatures.map(feature => 
        generateFeatureImage(variant.views.front, feature.image_prompt, signal)
    );

    const imageUrls = await Promise.all(imagePromises);

    return parsedFeatures.map((feature, index) => ({
        id: `feat-${Date.now()}-${index}`,
        featureName: feature.name,
        description: `A close-up view of the ${feature.name.toLowerCase()}.`,
        imageUrl: imageUrls[index],
    }));
};
