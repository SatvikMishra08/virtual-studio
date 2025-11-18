
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import { Product, Variation, WardrobeItem, ModelInfo, RenderStyle, SavedModel, SizeMeasurement, Collection, ShootTemplate, VariationMetadata, PosePreset, FlatLayProduct, FeatureSpotlight, CampaignBrief, CampaignModel, ProductGarment, AppDataExport, ImportReport, CampaignMedia, VideoGenerationState, StudioMode, UserDefinedProperty, MarketingCopy, FitProfile, AppState, AppAction, PoseHistoryCacheItem, AIFitAnalysis, CampaignProject } from '../types';
import { defaultWardrobe } from '../wardrobe';
import { defaultTemplates } from '../templates';
import { parseHeight } from '../lib/utils';
import { Crop } from 'react-image-crop';
import { poseLibrary } from '../data/poses';

export type { AppState, AppAction };

export const initialState: AppState = {
  modelInfo: null,
  collections: [],
  products: [],
  shootTemplates: defaultTemplates,
  activeCollectionId: null,
  activeProductId: null,
  activeVariationId: null,
  prevActiveVariationId: null,
  isLoading: false,
  isFinalizingModel: false,
  loadingMessage: '',
  loadingSubMessage: '',
  error: null,
  isSheetCollapsed: true, // Default to collapsed on mobile
  wardrobe: defaultWardrobe,
  savedModels: [],
  campaignProjects: [], // Initialize empty
  userDefinedProperties: [],
  isAddGarmentModalOpen: false,
  isNewProductModalOpen: false,
  isAddLayerModalOpen: false,
  isChangeTemplateModalOpen: false,
  isChangeModelModalOpen: false,
  isShareModalOpen: false,
  isSaveModelModalOpen: false,
  isSizeGuideModalOpen: false,
  isPoseLibraryOpen: false,
  isFeatureSpotlightViewerOpen: false,
  isDetailSpotlightEditorOpen: false,
  viewingFeatureSpotlight: null,
  sizeGuideItem: null,
  editingGarmentId: null,
  isLibraryDrawerOpen: false,
  isChatOpen: false,
  activePanelTab: 'wardrobe',
  lastReferenceImage: null,
  isFabricRealismActive: false,
  isHumanizeModelActive: false,
  isBrushEditMode: false,
  isBatchGenerating: false,
  batchProgress: { current: 0, total: 0, message: '' },
  aiGarmentDescription: null,
  posePreviews: {},
  // FIX: Add missing properties to initialState
  poseHistoryCache: [],
  isPoseImageLibraryOpen: false,
  viewingPoseId: null,
  activeStudioMode: 'fittingRoom',
  activeWardrobeItemId: null,
  activeFlatLayGarmentId: null,
  flatLayLibrary: [],
  activeFlatLayImagePreview: null,
  featureSpotlightLibrary: {},
  hasSkippedModelCreation: false,
  campaignBrief: {
    objective: 'Fall/Winter 2024 Lookbook',
    prompt: 'A misty forest with tall pine trees and a narrow path',
    lighting: 'Soft, overcast morning light filtering through the trees',
    cameraLens: '85mm f/1.8 (Portrait)',
    framingAndCrop: 'Full-body portrait shot, 2:3 aspect ratio',
  },
  campaignModels: [],
  campaignMediaHistory: [],
  activeCampaignMediaIndex: -1,
  isSelectCampaignModelOpen: false,
  isAssignWardrobeOpen: false,
  activeCampaignModelSlot: null,
  importReport: null,
  shareModalInitialTab: 'share',
  isOutfitStaging: false,
  stagedOutfit: [],
  videoGenerationState: { status: 'IDLE', message: '' },
  hasVeoApiKey: null,
  marketingCopyLibrary: {},
  viewingImageUrl: null,
  isMeasurementsModalOpen: false,
  fitNotes: {},
  fitAnalyses: {},
  isBulkImportModalOpen: false,
  isCampaignDirectorOpen: false,
};

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'START_OVER':
      return {
        ...initialState,
        // Preserve persistent data
        savedModels: state.savedModels,
        wardrobe: state.wardrobe,
        collections: state.collections,
        products: state.products,
        campaignProjects: state.campaignProjects,
        userDefinedProperties: state.userDefinedProperties,
        featureSpotlightLibrary: state.featureSpotlightLibrary,
        marketingCopyLibrary: state.marketingCopyLibrary,
        fitNotes: state.fitNotes,
        poseHistoryCache: state.poseHistoryCache,
        fitAnalyses: state.fitAnalyses,
        flatLayLibrary: state.flatLayLibrary,
        hasVeoApiKey: state.hasVeoApiKey,
      };
    case 'MODEL_ANALYSIS_START':
      return { ...state, isFinalizingModel: true, loadingMessage: action.payload?.message || 'Finalizing model...' };
    case 'MODEL_ANALYSIS_FAILURE':
      return { ...initialState, savedModels: state.savedModels, campaignProjects: state.campaignProjects, error: { message: action.payload.message } };
    case 'MODEL_READY': {
        const defaultCollection: Collection = { 
            id: `col-${Date.now()}`,
            name: 'My First Collection',
            description: 'My first collection of AI-generated product mockups.',
            createdAt: new Date(),
            metadata: { tags: [], archived: false, season: '', theme: '' }
        };

        const modelInfo = action.payload;
        const baseTemplate = defaultTemplates[0];

        const baseVariation: Variation = {
            id: `var-base-${Date.now()}`,
            poseInstruction: "Initial Pose",
            imageUrl: modelInfo.imageUrl,
            backgroundDescription: baseTemplate.backgroundStyle.description,
            lightingStyle: baseTemplate.lightingDirection,
            metadata: {
                generatedAt: new Date(),
                fabricRealismApplied: false,
                humanizeModelApplied: false,
                tags: ['base-model'],
                quality: 'standard',
            }
        };

        const baseProduct: Product = {
            id: `prod-base-${Date.now()}`,
            collectionId: defaultCollection.id,
            shootTemplateId: baseTemplate.id,
            name: 'Base Model',
            modelInfo: modelInfo,
            garments: [],
            variations: [baseVariation],
            metadata: {
                notes: 'This is the base model without any garments.',
                tags: [],
                createdAt: new Date(),
                lastModified: new Date()
            }
        };

        return {
            ...state,
            modelInfo,
            hasSkippedModelCreation: false, // Explicitly set this
            collections: [defaultCollection],
            products: [baseProduct],
            activeCollectionId: defaultCollection.id,
            activeProductId: baseProduct.id,
            activeVariationId: baseVariation.id,
            isFinalizingModel: false,
        };
    }
    case 'UPDATE_HEIGHT_AND_MEASUREMENTS': {
        // This action is now primarily for UI control, like closing the modal.
        // The main data sync is handled by UPDATE_MODEL_MEASUREMENTS.
        if (!state.modelInfo) return state;
        const { height, measurements, recommendedSizes } = action.payload;
        const newModelInfo: ModelInfo = { ...state.modelInfo, height, measurements, recommendedSizes };
        return {
            ...state,
            modelInfo: newModelInfo,
            isMeasurementsModalOpen: false,
        };
    }
    case 'UPDATE_MODEL_MEASUREMENTS': {
        const { modelId, updates } = action.payload;
        if (!modelId) return state;

        const syncModel = (model: ModelInfo | SavedModel) => ({
            ...model,
            measurements: { ...model.measurements, ...updates.measurements },
            recommendedSizes: { ...model.recommendedSizes, ...updates.recommendedSizes },
            bodyShape: updates.bodyShape || model.bodyShape,
        });

        return {
            ...state,
            modelInfo: state.modelInfo?.id === modelId ? syncModel(state.modelInfo) as ModelInfo : state.modelInfo,
            // FIX: Added type assertion to `syncModel` result to ensure it conforms to `SavedModel` type, resolving a type error where the 'name' property was considered missing.
            savedModels: state.savedModels.map(m => m.id === modelId ? syncModel(m) as SavedModel : m),
            products: state.products.map(p => p.modelInfo.id === modelId ? { ...p, modelInfo: syncModel(p.modelInfo) } : p),
        };
    }
    case 'OPERATION_START':
      return { ...state, isLoading: true, loadingMessage: action.payload.message, loadingSubMessage: action.payload.subMessage ?? '' };
    case 'OPERATION_FINISH':
      return { ...state, isLoading: false, isFinalizingModel: false, loadingMessage: '', loadingSubMessage: '' };
    case 'OPERATION_FAILURE':
      return { ...state, isLoading: false, isFinalizingModel: false, error: { message: action.payload.message, onRetry: action.payload.onRetry } };
    case 'CLEAR_ERROR':
      return { ...state, error: null };
    case 'CREATE_COLLECTION':
        const newCollection: Collection = {
            id: `col-${Date.now()}`,
            name: action.payload.name,
            description: action.payload.description,
            createdAt: new Date(),
            metadata: { tags: [], archived: false, season: '', theme: '' }
        };
        return {
            ...state,
            collections: [...state.collections, newCollection],
            activeCollectionId: newCollection.id,
        };
    case 'UPDATE_COLLECTION':
        return {
            ...state,
            collections: state.collections.map(c =>
                c.id === action.payload.collectionId
                    ? { ...c, ...action.payload.updates }
                    : c
            ),
        };
    case 'DELETE_COLLECTION':
        return {
            ...state,
            collections: state.collections.filter(c => c.id !== action.payload.collectionId),
            products: state.products.map(p =>
                p.collectionId === action.payload.collectionId
                    ? { ...p, collectionId: null }
                    : p
            ),
        };
    case 'SET_ACTIVE_COLLECTION':
        return {
            ...state,
            activeCollectionId: action.payload.collectionId,
            activeProductId: null,
            activeVariationId: null,
        };
    case 'CREATE_PRODUCT_SUCCESS':
      return {
        ...state,
        products: [...state.products, action.payload.product],
        activeProductId: action.payload.product.id,
        activeVariationId: action.payload.product.variations[0].id,
        isNewProductModalOpen: false,
      };
    case 'SET_ACTIVE_PRODUCT':
      const newActiveProduct = state.products.find(p => p.id === action.payload.productId);
      const newActiveVariationId = newActiveProduct ? newActiveProduct.variations[newActiveProduct.variations.length - 1]?.id ?? null : null;
      return {
        ...state,
        activeProductId: action.payload.productId,
        activeVariationId: newActiveVariationId,
        activeCollectionId: newActiveProduct ? newActiveProduct.collectionId : state.activeCollectionId,
        isOutfitStaging: false,
      };
    case 'UPDATE_PRODUCT_COLLECTION':
        return {
            ...state,
            products: state.products.map(p =>
                p.id === action.payload.productId
                    ? { ...p, collectionId: action.payload.collectionId }
                    : p
            ),
        };
    case 'UPDATE_PRODUCT_METADATA': {
      const { productId, notes } = action.payload;
      const newProducts = state.products.map(p => {
        if (p.id === productId) {
          return {
            ...p,
            metadata: { ...p.metadata, notes, lastModified: new Date() }
          };
        }
        return p;
      });
      return { ...state, products: newProducts };
    }
    case 'SAVE_LOOK_SUCCESS': {
        const { productId, name } = action.payload;
        const newProducts = state.products.map(p => {
            if (p.id === productId) {
                return { ...p, isSavedLook: true, lookName: name };
            }
            return p;
        });
        return { ...state, products: newProducts };
    }
    case 'APPLY_TEMPLATE_SUCCESS': {
        const { productId, newTemplateId, newVariation } = action.payload;
        const newProducts = state.products.map(p => {
            if (p.id === productId) {
                return {
                    ...p,
                    shootTemplateId: newTemplateId,
                    variations: [...p.variations, newVariation] // Add new variation instead of replacing
                };
            }
            return p;
        });
        return {
            ...state,
            products: newProducts,
            activeVariationId: newVariation.id,
        };
    }
    case 'SET_ACTIVE_VARIATION':
      return { ...state, prevActiveVariationId: state.activeVariationId, activeVariationId: action.payload.variationId };
    case 'CREATE_VARIATION_START':
      return {
        ...state,
        products: state.products.map(p => {
            if (p.id === state.activeProductId) {
                const newVariation: Variation = {
                    id: `temp-${Date.now()}`,
                    poseInstruction: action.payload.poseInstruction,
                    imageUrl: 'placeholder',
                    backgroundDescription: '',
                    lightingStyle: '',
                    metadata: {
                        generatedAt: new Date(),
                        fabricRealismApplied: false,
                        humanizeModelApplied: false,
                        tags: [],
                        quality: 'standard',
                    }
                };
                return {
                    ...p,
                    variations: [...p.variations, newVariation]
                };
            }
            return p;
        })
      };
    case 'CREATE_VARIATION_SUCCESS': {
        const newVariation = action.payload.variation;
        return {
            ...state,
            products: state.products.map(p => {
                if (p.id === state.activeProductId) {
                    // Filter out any temporary placeholder variations that might exist
                    const finalVariations = p.variations.filter(v => v.imageUrl !== 'placeholder');
                    return {
                        ...p,
                        variations: [...finalVariations, newVariation],
                    };
                }
                return p;
            }),
            activeVariationId: newVariation.id,
        };
    }
    case 'CREATE_VARIATION_FAILURE':
        // No state change needed, error is handled separately
        return state;
    case 'DELETE_LAST_VARIATION': {
        let newActiveVariationId = state.activeVariationId;
        const newProducts = state.products.map(p => {
            if (p.id === state.activeProductId && p.variations.length > 1) {
                const updatedVariations = p.variations.slice(0, -1);
                newActiveVariationId = updatedVariations.length > 0 ? updatedVariations[updatedVariations.length - 1].id : null;
                return { ...p, variations: updatedVariations };
            }
            return p;
        });
        return {
            ...state,
            products: newProducts,
            activeVariationId: newActiveVariationId,
            prevActiveVariationId: null, 
        };
    }
    case 'APPLY_BRUSH_EDIT_SUCCESS': {
        const { poseInstruction, imageUrl } = action.payload;
        const activeVar = state.products.find(p => p.id === state.activeProductId)?.variations.find(v => v.id === state.activeVariationId);
        if (!activeVar) return state;

        const newVariation: Variation = {
            id: `var-${Date.now()}`,
            poseInstruction,
            imageUrl,
            backgroundDescription: activeVar.backgroundDescription,
            lightingStyle: activeVar.lightingStyle,
            metadata: {
                ...activeVar.metadata,
                generatedAt: new Date(),
                tags: ['edited'],
            },
        };
        const newProducts = state.products.map(p => {
            if (p.id === state.activeProductId) {
                return {
                    ...p,
                    variations: [...p.variations, newVariation]
                };
            }
            return p;
        });
        return {
            ...state,
            products: newProducts,
            activeVariationId: newVariation.id,
            isBrushEditMode: false
        };
    }
    case 'TOGGLE_REALISM': {
        if (action.payload.type === 'fabric') {
            return { ...state, isFabricRealismActive: action.payload.willBeActive };
        }
        if (action.payload.type === 'humanize') {
            return { ...state, isHumanizeModelActive: action.payload.willBeActive };
        }
        return state;
    }
    case 'SET_REALISM_FROM_TEMPLATE': {
      return {
        ...state,
        isFabricRealismActive: action.payload.fabric,
        isHumanizeModelActive: action.payload.humanize,
      };
    }
    case 'UPDATE_VARIATION_IMAGE': {
      const { variationId, imageUrl, metadata } = action.payload;
      return {
        ...state,
        products: state.products.map(product => ({
          ...product,
          variations: product.variations.map(variation =>
            variation.id === variationId ? { ...variation, imageUrl, metadata: { ...variation.metadata, ...metadata } } : variation
          )
        }))
      };
    }
    case 'TOGGLE_SHEET':
      return { ...state, isSheetCollapsed: !state.isSheetCollapsed };
    case 'SET_ACTIVE_PANEL_TAB':
      return { ...state, activePanelTab: action.payload };
    case 'ADD_GARMENT_TO_WARDROBE': {
        const { item, groupWithId } = action.payload;
        
        let newWardrobe = [...state.wardrobe];
        const newItem = { ...item }; // create a mutable copy

        if (groupWithId && groupWithId !== 'none') {
            const targetItem = newWardrobe.find(w => w.id === groupWithId);
            if (targetItem) {
                const groupId = targetItem.styleGroupId || targetItem.id;
                newItem.styleGroupId = groupId;
                if (!targetItem.styleGroupId) {
                    newWardrobe = newWardrobe.map(w => w.id === groupWithId ? { ...w, styleGroupId: groupId } : w);
                }
            }
        } else if (groupWithId === 'none') {
            delete newItem.styleGroupId;
        }

        const existingIndex = newWardrobe.findIndex(w => w.id === newItem.id);
        if (existingIndex > -1) {
            newWardrobe[existingIndex] = newItem;
        } else {
            newWardrobe.unshift(newItem);
        }
        return { ...state, wardrobe: newWardrobe };
    }
    case 'ADD_BULK_GARMENTS_TO_WARDROBE':
      return { ...state, wardrobe: [...action.payload, ...state.wardrobe] };
    case 'DELETE_GARMENT': {
        const { garmentId } = action.payload;
        return {
            ...state,
            // Remove from wardrobe
            wardrobe: state.wardrobe.filter(g => g.id !== garmentId),

            // Remove from products
            products: state.products.map(p => ({
                ...p,
                garments: p.garments.filter(g => g.garmentId !== garmentId)
            })),

            // Remove from flat lays
            flatLayLibrary: state.flatLayLibrary.filter(fl => fl.garmentId !== garmentId),

            // Remove from feature spotlights
            featureSpotlightLibrary: Object.fromEntries(
                Object.entries(state.featureSpotlightLibrary).filter(([id]) => id !== garmentId)
            ),

            // Remove from campaign outfits
            campaignModels: state.campaignModels.map(cm => ({
                ...cm,
                outfit: cm.outfit.filter(g => g.garmentId !== garmentId)
            })),
            
            // Remove from staged outfit
            stagedOutfit: state.stagedOutfit.filter(g => g.garmentId !== garmentId),
            
            // Set active item to null if it was the deleted one
            activeWardrobeItemId: state.activeWardrobeItemId === garmentId ? null : state.activeWardrobeItemId,
            activeFlatLayGarmentId: state.activeFlatLayGarmentId === garmentId ? null : state.activeFlatLayGarmentId,
        };
    }
    case 'EDIT_GARMENT':
        return { ...state, editingGarmentId: action.payload, isAddGarmentModalOpen: true };
    case 'SAVE_NEW_MODEL': {
        const newModel = action.payload;
        const existingIndex = state.savedModels.findIndex(m => m.id === newModel.id);
        let updatedModels;
        if (existingIndex > -1) {
            // Update existing model
            updatedModels = [...state.savedModels];
            updatedModels[existingIndex] = newModel;
        } else {
            // Add new model
            updatedModels = [...state.savedModels, newModel];
        }
        return { ...state, savedModels: updatedModels, isSaveModelModalOpen: false };
    }
    case 'LOAD_SAVED_MODEL': {
        const modelToLoad = action.payload;
        // The `savedModels` list is now updated via UPDATE_MODEL_MEASUREMENTS before this action is called.
        // This action's responsibility is purely to reset the session state.

        const newDefaultCollection: Collection = { 
            id: `col-${Date.now()}`,
            name: 'My First Collection',
            description: 'A new collection for this session.',
            createdAt: new Date(),
            metadata: { tags: [], archived: false, season: '', theme: '' }
        };

        const baseTemplate = state.shootTemplates[0];

        const baseVariation: Variation = {
            id: `var-base-${Date.now()}`,
            poseInstruction: "Initial Pose",
            imageUrl: modelToLoad.imageUrl,
            backgroundDescription: baseTemplate.backgroundStyle.description,
            lightingStyle: baseTemplate.lightingDirection,
            metadata: {
                generatedAt: new Date(),
                fabricRealismApplied: false,
                humanizeModelApplied: false,
                tags: ['base-model'],
                quality: 'standard',
            }
        };

        const baseProduct: Product = {
            id: `prod-base-${Date.now()}`,
            collectionId: newDefaultCollection.id,
            shootTemplateId: baseTemplate.id,
            name: 'Base Model',
            modelInfo: modelToLoad,
            garments: [],
            variations: [baseVariation],
            metadata: {
                notes: 'This is the base model without any garments.',
                tags: [],
                createdAt: new Date(),
                lastModified: new Date()
            }
        };

        return {
            ...initialState,
            // Preserve persistent data across sessions
            savedModels: state.savedModels, // Use the already-synced list
            wardrobe: state.wardrobe,
            campaignProjects: state.campaignProjects,
            userDefinedProperties: state.userDefinedProperties,
            flatLayLibrary: state.flatLayLibrary,
            featureSpotlightLibrary: state.featureSpotlightLibrary,
            marketingCopyLibrary: state.marketingCopyLibrary,
            shootTemplates: state.shootTemplates,
            fitNotes: state.fitNotes,
            poseHistoryCache: state.poseHistoryCache,
            fitAnalyses: state.fitAnalyses,
            
            // Reset session state with new model
            modelInfo: modelToLoad,
            hasSkippedModelCreation: false,
            collections: [newDefaultCollection],
            products: [baseProduct],
            activeCollectionId: newDefaultCollection.id,
            activeProductId: baseProduct.id,
            activeVariationId: baseVariation.id,
        };
    }
    case 'DELETE_SAVED_MODEL':
      const filteredModels = state.savedModels.filter(m => m.id !== action.payload);
      return { ...state, savedModels: filteredModels };
    case 'IMPORT_MODELS':
      const importedModelIds = new Set(state.savedModels.map(m => m.id));
      const uniqueNewModels = action.payload.filter(m => !importedModelIds.has(m.id));
      const allModels = [...state.savedModels, ...uniqueNewModels];
      return { ...state, savedModels: allModels };
    case 'ADD_USER_DEFINED_PROPERTY':
      return { ...state, userDefinedProperties: [...state.userDefinedProperties, action.payload] };
    case 'SET_LAST_REFERENCE_IMAGE':
      return { ...state, lastReferenceImage: action.payload };
    case 'TOGGLE_MODAL': {
      const { modal } = action.payload;
      switch (modal) {
        case 'share': {
            const { isOpen, initialTab } = action.payload;
            return { 
                ...state, 
                isShareModalOpen: isOpen,
                shareModalInitialTab: isOpen ? (initialTab || 'share') : 'share' 
            };
        }
        case 'addGarment':
          return { ...state, isAddGarmentModalOpen: action.payload.isOpen, editingGarmentId: action.payload.isOpen ? state.editingGarmentId : null };
        case 'newProduct':
          return { ...state, isNewProductModalOpen: action.payload.isOpen };
        case 'addLayer':
          return { ...state, isAddLayerModalOpen: action.payload.isOpen };
        case 'changeTemplate':
          return { ...state, isChangeTemplateModalOpen: action.payload.isOpen };
        case 'changeModel':
          return { ...state, isChangeModelModalOpen: action.payload.isOpen };
        case 'saveModel':
          return { ...state, isSaveModelModalOpen: action.payload.isOpen };
        case 'brushEdit':
          return { ...state, isBrushEditMode: action.payload.isOpen };
        case 'detailSpotlight':
            return { ...state, isDetailSpotlightEditorOpen: action.payload.isOpen };
        case 'chat':
          return { ...state, isChatOpen: action.payload.isOpen };
        case 'sizeGuide':
          return { ...state, isSizeGuideModalOpen: action.payload.isOpen, sizeGuideItem: action.payload.item ?? null };
        case 'poseLibrary':
          return { ...state, isPoseLibraryOpen: action.payload.isOpen };
        case 'poseImageLibrary':
          return { ...state, isPoseImageLibraryOpen: action.payload.isOpen, viewingPoseId: action.payload.poseId ?? null };
        case 'libraryDrawer':
            return { ...state, isLibraryDrawerOpen: action.payload.isOpen };
        case 'selectCampaignModel':
            return { ...state, isSelectCampaignModelOpen: action.payload.isOpen, activeCampaignModelSlot: action.payload.slotId ?? null };
        case 'assignWardrobe':
            return { ...state, isAssignWardrobeOpen: action.payload.isOpen, activeCampaignModelSlot: action.payload.slotId ?? null };
        case 'measurements':
            return { ...state, isMeasurementsModalOpen: action.payload.isOpen };
        case 'bulkImport':
            return { ...state, isBulkImportModalOpen: action.payload.isOpen };
        case 'campaignDirector':
            return { ...state, isCampaignDirectorOpen: action.payload.isOpen };
        default:
          return state;
      }
    }
    case 'CLOSE_ALL_MODALS':
      return {
        ...state,
        isAddGarmentModalOpen: false,
        isNewProductModalOpen: false,
        isAddLayerModalOpen: false,
        isChangeTemplateModalOpen: false,
        isChangeModelModalOpen: false,
        isShareModalOpen: false,
        isSaveModelModalOpen: false,
        isSizeGuideModalOpen: false,
        isPoseLibraryOpen: false,
        isLibraryDrawerOpen: false,
        isBrushEditMode: false,
        isDetailSpotlightEditorOpen: false,
        isChatOpen: false,
        isSelectCampaignModelOpen: false,
        isAssignWardrobeOpen: false,
        isFeatureSpotlightViewerOpen: false,
        isMeasurementsModalOpen: false,
        isBulkImportModalOpen: false,
        isCampaignDirectorOpen: false,
        viewingFeatureSpotlight: null,
        editingGarmentId: null, // Ensure we clear editing state
      };
    case 'BATCH_GENERATE_START':
        return {
            ...state,
            isBatchGenerating: true,
            isLoading: true,
            loadingMessage: '',
            batchProgress: { current: 0, total: action.payload.total, message: action.payload.message },
        };
    case 'BATCH_GENERATE_PROGRESS':
        return {
            ...state,
            batchProgress: { ...state.batchProgress, current: action.payload.current, message: action.payload.message },
        };
    case 'CREATE_PRODUCT_WITH_BATCH_SUCCESS':
        return {
            ...state,
            products: [...state.products, action.payload.product],
        };
    case 'BATCH_GENERATE_FINISH':
        return {
            ...state,
            isBatchGenerating: false,
            isLoading: false,
            activeProductId: state.products.length > 0 ? state.products[state.products.length - 1].id : null,
            activeVariationId: state.products.length > 0 ? state.products[state.products.length - 1].variations[0].id : null,
            isNewProductModalOpen: false,
        };
    case 'START_AI_GARMENT_GENERATION':
        return {
            ...state,
            aiGarmentDescription: action.payload,
            isNewProductModalOpen: true,
            activePanelTab: 'wardrobe',
        };
    case 'CLEAR_AI_GARMENT_GENERATION':
        return { ...state, aiGarmentDescription: null };
    case 'GO_TO_LOOKBOOK':
        return {
            ...state,
            activeStudioMode: 'wardrobe',
            activeWardrobeItemId: null,
        };
    // --- Pose Previews ---
    case 'POSE_PREVIEW_START':
      return {
        ...state,
        posePreviews: {
          ...state.posePreviews,
          [action.payload.poseId]: { status: 'loading' }
        }
      };
    case 'POSE_PREVIEW_SUCCESS':
      return {
        ...state,
        posePreviews: {
          ...state.posePreviews,
          [action.payload.poseId]: { status: 'success', imageUrl: action.payload.imageUrl }
        }
      };
    case 'POSE_PREVIEW_FAILURE':
      return {
        ...state,
        posePreviews: {
          ...state.posePreviews,
          [action.payload.poseId]: { status: 'error' }
        }
      };
    case 'REVERT_POSE_PREVIEW': {
      const { poseId } = action.payload;
      const newPreviews = { ...state.posePreviews };
      delete newPreviews[poseId];

      const activeProduct = state.products.find(p => p.id === state.activeProductId);
      let newPoseHistoryCache = state.poseHistoryCache;

      if (activeProduct && activeProduct.modelInfo?.id) {
        const garmentIds = activeProduct.garments.map(g => g.garmentId).sort().join(',');
        const signature = `model:${activeProduct.modelInfo.id};garments:${garmentIds};pose:${poseId}`;
        newPoseHistoryCache = state.poseHistoryCache.filter(item => item.signature !== signature);
      }
      
      return { 
          ...state, 
          posePreviews: newPreviews,
          poseHistoryCache: newPoseHistoryCache,
      };
    }
    case 'CLEAR_ALL_POSE_PREVIEWS': {
        const activeProduct = state.products.find(p => p.id === state.activeProductId);
        let newPoseHistoryCache = state.poseHistoryCache;

        if (activeProduct && activeProduct.modelInfo?.id) {
            const garmentIds = activeProduct.garments.map(g => g.garmentId).sort().join(',');
            // Create a set of signatures for all previews currently loaded in the session
            const signaturesToClear = new Set(
                Object.keys(state.posePreviews).map(poseId => 
                    `model:${activeProduct.modelInfo!.id};garments:${garmentIds};pose:${poseId}`
                )
            );
            // Filter the persistent cache, removing any items whose signature matches
            newPoseHistoryCache = state.poseHistoryCache.filter(item => !signaturesToClear.has(item.signature));
        }

        return { 
            ...state, 
            posePreviews: {}, // Clear the session previews
            poseHistoryCache: newPoseHistoryCache, // Set the updated persistent cache
        };
    }
    case 'SAVE_POSE_TO_HISTORY': {
        const existingIndex = state.poseHistoryCache.findIndex(item => item.signature === action.payload.signature);
        if (existingIndex > -1) {
            const newCache = [...state.poseHistoryCache];
            newCache[existingIndex] = action.payload;
            return { ...state, poseHistoryCache: newCache };
        }
        return { ...state, poseHistoryCache: [...state.poseHistoryCache, action.payload] };
    }
    case 'SET_POSE_HISTORY_CACHE':
        return { ...state, poseHistoryCache: action.payload };
    // --- Product & Wardrobe Studio ---
    case 'SET_STUDIO_MODE': {
      const newMode = action.payload;
      const oldMode = state.activeStudioMode;

      if (newMode === oldMode) return state;

      let nextState: Partial<AppState> = { activeStudioMode: newMode };

      // --- State cleanup based on the mode we are LEAVING ---
      if (oldMode === 'productStudio') {
        nextState.activeFlatLayGarmentId = null;
        nextState.activeFlatLayImagePreview = null;
      }
      
      // --- General state cleanup based on the mode we are ENTERING ---
      if (newMode !== 'wardrobe') {
        nextState.activeWardrobeItemId = null;
      }

      // --- State initialization for the mode we are ENTERING ---
      if (newMode === 'campaignStudio' && state.campaignModels.length === 0) {
        const activeProduct = state.products.find(p => p.id === state.activeProductId);
        const savedModel = state.savedModels.find(m => m.imageUrl === state.modelInfo?.imageUrl);
        const initialModel: CampaignModel = {
            slotId: `model-${Date.now()}`,
            modelId: savedModel?.id ?? null,
            outfit: activeProduct ? activeProduct.garments : [],
            poseInstruction: 'Walking down a path, looking thoughtfully to the side.',
        };
        nextState = {...nextState, campaignModels: [initialModel], campaignMediaHistory: [], activeCampaignMediaIndex: -1 };
      }
      
      return { ...state, ...nextState };
    }
    case 'SET_ACTIVE_WARDROBE_ITEM':
        return { ...state, activeWardrobeItemId: action.payload };
    case 'SET_ACTIVE_FLAT_LAY_GARMENT':
        // When selecting a new garment to edit, reset the canvas preview.
        return { ...state, activeFlatLayGarmentId: action.payload, activeFlatLayImagePreview: null };
    case 'GENERATE_FLAT_LAY_SUCCESS':
      return {
        ...state,
        flatLayLibrary: [action.payload, ...state.flatLayLibrary],
        activeFlatLayImagePreview: action.payload.imageUrl,
      };
    case 'SET_FLAT_LAY_PREVIEW':
      return { ...state, activeFlatLayImagePreview: action.payload };
    case 'GENERATE_FEATURE_SPOTLIGHT_SUCCESS': {
        const { garmentId, features } = action.payload;
        return {
            ...state,
            featureSpotlightLibrary: {
                ...state.featureSpotlightLibrary,
                [garmentId]: features,
            },
        };
    }
    case 'ADD_DETAIL_SPOTLIGHT_SUCCESS': {
        const { garmentId, feature } = action.payload;
        const existingFeatures = state.featureSpotlightLibrary[garmentId] || [];
        return {
            ...state,
            featureSpotlightLibrary: {
                ...state.featureSpotlightLibrary,
                [garmentId]: [...existingFeatures, feature],
            },
        };
    }
    case 'VIEW_FEATURE_SPOTLIGHT': {
        return {
            ...state,
            isFeatureSpotlightViewerOpen: !!action.payload,
            viewingFeatureSpotlight: action.payload,
        };
    }
    // New Actions for UX flow
    case 'ENTER_STUDIO_MODE_DIRECTLY': {
        const defaultCollection: Collection = state.collections.find(c => c.name === 'My First Collection') || { 
            id: `col-${Date.now()}`,
            name: 'My First Collection',
            description: 'My first collection of AI-generated product mockups.',
            createdAt: new Date(),
            metadata: { tags: [], archived: false, season: '', theme: '' }
        };
        const collections = state.collections.length > 0 ? state.collections : [defaultCollection];

        return {
            ...state,
            hasSkippedModelCreation: true,
            activeStudioMode: 'productStudio',
            collections,
            activeCollectionId: collections[0].id,
        };
    }
    case 'RESET_TO_MODEL_CREATION':
        return {
            ...state,
            hasSkippedModelCreation: false,
            modelInfo: null,
        }
    case 'CHANGE_ACTIVE_MODEL_SUCCESS': {
        const { newProduct } = action.payload;
        return {
            ...state,
            modelInfo: newProduct.modelInfo,
            products: [...state.products, newProduct],
            activeProductId: newProduct.id,
            activeVariationId: newProduct.variations[0].id,
            isLoading: false,
            // Clear previews as they are for the old model/outfit combo
            posePreviews: {},
        };
    }
    case 'SWITCH_BASE_MODEL': {
        const newModel = action.payload;
        let baseProductExists = false;
        const newProducts = state.products.map(p => {
            if (p.garments.length === 0) {
                baseProductExists = true;
                return {
                    ...p,
                    modelInfo: newModel,
                    variations: [{
                        ...p.variations[0],
                        id: `var-base-${Date.now()}`,
                        imageUrl: newModel.imageUrl,
                    }],
                };
            }
            return p;
        });

        if (!baseProductExists) {
             return { ...state, modelInfo: newModel };
        }

        const baseProduct = newProducts.find(p => p.garments.length === 0);

        return {
            ...state,
            modelInfo: newModel,
            products: newProducts,
            activeProductId: baseProduct?.id || null,
            activeVariationId: baseProduct?.variations[0].id || null,
        };
    }
    case 'UPDATE_CAMPAIGN_BRIEF':
        return {
            ...state,
            campaignBrief: { ...state.campaignBrief, ...action.payload }
        };
    case 'ADD_CAMPAIGN_MODEL_SLOT': {
        const newSlot: CampaignModel = {
            slotId: `model-${Date.now()}`,
            modelId: null,
            outfit: [],
            poseInstruction: `Interacting with other models.`,
        };
        return { ...state, campaignModels: [...state.campaignModels, newSlot] };
    }
    case 'REMOVE_CAMPAIGN_MODEL_SLOT':
        return { ...state, campaignModels: state.campaignModels.filter(m => m.slotId !== action.payload.slotId) };
    case 'UPDATE_CAMPAIGN_MODEL_POSE': {
        const { slotId, pose } = action.payload;
        return {
            ...state,
            campaignModels: state.campaignModels.map(m =>
                m.slotId === slotId ? { ...m, poseInstruction: pose } : m
            )
        };
    }
    case 'UPDATE_CAMPAIGN_MODEL_POSES': {
        const { model1Pose, model2Pose } = action.payload;
        if (state.campaignModels.length < 2) return state; // Safety check
        const model1Id = state.campaignModels[0].slotId;
        const model2Id = state.campaignModels[1].slotId;

        return {
            ...state,
            campaignModels: state.campaignModels.map(m => {
                if (m.slotId === model1Id) return { ...m, poseInstruction: model1Pose };
                if (m.slotId === model2Id) return { ...m, poseInstruction: model2Pose };
                return m;
            })
        };
    }
    case 'ASSIGN_MODEL_TO_CAMPAIGN_SLOT': {
        const { slotId, modelId } = action.payload;
        return {
            ...state,
            campaignModels: state.campaignModels.map(m =>
                m.slotId === slotId ? { ...m, modelId } : m
            ),
            isSelectCampaignModelOpen: false,
        };
    }
    case 'ASSIGN_OUTFIT_TO_CAMPAIGN_SLOT': {
        const { slotId, outfit } = action.payload;
        return {
            ...state,
            campaignModels: state.campaignModels.map(m =>
                m.slotId === slotId ? { ...m, outfit } : m
            ),
            isAssignWardrobeOpen: false,
        };
    }
    case 'UPDATE_CAMPAIGN_GARMENT_SIZE': {
        const { slotId, garmentIndex, newSize } = action.payload;
        return {
            ...state,
            campaignModels: state.campaignModels.map(model => {
                if (model.slotId === slotId) {
                    const newOutfit = model.outfit.map((garment, index) => {
                        if (index === garmentIndex) {
                            return { ...garment, size: newSize };
                        }
                        return garment;
                    });
                    return { ...model, outfit: newOutfit };
                }
                return model;
            })
        };
    }
    case 'SET_ACTIVE_CAMPAIGN_MEDIA_INDEX':
        return {
            ...state,
            activeCampaignMediaIndex: action.payload
        };
    case 'CAMPAIGN_GENERATION_START':
        return {
            ...state,
            isLoading: true,
            loadingMessage: 'Generating campaign scene...',
            loadingSubMessage: 'This may take a moment.',
            error: null,
        };
    case 'CAMPAIGN_GENERATION_SUCCESS': {
        const newHistory = [...state.campaignMediaHistory, action.payload];
        return {
            ...state,
            isLoading: false,
            loadingMessage: '',
            campaignMediaHistory: newHistory,
            activeCampaignMediaIndex: newHistory.length - 1,
        };
    }
    case 'CAMPAIGN_GENERATION_FAILURE':
        return {
            ...state,
            isLoading: false,
            loadingMessage: '',
            error: { message: action.payload },
        };
    case 'SET_VIDEO_GENERATION_STATE':
        return { ...state, videoGenerationState: action.payload };
    case 'SET_HAS_VEO_API_KEY':
        return { ...state, hasVeoApiKey: action.payload };
    case 'LOAD_APP_DATA': {
        return {
            ...state,
            savedModels: action.payload.savedModels || state.savedModels,
            wardrobe: action.payload.wardrobe || state.wardrobe,
            collections: action.payload.collections || state.collections,
            products: action.payload.products || state.products,
            campaignProjects: action.payload.campaignProjects || state.campaignProjects,
            userDefinedProperties: action.payload.userDefinedProperties || state.userDefinedProperties,
            featureSpotlightLibrary: action.payload.featureSpotlightLibrary || state.featureSpotlightLibrary,
            marketingCopyLibrary: action.payload.marketingCopyLibrary || state.marketingCopyLibrary,
            fitNotes: action.payload.fitNotes || state.fitNotes,
            poseHistoryCache: action.payload.poseHistoryCache || state.poseHistoryCache,
            fitAnalyses: action.payload.fitAnalyses || state.fitAnalyses,
        };
    }
    case 'IMPORT_DATA': {
        const { data, strategy } = action.payload;
        // FIX: Add poseHistoryCache and fitAnalyses to report initialization
        const report: ImportReport = {
            models: { added: 0, skipped: 0, replaced: 0 },
            wardrobe: { added: 0, skipped: 0, replaced: 0 },
            collections: { added: 0, skipped: 0, replaced: 0 },
            products: { added: 0, skipped: 0, replaced: 0 },
            campaigns: { added: 0, skipped: 0, replaced: 0 },
            userDefinedProperties: { added: 0, skipped: 0, replaced: 0 },
            featureSpotlightLibrary: { added: 0 },
            marketingCopyLibrary: { added: 0 },
            fitNotes: { added: 0 },
            poseHistoryCache: { added: 0 },
            fitAnalyses: { added: 0 },
        };

        // FIX: Add poseHistoryCache and fitAnalyses to the Omit type to prevent type errors on .replaced and .skipped
        const processItems = <T extends { id: string }>(
            existingItems: T[],
            newItems: T[] | undefined,
            reportCategory: keyof Omit<ImportReport, 'featureSpotlightLibrary' | 'marketingCopyLibrary' | 'fitNotes' | 'poseHistoryCache' | 'fitAnalyses'>
        ): T[] => {
            if (!newItems) return existingItems;

            let finalItems = [...existingItems];
            const existingIds = new Set(finalItems.map(item => item.id));

            for (const newItem of newItems) {
                if (existingIds.has(newItem.id)) {
                    if (strategy === 'overwrite') {
                        finalItems = finalItems.map(item => item.id === newItem.id ? newItem : item);
                        // FIX: Cast reportCategory to access properties safely
                        (report[reportCategory] as { replaced: number }).replaced++;
                    } else { // merge
                        (report[reportCategory] as { skipped: number }).skipped++;
                    }
                } else {
                    finalItems.push(newItem);
                    (report[reportCategory] as { added: number }).added++;
                    existingIds.add(newItem.id);
                }
            }
            return finalItems;
        };
        
        const replaceAllProcess = <T extends { id: string }>(
            newItems: T[] | undefined,
            reportCategory: keyof Omit<ImportReport, 'featureSpotlightLibrary' | 'marketingCopyLibrary' | 'fitNotes' | 'poseHistoryCache' | 'fitAnalyses'>
        ): T[] => {
             if (!newItems) return [];
             (report[reportCategory] as { added: number }).added = newItems.length;
             return newItems;
        }

        if (strategy === 'replaceAll') {
            const newFeatureSpotlightLibrary = data.content.featureSpotlightLibrary || {};
            report.featureSpotlightLibrary.added = Object.values(newFeatureSpotlightLibrary).reduce((acc, shots) => acc + shots.length, 0);
            
            const newMarketingCopyLibrary = data.content.marketingCopyLibrary || {};
            report.marketingCopyLibrary.added = Object.keys(newMarketingCopyLibrary).length;
            
            const newFitNotes = data.content.fitNotes || {};
            report.fitNotes.added = Object.keys(newFitNotes).length;

            const newPoseHistoryCache = data.content.poseHistoryCache || [];
            report.poseHistoryCache.added = newPoseHistoryCache.length;
            
            const newFitAnalyses = data.content.fitAnalyses || {};
            report.fitAnalyses.added = Object.keys(newFitAnalyses).length;

            return {
                ...state,
                savedModels: replaceAllProcess(data.content.savedModels, 'models'),
                wardrobe: replaceAllProcess(data.content.wardrobe, 'wardrobe'),
                collections: replaceAllProcess(data.content.collections, 'collections'),
                products: replaceAllProcess(data.content.products, 'products'),
                campaignProjects: replaceAllProcess(data.content.campaignProjects, 'campaigns'),
                userDefinedProperties: replaceAllProcess(data.content.userDefinedProperties, 'userDefinedProperties'),
                featureSpotlightLibrary: newFeatureSpotlightLibrary,
                marketingCopyLibrary: newMarketingCopyLibrary,
                fitNotes: newFitNotes,
                poseHistoryCache: newPoseHistoryCache,
                fitAnalyses: newFitAnalyses,
                importReport: report,
            };
        }
        
        // Merge/Overwrite for dictionaries
        const mergeDict = (existingDict: any, newDict: any, reportCategory: 'featureSpotlightLibrary' | 'marketingCopyLibrary' | 'fitNotes' | 'fitAnalyses') => {
            if (!newDict) return existingDict;
            const finalDict = { ...existingDict };
            for (const [key, value] of Object.entries(newDict)) {
                if (strategy === 'overwrite' || !finalDict[key]) {
                    if (!finalDict[key]) (report as any)[reportCategory].added++;
                    finalDict[key] = value;
                }
            }
            return finalDict;
        };

        let finalPoseHistoryCache = [...state.poseHistoryCache];
        if (data.content.poseHistoryCache) {
            const existingSignatures = new Set(finalPoseHistoryCache.map(i => i.signature));
            for (const newItem of data.content.poseHistoryCache) {
                if (existingSignatures.has(newItem.signature)) {
                    if (strategy === 'overwrite') {
                        finalPoseHistoryCache = finalPoseHistoryCache.map(i => i.signature === newItem.signature ? newItem : i);
                    }
                } else {
                    finalPoseHistoryCache.push(newItem);
                    report.poseHistoryCache.added++;
                    existingSignatures.add(newItem.signature);
                }
            }
        }

        return {
            ...state,
            savedModels: processItems(state.savedModels, data.content.savedModels, 'models'),
            wardrobe: processItems(state.wardrobe, data.content.wardrobe, 'wardrobe'),
            collections: processItems(state.collections, data.content.collections, 'collections'),
            products: processItems(state.products, data.content.products, 'products'),
            campaignProjects: processItems(state.campaignProjects, data.content.campaignProjects, 'campaigns'),
            userDefinedProperties: processItems(state.userDefinedProperties, data.content.userDefinedProperties, 'userDefinedProperties'),
            featureSpotlightLibrary: mergeDict(state.featureSpotlightLibrary, data.content.featureSpotlightLibrary, 'featureSpotlightLibrary'),
            marketingCopyLibrary: mergeDict(state.marketingCopyLibrary, data.content.marketingCopyLibrary, 'marketingCopyLibrary'),
            fitNotes: mergeDict(state.fitNotes, data.content.fitNotes, 'fitNotes'),
            poseHistoryCache: finalPoseHistoryCache,
            fitAnalyses: mergeDict(state.fitAnalyses, data.content.fitAnalyses, 'fitAnalyses'),
            importReport: report,
        };
    }
    case 'CLEAR_IMPORT_REPORT':
        return { ...state, importReport: null };
    // --- Outfit Staging ---
    case 'ENTER_OUTFIT_STAGING_MODE': {
      const product = state.products.find(p => p.id === state.activeProductId);
      return {
        ...state,
        isOutfitStaging: true,
        stagedOutfit: product ? [...product.garments] : [],
      };
    }
    case 'EXIT_OUTFIT_STAGING_MODE':
      return { ...state, isOutfitStaging: false, stagedOutfit: [] };
    case 'UPDATE_STAGED_OUTFIT':
      return { ...state, stagedOutfit: action.payload };
    case 'CREATE_LOOK_SUCCESS':
      return {
          ...state,
          products: [...state.products, action.payload.product],
          activeProductId: action.payload.product.id,
          activeVariationId: action.payload.product.variations[0].id,
          isOutfitStaging: false,
          stagedOutfit: [],
      };
    // --- Marketing Kit ---
    case 'GENERATE_MARKETING_COPY_START':
      return { ...state, marketingCopyLibrary: { ...state.marketingCopyLibrary, [action.payload.garmentId]: { data: null, isLoading: true, error: null } } };
    case 'GENERATE_MARKETING_COPY_SUCCESS':
      return { ...state, marketingCopyLibrary: { ...state.marketingCopyLibrary, [action.payload.garmentId]: { data: action.payload.copy, isLoading: false, error: null } } };
    case 'GENERATE_MARKETING_COPY_FAILURE':
      return { ...state, marketingCopyLibrary: { ...state.marketingCopyLibrary, [action.payload.garmentId]: { data: null, isLoading: false, error: action.payload.error } } };
    case 'REGENERATE_VISUAL_FEATURE_START': {
      const { garmentId, featureId } = action.payload;
      const copyState = state.marketingCopyLibrary[garmentId];
      if (!copyState || !copyState.data) return state;
      const newFeatures = copyState.data.features.map(f => f.id === featureId ? { ...f, isGenerating: true } : f);
      return { ...state, marketingCopyLibrary: { ...state.marketingCopyLibrary, [garmentId]: { ...copyState, data: { ...copyState.data, features: newFeatures } } } };
    }
    case 'REGENERATE_VISUAL_FEATURE_SUCCESS': {
      const { garmentId, featureId, imageUrl } = action.payload;
      const copyState = state.marketingCopyLibrary[garmentId];
      if (!copyState || !copyState.data) return state;
      const newFeatures = copyState.data.features.map(f => f.id === featureId ? { ...f, isGenerating: false, imageUrl } : f);
      return { ...state, marketingCopyLibrary: { ...state.marketingCopyLibrary, [garmentId]: { ...copyState, data: { ...copyState.data, features: newFeatures } } } };
    }
    case 'REGENERATE_VISUAL_FEATURE_FAILURE': {
        const { garmentId, featureId } = action.payload;
        const copyState = state.marketingCopyLibrary[garmentId];
        if (!copyState || !copyState.data) return state;
        const newFeatures = copyState.data.features.map(f => f.id === featureId ? { ...f, isGenerating: false } : f);
        return { ...state, marketingCopyLibrary: { ...state.marketingCopyLibrary, [garmentId]: { ...copyState, data: { ...copyState.data, features: newFeatures } } } };
    }
    case 'SET_VIEWING_IMAGE':
      return { ...state, viewingImageUrl: action.payload };
    case 'SAVE_FIT_NOTE': {
        const { key, description } = action.payload;
        return {
            ...state,
            fitNotes: {
                ...state.fitNotes,
                [key]: { customFitDescription: description },
            },
        };
    }
    case 'SAVE_AI_FIT_ANALYSIS': {
        const { key, analysis } = action.payload;
        return {
            ...state,
            fitAnalyses: {
                ...state.fitAnalyses,
                [key]: analysis,
            },
        };
    }
    case 'DELETE_MODEL_MEASUREMENT': {
        if (!state.modelInfo) return state;

        const { measurementKey } = action.payload;

        // Create new measurements object without the key
        const newMeasurements = { ...state.modelInfo.measurements };
        delete (newMeasurements as any)[measurementKey];
        
        // Create the updated model info
        const newModelInfo = {
            ...state.modelInfo,
            measurements: newMeasurements,
        };

        // Update the model info in the main state and in any product that uses it
        return {
            ...state,
            modelInfo: newModelInfo,
            products: state.products.map(p => {
                if (p.modelInfo.id === state.modelInfo?.id) {
                    return { ...p, modelInfo: newModelInfo };
                }
                return p;
            }),
            // Also update the saved model if it exists
            savedModels: state.savedModels.map(sm => {
                if (sm.id === state.modelInfo?.id) {
                    return { ...sm, ...newModelInfo };
                }
                return sm;
            })
        };
    }
    case 'UPDATE_GARMENT_MEASUREMENT_MAP': {
        const { garmentId, garmentDimension, canonicalDimension } = action.payload;
        
        const newWardrobe = state.wardrobe.map(item => {
            if (item.id === garmentId) {
                const newMap = { ...(item.measurementSynonymMap || {}) };
                if (canonicalDimension === 'auto' || !canonicalDimension) {
                    delete newMap[garmentDimension];
                } else {
                    newMap[garmentDimension] = canonicalDimension;
                }
                return { ...item, measurementSynonymMap: newMap };
            }
            return item;
        });

        let newSizeGuideItem = state.sizeGuideItem;
        if (state.sizeGuideItem && state.sizeGuideItem.id === garmentId) {
            newSizeGuideItem = newWardrobe.find(item => item.id === garmentId) || state.sizeGuideItem;
        }

        return {
            ...state,
            wardrobe: newWardrobe,
            sizeGuideItem: newSizeGuideItem,
        };
    }
    // Campaign Actions
    case 'SAVE_CAMPAIGN_PROJECT': {
        const project = action.payload;
        const existingIndex = state.campaignProjects.findIndex(p => p.id === project.id);
        let updatedProjects = [...state.campaignProjects];
        
        if (existingIndex > -1) {
            updatedProjects[existingIndex] = project;
        } else {
            updatedProjects.push(project);
        }
        return { ...state, campaignProjects: updatedProjects };
    }
    case 'DELETE_CAMPAIGN_PROJECT': {
        return {
            ...state,
            campaignProjects: state.campaignProjects.filter(p => p.id !== action.payload)
        };
    }
    default:
      return state;
  }
}
