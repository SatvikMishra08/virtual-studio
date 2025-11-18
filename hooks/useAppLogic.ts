
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { generateInpaintingEdit, generateScene, generateFlatLayImage, generateFeatureSpotlight, generateGarmentImageFromPrompt, generateCampaignScene, analyzePhysique, enhanceFabricRealism, humanizeModelOnImage, upscaleAndFinalizeImage, generateMarketingCopy, generateFeatureImage, generateModelMeasurements, analyzeBodyShape, generateAdditionalModelMeasurements, getAIFitAnalysisFromGemini, generateCampaignCaptions } from '../services/geminiService';
import { Product, Variation, WardrobeItem, ModelInfo, RenderStyle, SavedModel, ShootTemplate, PosePreset, FlatLayProduct, FeatureSpotlight, GarmentView, VariationMetadata, GarmentVariant, ProductGarment, DesignApplication, AppDataExport, ImportReport, FlatLaySettings, DesignStudioSettings, GarmentCategory, CampaignMedia, VisualFeature, MarketingCopy, ExportType, Gender, Physique, FitPreference, BodyShape, AIFitAnalysis, CampaignShot } from '../types';
import { getFriendlyErrorMessage, withRetry, triggerHapticFeedback, parseHeight, getRecommendedSize, calculateAllRecommendedSizes } from '../lib/utils';
import { GoogleGenAI } from "@google/genai";
import { AppState, AppAction } from '../state/appReducer';
import { SceneOverrides } from '../components/PosePanel';

const ANIMATION_DELAY = 300;

interface useAppLogicProps {
    state: AppState,
    dispatch: React.Dispatch<AppAction>
}

export const useAppLogic = ({ state, dispatch }: useAppLogicProps) => {
    const abortControllerRef = useRef<AbortController | null>(null);

    const activeProduct = useMemo(() => state.products.find(p => p.id === state.activeProductId), [state.products, state.activeProductId]);
    const activeVariation = useMemo(() => activeProduct?.variations.find(v => v.id === state.activeVariationId), [activeProduct, state.activeVariationId]);
    const activeTemplate = useMemo(() => state.shootTemplates.find(t => t.id === activeProduct?.shootTemplateId), [state.shootTemplates, activeProduct]);
    const activeVariantId = state.activeVariationId; // Capture for use in callbacks

    useEffect(() => {
        if (state.activeStudioMode === 'campaignStudio') {
            const checkApiKey = async () => {
                if ((window as any).aistudio && typeof (window as any).aistudio.hasSelectedApiKey === 'function') {
                    const hasKey = await (window as any).aistudio.hasSelectedApiKey();
                    dispatch({ type: 'SET_HAS_VEO_API_KEY', payload: hasKey });
                } else {
                    dispatch({ type: 'SET_HAS_VEO_API_KEY', payload: false });
                }
            };
            checkApiKey();
        }
    }, [state.activeStudioMode, dispatch]);

    const handleStartOver = useCallback(() => {
        dispatch({ type: 'START_OVER' });
    }, [dispatch]);

    const ensureInitialModelMeasurements = useCallback(async (
        modelInfo: ModelInfo,
        signal: AbortSignal
    ): Promise<Pick<ModelInfo, 'measurements'>> => {
        dispatch({ type: 'MODEL_ANALYSIS_START', payload: { message: 'Verifying model measurements...' } });
        
        const canonicalDimensions = [
            'torsoLength_hps', 
            'fullBodyLength_hps', 
            'outseam',
            'sleeveLength',
            'shoulderWidth',
            'inseam'
        ];

        let allMeasurements = { ...(modelInfo.measurements || {}) };
        const currentDimensions = new Set(Object.keys(allMeasurements));
        const missingDimensions = canonicalDimensions.filter(dim => !currentDimensions.has(dim));

        if (missingDimensions.length > 0) {
            dispatch({ type: 'MODEL_ANALYSIS_START', payload: { message: `Upgrading model with new dimensions...` } });
            const additionalMeasurements = await generateAdditionalModelMeasurements(
                allMeasurements,
                missingDimensions,
                modelInfo.height || '5ft 8in',
                modelInfo.gender,
                modelInfo.physique,
                signal
            );
            allMeasurements = { ...allMeasurements, ...additionalMeasurements };
        }
        return { measurements: allMeasurements };
    }, [dispatch]);

    const handleModelFinalized = useCallback(async (modelUrl: string, height: string | undefined, gender: Gender, physique: Physique, fitPreference: FitPreference) => {
        dispatch({ type: 'MODEL_ANALYSIS_START', payload: { message: 'Creating digital double...' } });
        abortControllerRef.current = new AbortController();
        const signal = abortControllerRef.current.signal;
    
        try {
            dispatch({ type: 'MODEL_ANALYSIS_START', payload: { message: 'Generating visually-grounded measurements...' } });
            const baselineMeasurements = await generateModelMeasurements(modelUrl, height || `5ft 8in`, gender, physique, signal);

            let modelInfo: ModelInfo = { 
                id: `model-${Date.now()}`,
                imageUrl: modelUrl, 
                height, 
                physique, 
                gender, 
                measurements: baselineMeasurements, 
                fitPreference 
            };
            
            const { measurements } = await ensureInitialModelMeasurements(modelInfo, signal);
            modelInfo.measurements = measurements;
            
            dispatch({ type: 'MODEL_ANALYSIS_START', payload: { message: 'Analyzing body shape...' } });
            const bodyShape = await analyzeBodyShape(modelUrl, signal);
            modelInfo.bodyShape = bodyShape;

            dispatch({ type: 'MODEL_ANALYSIS_START', payload: { message: 'Calculating size recommendations...' } });
            modelInfo.recommendedSizes = calculateAllRecommendedSizes(modelInfo, state.wardrobe);

            dispatch({ type: 'MODEL_READY', payload: modelInfo });
        } catch (error) {
            dispatch({ type: 'MODEL_ANALYSIS_FAILURE', payload: { message: getFriendlyErrorMessage(error, "Failed to create model") } });
        }
    }, [dispatch, state.wardrobe, ensureInitialModelMeasurements]);

    const handleLoadSavedModel = useCallback(async (model: SavedModel) => {
        dispatch({ type: 'MODEL_ANALYSIS_START', payload: { message: `Loading ${model.name}...` } });
        abortControllerRef.current = new AbortController();
        const signal = abortControllerRef.current.signal;
    
        try {
            let modelToLoad: SavedModel = { ...model };
    
            const measurementsExist = modelToLoad.measurements && Object.keys(modelToLoad.measurements).length > 0;
            if (!measurementsExist && modelToLoad.height) {
                dispatch({ type: 'MODEL_ANALYSIS_START', payload: { message: `Generating baseline measurements for ${model.name}...` } });
                modelToLoad.measurements = await generateModelMeasurements(modelToLoad.imageUrl, modelToLoad.height, modelToLoad.gender, modelToLoad.physique, signal);
            }
    
            const measurementUpdates = await ensureInitialModelMeasurements(modelToLoad, signal);
            
            dispatch({ type: 'MODEL_ANALYSIS_START', payload: { message: 'Calculating size recommendations...' } });
            const recommendedSizes = calculateAllRecommendedSizes({ ...modelToLoad, ...measurementUpdates }, state.wardrobe);

            const finalUpdates = {
                measurements: measurementUpdates.measurements,
                recommendedSizes: recommendedSizes,
            };

            // Dispatch a single sync action to update the model everywhere.
            dispatch({ type: 'UPDATE_MODEL_MEASUREMENTS', payload: { modelId: modelToLoad.id!, updates: finalUpdates } });
            
            // Now that the state is consistent, load the session with the fully updated model.
            dispatch({ type: 'LOAD_SAVED_MODEL', payload: { ...modelToLoad, ...finalUpdates } });
    
        } catch (error) {
            dispatch({ type: 'MODEL_ANALYSIS_FAILURE', payload: { message: getFriendlyErrorMessage(error, `Failed to load model ${model.name}.`) } });
        }
    }, [dispatch, state.wardrobe, ensureInitialModelMeasurements]);

    const handleUpdateHeight = useCallback(async (newHeight: string) => {
        if (!state.modelInfo?.id || !state.modelInfo.imageUrl) return;
        const modelId = state.modelInfo.id;
        
        dispatch({ type: 'OPERATION_START', payload: { message: "Recalculating measurements..." } });
        abortControllerRef.current = new AbortController();

        try {
            const newMeasurements = await generateModelMeasurements(state.modelInfo.imageUrl, newHeight, state.modelInfo.gender, state.modelInfo.physique, abortControllerRef.current.signal);
            const tempModelInfo = { ...state.modelInfo, height: newHeight, measurements: newMeasurements };
            const newRecommendedSizes = calculateAllRecommendedSizes(tempModelInfo, state.wardrobe);
            
            // Dispatch a single sync action
            dispatch({ type: 'UPDATE_MODEL_MEASUREMENTS', payload: { 
                modelId: modelId, 
                updates: { measurements: newMeasurements, recommendedSizes: newRecommendedSizes } 
            }});
            // Also dispatch the old action to handle UI-specific changes like closing the modal
            dispatch({ type: 'UPDATE_HEIGHT_AND_MEASUREMENTS', payload: { height: newHeight, measurements: newMeasurements, recommendedSizes: newRecommendedSizes } });

        } catch (error) {
            dispatch({ type: 'OPERATION_FAILURE', payload: { message: getFriendlyErrorMessage(error, "Failed to update measurements.") } });
        } finally {
            dispatch({ type: 'OPERATION_FINISH' });
        }
    }, [state.modelInfo, state.wardrobe, dispatch]);

    const handleDeleteMeasurement = useCallback((measurementKey: string) => {
        dispatch({ type: 'DELETE_MODEL_MEASUREMENT', payload: { measurementKey } });
    }, [dispatch]);
  
    const ensureModelHasGarmentMeasurements = useCallback(async (garment: WardrobeItem) => {
        if (!state.modelInfo?.id || !state.modelInfo.measurements || !garment.measurements) return;

        const allGarmentDims = new Set(garment.measurements.flatMap(m => m.measurements.map(dim => dim.dimension.toLowerCase())));
        const modelDims = new Set(Object.keys(state.modelInfo.measurements));
        
        // A rough check. A more robust system would use the synonym matching from the size guide.
        // For now, we check for direct matches to avoid excessive API calls for synonyms.
        const missingDimensions = [...allGarmentDims].filter(dim => !modelDims.has(dim));

        if (missingDimensions.length > 0) {
             abortControllerRef.current = new AbortController();
             try {
                const additionalMeasurements = await generateAdditionalModelMeasurements(
                    state.modelInfo.measurements,
                    missingDimensions,
                    state.modelInfo.height || '5ft 8in',
                    state.modelInfo.gender,
                    state.modelInfo.physique,
                    abortControllerRef.current.signal
                );

                dispatch({ type: 'UPDATE_MODEL_MEASUREMENTS', payload: { 
                    modelId: state.modelInfo.id, 
                    updates: { measurements: additionalMeasurements } 
                }});

             } catch(err) {
                console.error("Failed to generate missing measurements:", err);
                // Don't show a blocking error, the size guide will show N/A
             }
        }

    }, [state.modelInfo, dispatch]);

    const getAIFitAnalysis = useCallback(async (
        garment: WardrobeItem, 
        modelInfo: ModelInfo, 
        selectedSizeLabel: string,
        force: boolean = false
    ): Promise<AIFitAnalysis> => {
        
        const key = `fit-analysis-${modelInfo.id}-${garment.id}-${selectedSizeLabel}`;
        
        if (state.fitAnalyses[key] && !force) {
            return state.fitAnalyses[key]; // Cache hit
        }
        
        // Cache miss or forced re-analysis
        abortControllerRef.current = new AbortController();
        try {
            const analysis = await getAIFitAnalysisFromGemini(
                garment,
                modelInfo,
                selectedSizeLabel,
                abortControllerRef.current.signal
            );
            dispatch({ type: 'SAVE_AI_FIT_ANALYSIS', payload: { key, analysis } });
            return analysis;
        } catch (err) {
            console.error("AI Fit Analysis failed in useAppLogic:", err);
            throw err; // Re-throw to be caught by the component
        }
    }, [state.fitAnalyses, dispatch]);

    const handleCreateProduct = useCallback(async (garmentId: string, variantId: string, templateId: string) => {
        const garment = state.wardrobe.find(g => g.id === garmentId);
        if (!state.modelInfo || !garment) return;
        
        const template = state.shootTemplates.find(t => t.id === templateId);
        if (!template) throw new Error("Selected template not found.");

        const recommendedSize = getRecommendedSize(state.modelInfo, garment) || garment.measurements?.[0]?.sizeLabel || 'M';

        const garments: ProductGarment[] = [{ garmentId, variantId, size: recommendedSize }];
        const poseInstruction = template.posePresets[0]?.instruction || 'Standing, facing camera, neutral expression.';
        
        dispatch({ type: 'OPERATION_START', payload: { message: `Styling ${garment.name}...`, subMessage: "Creating initial look..." } });
        abortControllerRef.current = new AbortController();

        try {
            const result = await generateScene(state.modelInfo, garments, state.wardrobe, template, recommendedSize, { poseInstruction });
            
            if (!result.success) {
                const warningMessage = `AI struggled with model consistency. Issues: ${result.discrepancies.join(', ')}`;
                dispatch({ type: 'OPERATION_FAILURE', payload: { message: warningMessage } });
            }

            const initialVariation: Variation = {
                id: `var-${Date.now()}`,
                poseInstruction,
                imageUrl: result.imageUrl,
                backgroundDescription: template.backgroundStyle.description,
                lightingStyle: template.lightingDirection,
                metadata: { generatedAt: new Date(), fabricRealismApplied: false, humanizeModelApplied: false, tags: [], quality: 'standard', size: recommendedSize }
            };
            
            const newProduct: Product = {
                id: `prod-${Date.now()}`,
                collectionId: null,
                shootTemplateId: templateId,
                name: garment.name,
                modelInfo: state.modelInfo,
                garments: garments,
                variations: [initialVariation],
                recommendedSize,
                metadata: { notes: '', tags: [], createdAt: new Date(), lastModified: new Date() }
            };
            
            dispatch({ type: 'OPERATION_FINISH' });
            await new Promise(resolve => setTimeout(resolve, ANIMATION_DELAY));
            dispatch({ type: 'CREATE_PRODUCT_SUCCESS', payload: { product: newProduct } });
            dispatch({ type: 'SET_REALISM_FROM_TEMPLATE', payload: { fabric: template.fabricRealismDefault, humanize: template.humanizeModelDefault } });

        } catch (err) {
            dispatch({ type: 'OPERATION_FAILURE', payload: { message: getFriendlyErrorMessage(err, "Failed to create product"), onRetry: () => handleCreateProduct(garmentId, variantId, templateId) } });
        } finally {
            dispatch({ type: 'OPERATION_FINISH' });
        }
    }, [state.modelInfo, state.shootTemplates, state.wardrobe, dispatch]);

    const handleCreateBatch = useCallback(async (garmentId: string, variantId: string, template: ShootTemplate, posePresets: PosePreset[], realism: { fabric: boolean; humanize: boolean; }) => {
        const garmentInfo = state.wardrobe.find(g => g.id === garmentId);
        const variantInfo = garmentInfo?.variants.find(v => v.id === variantId);
        if (!state.modelInfo || !garmentInfo || !variantInfo) return;
        
        dispatch({ type: 'BATCH_GENERATE_START', payload: { total: posePresets.length, message: `Starting batch generation for ${garmentInfo.name}` } });
        
        const recommendedSize = getRecommendedSize(state.modelInfo, garmentInfo) || garmentInfo.measurements?.[0]?.sizeLabel;
    
        const allVariations: Variation[] = [];
    
        for (let i = 0; i < posePresets.length; i++) {
            const pose = posePresets[i];
            dispatch({ type: 'BATCH_GENERATE_PROGRESS', payload: { current: i + 1, message: `Generating pose: ${pose.name}` } });
            
            try {
                const garments: ProductGarment[] = [{ garmentId, variantId, size: recommendedSize || 'N/A' }];
                const result = await generateScene(state.modelInfo, garments, state.wardrobe, template, recommendedSize, { poseInstruction: pose.instruction });
                let imageUrl = result.imageUrl;

                if (!result.success) {
                    console.warn(`Consistency issues for pose ${pose.name}: ${result.discrepancies.join(', ')}`);
                }
                
                if (realism.fabric) {
                     dispatch({ type: 'BATCH_GENERATE_PROGRESS', payload: { current: i + 1, message: `Applying fabric realism...` } });
                     imageUrl = await enhanceFabricRealism(state.modelInfo, imageUrl, garmentInfo);
                }
                if (realism.humanize) {
                     dispatch({ type: 'BATCH_GENERATE_PROGRESS', payload: { current: i + 1, message: `Humanizing model...` } });
                     imageUrl = await humanizeModelOnImage(imageUrl);
                }
    
                allVariations.push({
                    id: `var-${Date.now()}-${i}`,
                    poseInstruction: pose.name,
                    imageUrl,
                    backgroundDescription: template.backgroundStyle.description,
                    lightingStyle: template.lightingDirection,
                    metadata: { generatedAt: new Date(), fabricRealismApplied: realism.fabric, humanizeModelApplied: realism.humanize, tags: [], quality: 'standard', size: recommendedSize }
                });
            } catch(err) {
                console.error(`Failed to generate pose ${pose.name}:`, err);
            }
        }
    
        if (allVariations.length > 0) {
            const newProduct: Product = {
                id: `prod-${Date.now()}`,
                collectionId: null,
                shootTemplateId: template.id,
                name: garmentInfo.name,
                modelInfo: state.modelInfo,
                garments: [{ garmentId, variantId, size: recommendedSize || 'N/A' }],
                variations: allVariations,
                recommendedSize,
                metadata: { notes: '', tags: [], createdAt: new Date(), lastModified: new Date() }
            };
            dispatch({ type: 'CREATE_PRODUCT_WITH_BATCH_SUCCESS', payload: { product: newProduct } });
        }
        
        dispatch({ type: 'BATCH_GENERATE_FINISH' });
    }, [state.modelInfo, state.wardrobe, dispatch]);
    
    const handleApplyStagedOutfit = useCallback(async () => {
        if (!activeProduct || !activeTemplate) return;

        // Handle case where user removes all clothes, creating a new base model look.
        if (state.stagedOutfit.length === 0) {
            const newBaseProduct: Product = {
                id: `prod-${Date.now()}`,
                collectionId: activeProduct.collectionId,
                shootTemplateId: activeProduct.shootTemplateId,
                name: 'Base Model',
                modelInfo: activeProduct.modelInfo,
                garments: [],
                variations: [
                    {
                        id: `var-base-${Date.now()}`,
                        poseInstruction: "Initial Pose",
                        imageUrl: activeProduct.modelInfo.imageUrl,
                        backgroundDescription: activeTemplate.backgroundStyle.description,
                        lightingStyle: activeTemplate.lightingDirection,
                        metadata: { generatedAt: new Date(), fabricRealismApplied: false, humanizeModelApplied: false, tags: ['base-model'], quality: 'standard' }
                    }
                ],
                metadata: { notes: 'Base model created from a previous look.', tags: [], createdAt: new Date(), lastModified: new Date() }
            };
            dispatch({ type: 'CREATE_LOOK_SUCCESS', payload: { product: newBaseProduct } });
            return;
        }

        dispatch({ type: 'OPERATION_START', payload: { message: `Applying new outfit...` } });
        abortControllerRef.current = new AbortController();

        try {
            const topGarmentRef = state.stagedOutfit[state.stagedOutfit.length - 1];
            const size = topGarmentRef?.size;

            const currentVariation = activeProduct.variations.find(v => v.id === state.activeVariationId);
            const poseInstruction = currentVariation?.poseInstruction || activeTemplate.posePresets[0].instruction;
            
            const result = await withRetry(() => generateScene(activeProduct.modelInfo, state.stagedOutfit, state.wardrobe, activeTemplate, size, { poseInstruction }, abortControllerRef.current?.signal));
            
            if (!result.success) {
                const warningMessage = `AI struggled with model consistency. Issues: ${result.discrepancies.join(', ')}`;
                dispatch({ type: 'OPERATION_FAILURE', payload: { message: warningMessage } });
            }

            const newVariation: Variation = {
                id: `var-${Date.now()}`,
                poseInstruction: poseInstruction,
                imageUrl: result.imageUrl,
                backgroundDescription: currentVariation?.backgroundDescription || activeTemplate.backgroundStyle.description,
                lightingStyle: currentVariation?.lightingStyle || activeTemplate.lightingDirection,
                metadata: { ...(currentVariation?.metadata || {} as VariationMetadata), generatedAt: new Date(), size }
            };
            
            const topGarment = topGarmentRef ? state.wardrobe.find(g => g.id === topGarmentRef.garmentId) : undefined;
            const lookName = topGarment ? `${topGarment.name} Look` : `New Look`;

            const newProduct: Product = {
                id: `prod-look-${Date.now()}`,
                collectionId: activeProduct.collectionId,
                shootTemplateId: activeProduct.shootTemplateId,
                name: lookName,
                modelInfo: activeProduct.modelInfo,
                garments: state.stagedOutfit,
                variations: [newVariation],
                metadata: { notes: `Created from outfit change.`, tags: [], createdAt: new Date(), lastModified: new Date() },
                isSavedLook: true,
                lookName: lookName,
            };
            
            dispatch({ type: 'OPERATION_FINISH' });
            await new Promise(resolve => setTimeout(resolve, ANIMATION_DELAY));
            dispatch({ type: 'CREATE_LOOK_SUCCESS', payload: { product: newProduct } });

        } catch (err) {
            dispatch({ type: 'OPERATION_FAILURE', payload: { message: getFriendlyErrorMessage(err, "Failed to apply outfit"), onRetry: handleApplyStagedOutfit } });
        } finally {
            dispatch({ type: 'OPERATION_FINISH' });
        }
    }, [activeProduct, activeTemplate, activeVariation, state.stagedOutfit, state.wardrobe, dispatch]);

    const handleSaveLook = useCallback((productId: string, name?: string) => {
        const lookName = name || prompt("Enter a name for this look:");
        if (lookName) {
            dispatch({ type: 'SAVE_LOOK_SUCCESS', payload: { productId, name: lookName } });
            triggerHapticFeedback();
        }
    }, [dispatch]);
    
    const handlePoseGenerate = useCallback(async (sceneOverrides: SceneOverrides, poseId?: string) => {
        if (!activeProduct || !activeTemplate || !activeVariation) return;

        const { poseInstruction } = sceneOverrides;

        dispatch({ type: 'OPERATION_START', payload: { message: `Creating new pose...`, subMessage: `"${poseInstruction}"` } });
        abortControllerRef.current = new AbortController();
        
        try {
            const result = await withRetry(() => generateScene(activeProduct.modelInfo, activeProduct.garments, state.wardrobe, activeTemplate, activeVariation.metadata.size, sceneOverrides, abortControllerRef.current?.signal));
            
            if (!result.success) {
                const warningMessage = `AI struggled with model consistency. Issues: ${result.discrepancies.join(', ')}`;
                dispatch({ type: 'OPERATION_FAILURE', payload: { message: warningMessage } });
            }

            const newVariation: Variation = {
                id: `var-pose-${Date.now()}`,
                poseInstruction,
                imageUrl: result.imageUrl,
                backgroundDescription: sceneOverrides.backgroundDescription || activeVariation.backgroundDescription,
                lightingStyle: sceneOverrides.lightingStyle || activeVariation.lightingStyle,
                metadata: { ...activeVariation.metadata, generatedAt: new Date() }
            };
            dispatch({ type: 'OPERATION_FINISH' });
            await new Promise(resolve => setTimeout(resolve, ANIMATION_DELAY));
            dispatch({ type: 'CREATE_VARIATION_SUCCESS', payload: { variation: newVariation } });
            if (poseId) {
                // After applying a pose from a preview, clear the preview to revert to the base pose image
                dispatch({ type: 'REVERT_POSE_PREVIEW', payload: { poseId } });
            }

        } catch (err) {
            dispatch({ type: 'OPERATION_FAILURE', payload: { message: getFriendlyErrorMessage(err, "Failed to generate pose"), onRetry: () => handlePoseGenerate(sceneOverrides, poseId) } });
        } finally {
            dispatch({ type: 'OPERATION_FINISH' });
        }
    }, [activeProduct, activeTemplate, activeVariation, state.wardrobe, dispatch]);

    const handleChangeTemplate = useCallback(async (templateId: string) => {
        if (!activeProduct || !activeVariation) return;

        const newTemplate = state.shootTemplates.find(t => t.id === templateId);
        if (!newTemplate) return;

        dispatch({ type: 'OPERATION_START', payload: { message: `Applying ${newTemplate.name} style...` } });
        abortControllerRef.current = new AbortController();

        try {
            const result = await withRetry(() => generateScene(activeProduct.modelInfo, activeProduct.garments, state.wardrobe, newTemplate, activeVariation.metadata.size, { poseInstruction: activeVariation.poseInstruction }, abortControllerRef.current?.signal));
            
            if (!result.success) {
                const warningMessage = `AI struggled with model consistency. Issues: ${result.discrepancies.join(', ')}`;
                dispatch({ type: 'OPERATION_FAILURE', payload: { message: warningMessage } });
            }

            const newVariation: Variation = {
                id: `var-${Date.now()}`,
                poseInstruction: activeVariation.poseInstruction,
                imageUrl: result.imageUrl,
                backgroundDescription: newTemplate.backgroundStyle.description,
                lightingStyle: newTemplate.lightingDirection,
                metadata: { ...activeVariation.metadata, generatedAt: new Date() }
            };
            dispatch({ type: 'OPERATION_FINISH' });
            await new Promise(resolve => setTimeout(resolve, ANIMATION_DELAY));
            dispatch({ type: 'APPLY_TEMPLATE_SUCCESS', payload: { productId: activeProduct.id, newTemplateId: templateId, newVariation } });
            dispatch({ type: 'SET_REALISM_FROM_TEMPLATE', payload: { fabric: newTemplate.fabricRealismDefault, humanize: newTemplate.humanizeModelDefault } });
        } catch (err) {
            dispatch({ type: 'OPERATION_FAILURE', payload: { message: getFriendlyErrorMessage(err, "Failed to apply template"), onRetry: () => handleChangeTemplate(templateId) } });
        } finally {
            dispatch({ type: 'OPERATION_FINISH' });
        }
    }, [activeProduct, activeVariation, state.shootTemplates, state.wardrobe, dispatch]);

    const handleChangeModel = useCallback(async (newModel: SavedModel) => {
        dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'changeModel', isOpen: false } });

        let modelToLoad = { ...newModel };
        const isRecalcNeeded = state.wardrobe.some(w => !modelToLoad.recommendedSizes || !modelToLoad.recommendedSizes[w.id]);

        if ((!modelToLoad.measurements && modelToLoad.height) || isRecalcNeeded) {
            dispatch({ type: 'OPERATION_START', payload: { message: `Optimizing model: ${modelToLoad.name}...` } });
            try {
                let updatedMeasurements = modelToLoad.measurements;
                if (!modelToLoad.measurements && modelToLoad.height) {
                    updatedMeasurements = await generateModelMeasurements(modelToLoad.imageUrl, modelToLoad.height, modelToLoad.gender, modelToLoad.physique);
                }
                const tempModelInfo = { ...modelToLoad, measurements: updatedMeasurements };
                const recommendedSizes = calculateAllRecommendedSizes(tempModelInfo, state.wardrobe);
                modelToLoad = { ...modelToLoad, measurements: updatedMeasurements, recommendedSizes };
                dispatch({ type: 'SAVE_NEW_MODEL', payload: modelToLoad });
            } catch (error) {
                dispatch({ type: 'OPERATION_FAILURE', payload: { message: getFriendlyErrorMessage(error, "Failed to upgrade model.") } });
                return;
            } finally {
                dispatch({ type: 'OPERATION_FINISH' });
            }
        }
        
        if (activeProduct && activeTemplate) {
            dispatch({ type: 'OPERATION_START', payload: { message: `Creating new look with: ${modelToLoad.name}...` } });
            try {
                // Non-destructive: Create a new product for the new model + outfit combination
                const newBaseVariation: Variation = {
                    id: `var-base-${Date.now()}`,
                    poseInstruction: "Initial Pose",
                    imageUrl: modelToLoad.imageUrl,
                    backgroundDescription: activeTemplate.backgroundStyle.description,
                    lightingStyle: activeTemplate.lightingDirection,
                    metadata: { generatedAt: new Date(), fabricRealismApplied: false, humanizeModelApplied: false, tags: [], quality: 'standard' }
                };
                
                const newProduct: Product = {
                    ...activeProduct,
                    id: `prod-${Date.now()}`,
                    name: `${activeProduct.name}`, // Keep same name initially
                    modelInfo: modelToLoad,
                    variations: [newBaseVariation], // Start with just the base model image
                    isSavedLook: false, // It's a new unsaved look
                    lookName: undefined,
                };

                dispatch({ type: 'CHANGE_ACTIVE_MODEL_SUCCESS', payload: { newProduct } });
            } catch (err) {
                 dispatch({ type: 'OPERATION_FAILURE', payload: { message: getFriendlyErrorMessage(err, "Failed to switch model") } });
            } finally {
                dispatch({ type: 'OPERATION_FINISH' });
            }
        } else { 
            dispatch({ type: 'SWITCH_BASE_MODEL', payload: modelToLoad });
        }
    }, [dispatch, activeProduct, activeTemplate, state.wardrobe]);

    const handleToggleRealism = useCallback(async (type: 'fabric' | 'humanize') => {
        if (!activeProduct || !activeVariation) return;
        const willBeActive = type === 'fabric' ? !state.isFabricRealismActive : !state.isHumanizeModelActive;

        if (willBeActive) {
            const confirmApply = confirm(`You've enabled "${type}" realism. Would you like to apply this to your current image?`);
            if (!confirmApply) {
                dispatch({ type: 'TOGGLE_REALISM', payload: { type, willBeActive } });
                return;
            }
        } else {
            dispatch({ type: 'TOGGLE_REALISM', payload: { type, willBeActive } });
            return;
        }
        
        const message = type === 'fabric' ? 'Applying fabric realism...' : 'Humanizing model...';
        dispatch({ type: 'OPERATION_START', payload: { message } });
        abortControllerRef.current = new AbortController();

        try {
            let imageUrl: string;
            if (type === 'fabric') {
                const topGarmentId = activeProduct.garments[activeProduct.garments.length - 1]?.garmentId;
                const topGarment = state.wardrobe.find(g => g.id === topGarmentId);
                if (!topGarment) throw new Error("Could not find top garment to apply realism.");
                imageUrl = await withRetry(() => enhanceFabricRealism(activeProduct.modelInfo, activeVariation.imageUrl, topGarment, abortControllerRef.current?.signal));
            } else {
                imageUrl = await withRetry(() => humanizeModelOnImage(activeVariation.imageUrl, abortControllerRef.current?.signal));
            }
            
            const newMetadata: VariationMetadata = {
                ...activeVariation.metadata,
                fabricRealismApplied: type === 'fabric' ? true : activeVariation.metadata.fabricRealismApplied,
                humanizeModelApplied: type === 'humanize' ? true : activeVariation.metadata.humanizeModelApplied,
            };
            
            dispatch({ type: 'OPERATION_FINISH' });
            await new Promise(resolve => setTimeout(resolve, ANIMATION_DELAY));
            dispatch({ type: 'UPDATE_VARIATION_IMAGE', payload: { variationId: activeVariation.id, imageUrl, metadata: newMetadata } });
            dispatch({ type: 'TOGGLE_REALISM', payload: { type, willBeActive } });
        } catch(err) {
            dispatch({ type: 'OPERATION_FAILURE', payload: { message: getFriendlyErrorMessage(err, "Failed to apply realism") } });
        } finally {
            dispatch({ type: 'OPERATION_FINISH' });
        }
    }, [activeProduct, activeVariation, state.isFabricRealismActive, state.isHumanizeModelActive, state.wardrobe, dispatch]);
    
    const handleApplyBrushEdit = useCallback(async (maskDataUrl: string, prompt: string) => {
        if (!activeVariation) return;
        dispatch({ type: 'OPERATION_START', payload: { message: 'Applying edit...', subMessage: `"${prompt}"` } });
        abortControllerRef.current = new AbortController();
        try {
            const imageUrl = await withRetry(() => generateInpaintingEdit(activeVariation.imageUrl, maskDataUrl, prompt, abortControllerRef.current?.signal));
            dispatch({ type: 'OPERATION_FINISH' });
            await new Promise(resolve => setTimeout(resolve, ANIMATION_DELAY));
            dispatch({ type: 'APPLY_BRUSH_EDIT_SUCCESS', payload: { poseInstruction: `Edited: ${prompt}`, imageUrl } });
        } catch(err) {
            dispatch({ type: 'OPERATION_FAILURE', payload: { message: getFriendlyErrorMessage(err, 'Failed to apply brush edit') } });
        } finally {
            dispatch({ type: 'OPERATION_FINISH' });
        }
    }, [activeVariation, dispatch]);

    const handleDownload = useCallback(async (imageUrl: string, quality: 'standard' | '4k', renderStyle: RenderStyle, setProgress: (p: { percent: number; message: string; }) => void): Promise<string | void> => {
        if (!imageUrl) return;
    
        let context: { modelInfo: ModelInfo, topGarment?: WardrobeItem, variation: Variation } | undefined = undefined;
    
        if (state.activeStudioMode === 'fittingRoom' && activeProduct && activeVariation) {
            let topGarment: WardrobeItem | undefined;
            if (activeProduct.garments.length > 0) {
                topGarment = state.wardrobe.find(g => g.id === activeProduct.garments[activeProduct.garments.length - 1].garmentId);
            }
            context = { modelInfo: activeProduct.modelInfo, topGarment, variation: activeVariation };
        }
    
        try {
            if (quality === '4k') {
                setProgress({ percent: 50, message: 'Upscaling to 4K...' });
                const upscaledUrl = await withRetry(() => upscaleAndFinalizeImage(imageUrl, renderStyle, context, abortControllerRef.current?.signal));
                setProgress({ percent: 100, message: 'Finalizing...' });
                return upscaledUrl;
            } else {
                return imageUrl;
            }
        } catch (err) {
            if (err instanceof Error) throw err;
            throw new Error(String(err));
        }
    }, [activeProduct, activeVariation, state.wardrobe, state.activeStudioMode]);
    
    const handleCancelOperation = useCallback(() => {
        abortControllerRef.current?.abort();
        dispatch({ type: 'OPERATION_FINISH' });
    }, [dispatch]);
    
    const handlePosePreviewGenerate = useCallback(async (pose: PosePreset) => {
        if (!activeProduct || !activeTemplate) return;
        dispatch({ type: 'POSE_PREVIEW_START', payload: { poseId: pose.id } });
        try {
            const sceneOverrides: SceneOverrides = {
                poseInstruction: pose.instruction,
                backgroundDescription: 'a clean, seamless, light gray studio background (#f0f0f0)',
                generateBareModel: activeProduct.garments.length === 0
            };
            const result = await generateScene(activeProduct.modelInfo, activeProduct.garments, state.wardrobe, activeTemplate, activeVariation?.metadata.size, sceneOverrides, undefined, true);
            
            dispatch({ type: 'POSE_PREVIEW_SUCCESS', payload: { poseId: pose.id, imageUrl: result.imageUrl } });
            
            if (activeProduct.modelInfo.id) {
                 const garmentIds = activeProduct.garments.map(g => g.garmentId).sort().join(',');
                 const signature = `model:${activeProduct.modelInfo.id};garments:${garmentIds};pose:${pose.id}`;
                 dispatch({ type: 'SAVE_POSE_TO_HISTORY', payload: { signature, imageUrl: result.imageUrl, poseId: pose.id } });
            }

        } catch (err) {
            console.error("Pose preview failed:", err);
            dispatch({ type: 'POSE_PREVIEW_FAILURE', payload: { poseId: pose.id } });
        }
    }, [activeProduct, activeTemplate, activeVariation, state.wardrobe, dispatch]);

    const handleRevertPosePreview = useCallback((poseId: string) => {
        dispatch({ type: 'REVERT_POSE_PREVIEW', payload: { poseId } });
    }, [dispatch]);

    const handleClearAllPosePreviews = useCallback(() => {
        dispatch({ type: 'CLEAR_ALL_POSE_PREVIEWS' });
    }, [dispatch]);

    const handleBulkPosePreviewGenerate = useCallback(async (poses: PosePreset[]) => {
        if (!activeProduct || !activeTemplate) return;
        const posesToGenerate = poses.filter(p => !state.posePreviews[p.id] || state.posePreviews[p.id]?.status === 'error');
        
        for (const pose of posesToGenerate) {
            dispatch({ type: 'POSE_PREVIEW_START', payload: { poseId: pose.id } });
            try {
                const sceneOverrides: SceneOverrides = {
                    poseInstruction: pose.instruction,
                    backgroundDescription: 'a clean, seamless, light gray studio background (#f0f0f0)',
                    generateBareModel: activeProduct.garments.length === 0
                };
                const result = await generateScene(activeProduct.modelInfo, activeProduct.garments, state.wardrobe, activeTemplate, activeVariation?.metadata.size, sceneOverrides, undefined, true);
                dispatch({ type: 'POSE_PREVIEW_SUCCESS', payload: { poseId: pose.id, imageUrl: result.imageUrl } });

                 if (activeProduct.modelInfo.id) {
                     const garmentIds = activeProduct.garments.map(g => g.garmentId).sort().join(',');
                     const signature = `model:${activeProduct.modelInfo.id};garments:${garmentIds};pose:${pose.id}`;
                     dispatch({ type: 'SAVE_POSE_TO_HISTORY', payload: { signature, imageUrl: result.imageUrl, poseId: pose.id } });
                }
            } catch (err) {
                console.error(`Bulk pose preview for ${pose.name} failed:`, err);
                dispatch({ type: 'POSE_PREVIEW_FAILURE', payload: { poseId: pose.id } });
            }
        }
    }, [activeProduct, activeTemplate, activeVariation, state.wardrobe, state.posePreviews, dispatch]);

    const handleSelectTwoModelPose = useCallback((poses: { model1Pose: string, model2Pose: string }) => {
        dispatch({ type: 'UPDATE_CAMPAIGN_MODEL_POSES', payload: poses });
    }, [dispatch]);

    const handleGenerateFlatLay = useCallback(async (settings: FlatLaySettings) => {
        const { variantId, ...restSettings } = settings;
        const garment = state.wardrobe.find(g => g.variants.some(v => v.id === variantId));
        const variant = garment?.variants.find(v => v.id === variantId);

        if (!garment || !variant) return;

        dispatch({ type: 'OPERATION_START', payload: { message: `Generating Flat Lay...`, subMessage: `"${restSettings.layout}" on "${restSettings.background}"` } });
        abortControllerRef.current = new AbortController();

        try {
            const imageUrl = await withRetry(() => generateFlatLayImage(garment, variant, restSettings, abortControllerRef.current?.signal));
            const newFlatLay: FlatLayProduct = {
                id: `fl-${Date.now()}`,
                garmentId: garment.id,
                variantId: variant.id,
                imageUrl,
                createdAt: new Date(),
                settings: restSettings,
            };
            dispatch({ type: 'GENERATE_FLAT_LAY_SUCCESS', payload: newFlatLay });
        } catch (err) {
            dispatch({ type: 'OPERATION_FAILURE', payload: { message: getFriendlyErrorMessage(err, "Failed to generate flat lay") } });
        } finally {
            dispatch({ type: 'OPERATION_FINISH' });
        }
    }, [state.wardrobe, dispatch]);
    
    const handleGenerateDesign = useCallback(async (settings: DesignStudioSettings) => {
        dispatch({ type: 'OPERATION_START', payload: { message: `Generating AI Design...`, subMessage: `"${settings.prompt}"` } });
        abortControllerRef.current = new AbortController();
        try {
            const fullPrompt = `${settings.applicationStyle} design of ${settings.prompt} on a ${settings.color} ${settings.type}.`;
            const imageUrl = await generateGarmentImageFromPrompt(fullPrompt, abortControllerRef.current?.signal);
            const newGarment: WardrobeItem = {
                id: `ai-${Date.now()}`,
                name: settings.prompt.length > 20 ? settings.prompt.substring(0, 20) + '...' : settings.prompt,
                gender: 'Unisex',
                category: 'Top',
                garmentType: settings.type,
                variants: [{ id: `var-ai-${Date.now()}`, colorName: settings.color, views: { front: imageUrl } }],
                materialBlend: [{ material: 'Cotton', percentage: 100 }],
                designApplication: settings.applicationStyle as DesignApplication,
            };
            dispatch({ type: 'ADD_GARMENT_TO_WARDROBE', payload: {item: newGarment} });
            dispatch({ type: 'SET_STUDIO_MODE', payload: 'productStudio' });
            dispatch({ type: 'SET_ACTIVE_FLAT_LAY_GARMENT', payload: newGarment.id });
        } catch (err) {
            dispatch({ type: 'OPERATION_FAILURE', payload: { message: getFriendlyErrorMessage(err, "Failed to generate design") } });
        } finally {
            dispatch({ type: 'OPERATION_FINISH' });
        }
    }, [dispatch]);

    const handleGenerateFeatureSpotlight = useCallback(async (garment: WardrobeItem, variantId: string) => {
        const variant = garment.variants.find(v => v.id === variantId);
        if (!variant) return;
        
        dispatch({ type: 'OPERATION_START', payload: { message: 'Generating Features...', subMessage: `Analyzing ${garment.name}` } });
        abortControllerRef.current = new AbortController();

        try {
            const features = await generateFeatureSpotlight(garment, variant, abortControllerRef.current.signal);
            dispatch({ type: 'GENERATE_FEATURE_SPOTLIGHT_SUCCESS', payload: { garmentId: garment.id, features } });
        } catch (err) {
             dispatch({ type: 'OPERATION_FAILURE', payload: { message: getFriendlyErrorMessage(err, "Failed to generate features.") } });
        } finally {
            dispatch({ type: 'OPERATION_FINISH' });
        }
    }, [dispatch]);

    const handleGenerateDetailSpotlight = useCallback(async (garment: WardrobeItem, croppedDataUrl: string, description: string, lighting: string) => {
        dispatch({ type: 'OPERATION_START', payload: { message: 'Generating Detail...', subMessage: `"${description}"` } });
        abortControllerRef.current = new AbortController();
        try {
            const imageUrl = await generateFeatureImage(croppedDataUrl, description, abortControllerRef.current.signal);
            const newFeature: FeatureSpotlight = {
                id: `detail-${Date.now()}`,
                featureName: description,
                description: `A hyper-realistic close-up of the ${description.toLowerCase()}.`,
                imageUrl,
                lighting,
            };
            dispatch({ type: 'ADD_DETAIL_SPOTLIGHT_SUCCESS', payload: { garmentId: garment.id, feature: newFeature } });
            dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'detailSpotlight', isOpen: false } });
        } catch (err) {
             dispatch({ type: 'OPERATION_FAILURE', payload: { message: getFriendlyErrorMessage(err, "Failed to generate detail shot.") } });
        } finally {
            dispatch({ type: 'OPERATION_FINISH' });
        }
    }, [dispatch]);

    const handleGenerateCampaignScene = useCallback(async () => {
        dispatch({ type: 'CAMPAIGN_GENERATION_START' });
        abortControllerRef.current = new AbortController();
        
        try {
            const { imageUrl, usedGarmentIds } = await withRetry(() => generateCampaignScene(state.campaignModels, state.campaignBrief, state.savedModels, state.wardrobe, abortControllerRef.current?.signal));

            dispatch({ type: 'CAMPAIGN_GENERATION_SUCCESS', payload: { type: 'image', url: imageUrl, usedGarmentIds } });
        } catch (err) {
            dispatch({ type: 'CAMPAIGN_GENERATION_FAILURE', payload: getFriendlyErrorMessage(err, "Failed to generate campaign scene") });
        }
    }, [state.campaignModels, state.campaignBrief, state.savedModels, state.wardrobe, dispatch]);

    const handleGenerateVideoScene = useCallback(async () => {
        if (state.campaignModels.length === 0 || !state.campaignModels[0].modelId) {
            dispatch({ type: 'OPERATION_FAILURE', payload: { message: "Please select a model for the campaign." } });
            return;
        }

        dispatch({ type: 'SET_VIDEO_GENERATION_STATE', payload: { status: 'GENERATING_VIDEO', message: 'Preparing video scene...' } });
        abortControllerRef.current = new AbortController();
        
        try {
            const ai = new GoogleGenAI({ apiKey: process.env.API_KEY! });
            const model = state.campaignModels[0];
            const modelInfo = state.savedModels.find(m => m.id === model.modelId);
            if (!modelInfo) throw new Error("Could not find model info.");

            const prompt = `${state.campaignBrief.prompt}, ${model.poseInstruction}`;
            
            let operation = await ai.models.generateVideos({
                model: 'veo-3.1-fast-generate-preview',
                prompt: prompt,
                config: {
                    numberOfVideos: 1,
                    resolution: state.campaignBrief.resolution || '720p',
                    aspectRatio: state.campaignBrief.aspectRatio || '16:9'
                }
            });

            dispatch({ type: 'SET_VIDEO_GENERATION_STATE', payload: { status: 'POLLING', message: 'Video generation in progress...', subMessage: 'This can take a few minutes. You can cancel at any time.' } });

            while (!operation.done) {
                await new Promise(resolve => setTimeout(resolve, 10000));
                if (abortControllerRef.current.signal.aborted) throw new Error("Operation cancelled by user.");
                operation = await ai.operations.getVideosOperation({ operation: operation });
            }

            const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
            if (!downloadLink) throw new Error("Video generation completed, but no download link was returned.");
            
            dispatch({ type: 'SET_VIDEO_GENERATION_STATE', payload: { status: 'FETCHING', message: 'Finalizing video...' } });

            const response = await fetch(`${downloadLink}&key=${process.env.API_KEY}`);
            if (!response.ok) throw new Error("Failed to fetch the generated video file.");

            const blob = await response.blob();
            const videoUrl = URL.createObjectURL(blob);
            
            const usedGarmentIds = model.outfit.map(g => g.garmentId);

            dispatch({ type: 'CAMPAIGN_GENERATION_SUCCESS', payload: { type: 'video', url: videoUrl, usedGarmentIds } });
            dispatch({ type: 'SET_VIDEO_GENERATION_STATE', payload: { status: 'IDLE', message: '' } });

        } catch(err) {
            if (!(err instanceof DOMException && err.name === 'AbortError')) {
                dispatch({ type: 'SET_VIDEO_GENERATION_STATE', payload: { status: 'ERROR', message: getFriendlyErrorMessage(err, "Failed to generate video.") } });
            } else {
                dispatch({ type: 'SET_VIDEO_GENERATION_STATE', payload: { status: 'IDLE', message: 'Operation cancelled.' } });
            }
        }
    }, [state.campaignModels, state.campaignBrief, state.savedModels, dispatch]);

    // New Handler for the Campaign Director Modal
    const handleGenerateCampaignShot = useCallback(async (
        shot: CampaignShot, 
        model: SavedModel, 
        projectVibe: string
    ): Promise<string> => {
        abortControllerRef.current = new AbortController();
        
        // Reuse generateScene but with specific overrides for the shot type
        const overrides: SceneOverrides = {
            poseInstruction: shot.description, // Use the shot description as the pose instruction
            backgroundDescription: projectVibe, // Use campaign vibe for background
            lightingStyle: 'Natural, cinematic lighting consistent with vibe',
        };
        
        // Construct a temporary template for the generation
        const tempTemplate: ShootTemplate = {
            id: 'temp-campaign',
            name: 'Campaign Shot',
            description: 'Temporary template',
            posePresets: [],
            backgroundStyle: { type: 'custom', description: projectVibe },
            lightingDirection: 'natural',
            fabricRealismDefault: true,
            humanizeModelDefault: true,
            createdAt: new Date(),
        };

        // Use the assigned garments for this specific shot
        // Default to 'M' size if not specified, logic could be enhanced to use model recommended size
        const result = await withRetry(() => generateScene(
            model, 
            shot.assignedGarments, 
            state.wardrobe, 
            tempTemplate, 
            shot.assignedGarments[0]?.size || 'M', 
            overrides, 
            abortControllerRef.current?.signal
        ));

        if (!result.success) {
            throw new Error(`Consistency issues: ${result.discrepancies.join(', ')}`);
        }

        return result.imageUrl;
    }, [state.wardrobe]);

    // New handler for Campaign Captions
    const handleGenerateCampaignCaptions = useCallback(async (
        garments: WardrobeItem[],
        vibe: string
    ): Promise<{ technical: string; vibe: string; story: string; }> => {
        abortControllerRef.current = new AbortController();
        try {
            const captions = await generateCampaignCaptions(garments, vibe, abortControllerRef.current?.signal);
            return captions;
        } catch (err) {
            throw new Error(getFriendlyErrorMessage(err, "Failed to generate captions"));
        }
    }, []);


    const handleSelectApiKey = useCallback(async () => {
        if ((window as any).aistudio && typeof (window as any).aistudio.openSelectKey === 'function') {
            await (window as any).aistudio.openSelectKey();
            const hasKey = await (window as any).aistudio.hasSelectedApiKey();
            dispatch({ type: 'SET_HAS_VEO_API_KEY', payload: hasKey });
        }
    }, [dispatch]);
    
    const handleImportData = useCallback((data: AppDataExport, strategy: 'merge' | 'overwrite' | 'replaceAll') => {
        dispatch({ type: 'IMPORT_DATA', payload: { data, strategy } });
    }, [dispatch]);
    
    const handleGenerateMarketingCopy = useCallback(async (garment: WardrobeItem) => {
        const activeVar = garment.variants.find(v => v.id === activeVariantId) || garment.variants[0];
        if (!activeVar) {
             dispatch({ type: 'GENERATE_MARKETING_COPY_FAILURE', payload: { garmentId: garment.id, error: "No valid color variant found to generate copy." } });
             return;
        }
        dispatch({ type: 'GENERATE_MARKETING_COPY_START', payload: { garmentId: garment.id } });
        try {
            const copy = await generateMarketingCopy(garment, activeVar);
            dispatch({ type: 'GENERATE_MARKETING_COPY_SUCCESS', payload: { garmentId: garment.id, copy } });
        } catch (err) {
            dispatch({ type: 'GENERATE_MARKETING_COPY_FAILURE', payload: { garmentId: garment.id, error: getFriendlyErrorMessage(err, "Failed to generate marketing kit") } });
        }
    }, [dispatch, activeVariantId]);
    
    const handleRegenerateVisualFeature = useCallback(async (garment: WardrobeItem, feature: VisualFeature) => {
        const activeVar = garment.variants.find(v => v.id === activeVariantId) || garment.variants[0];
        if (!activeVar) return;

        dispatch({ type: 'REGENERATE_VISUAL_FEATURE_START', payload: { garmentId: garment.id, featureId: feature.id } });
        try {
            const imageUrl = await generateFeatureImage(activeVar.views.front, feature.image_prompt);
            dispatch({ type: 'REGENERATE_VISUAL_FEATURE_SUCCESS', payload: { garmentId: garment.id, featureId: feature.id, imageUrl } });
        } catch (err) {
            dispatch({ type: 'REGENERATE_VISUAL_FEATURE_FAILURE', payload: { garmentId: garment.id, featureId: feature.id } });
            dispatch({ type: 'OPERATION_FAILURE', payload: { message: getFriendlyErrorMessage(err, "Failed to regenerate feature image") } });
        }
    }, [dispatch, activeVariantId]);

    return {
        handleStartOver,
        handleModelFinalized,
        handleLoadSavedModel,
        handleUpdateHeight,
        handleDeleteMeasurement,
        ensureModelHasGarmentMeasurements,
        getAIFitAnalysis,
        handleCreateProduct,
        handleCreateBatch,
        handleApplyStagedOutfit,
        handleSaveLook,
        handlePoseGenerate,
        handleChangeTemplate,
        handleChangeModel,
        handleToggleRealism,
        handleApplyBrushEdit,
        handleDownload,
        handleCancelOperation,
        handlePosePreviewGenerate,
        handleRevertPosePreview,
        handleClearAllPosePreviews,
        handleBulkPosePreviewGenerate,
        handleSelectTwoModelPose,
        handleGenerateFlatLay,
        handleGenerateDesign,
        handleGenerateFeatureSpotlight,
        handleGenerateDetailSpotlight,
        handleGenerateCampaignScene,
        handleGenerateVideoScene,
        handleGenerateCampaignShot,
        handleGenerateCampaignCaptions,
        handleSelectApiKey,
        handleImportData,
        handleGenerateMarketingCopy,
        handleRegenerateVisualFeature
    };
};
