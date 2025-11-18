
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

export type GarmentView = 'front' | 'back' | 'left' | 'right';

export interface GarmentViews {
  front: string;
  back?: string;
  left?: string;
  right?: string;
}

export type MaterialName = 'Cotton' | 'Polyester' | 'Spandex' | 'Denim' | 'Silk' | 'Leather' | 'Wool' | 'Sheer' | 'Other';
export type Fit = 'Slim' | 'Regular' | 'Loose' | 'Oversized';
export type DesignApplication = 'DTG' | 'Vinyl' | 'Embroidery' | 'Screen Print' | 'Puff Print' | 'No Design';
export type RenderStyle = 'Digital Clean' | 'Studio Portrait' | 'Editorial Film';
export type Gender = 'Male' | 'Female' | 'Unisex';
export type GarmentCategory = 'Top' | 'Bottom' | 'Full-Body' | 'Outerwear' | 'Accessory' | 'Footwear';
export type Physique = 'Slim' | 'Average' | 'Athletic' | 'Curvy';
export type BodyShape = 'Rectangle' | 'V-Taper' | 'Hourglass' | 'Pear' | 'Apple';
export type FitPreference = 'Snug' | 'True to Size' | 'A Little Roomy' | 'Oversized';


export interface FabricPhysics {
  stretchFactor: number; // 0.0 to 1.0
  weightClass: 'Lightweight' | 'Midweight' | 'Heavyweight';
  drapeFluidity: number; // 0.0 to 1.0
  wrinkleFactor: number; // 0.0 to 1.0
  stiffness: number; // 0-1 (fluid to rigid)
  massDensity: number; // Represents how gravity affects its hang
  bendRadius: 'sharp' | 'medium' | 'broad'; // How the fabric folds
  anisotropicStretch: { warp: number; weft: number; }; // Different stretch on X/Y axes
  surfaceMicrotexture: string; // e.g., 'soft matte weave', 'visible twill'
}

export interface Measurement {
  dimension: string;
  value: number;
  type?: 'body' | 'garment';
}

export interface SizeMeasurement {
  id: string;
  sizeLabel: string;
  measurements: Measurement[];
  unit: 'in' | 'cm';
}

export interface MaterialBlendComponent {
  material: MaterialName;
  percentage: number;
}

// Type for a specific color variant of a garment
export interface GarmentVariant {
  id: string;
  colorName: string;
  views: GarmentViews;
}

// New: Defines the intended fit and style of the garment.
export interface FitProfile {
  style?: 'Standard' | 'Shrunken' | 'Cropped' | 'Bodycon' | 'Muscle Fit' | 'Draped' | string;
  silhouette?: 'A-Line' | 'Tube' | 'Tapered' | 'Straight' | string;
  length?: 'Cropped' | 'Waist-Length' | 'Standard' | 'Tunic' | string;
  torsoFit?: 'Snug' | 'Fitted' | 'Relaxed' | 'Oversized' | string;
  sleeveFit?: 'Cap' | 'Fitted' | 'Standard' | 'Loose' | string;
}

export interface WardrobeItem {
  id:string;
  name: string; // This is now the "Style Name"
  description?: string;
  gender: Gender;
  category: GarmentCategory;
  garmentType?: string;
  variants: GarmentVariant[]; // An array of different colorways
  styleGroupId?: string; // Groups items of the same style (e.g., diff designs of the same hoodie)
  additionalViews?: { id: string; label: string; imageUrl: string; isLabelGenerating?: boolean; }[];
  materialBlend: MaterialBlendComponent[];
  // Advanced Properties (shared across variants)
  gsm?: number;
  fit?: Fit | string; // Allow string for user-defined properties
  fitProfile?: FitProfile;
  fabricPhysics?: FabricPhysics;
  designApplication?: DesignApplication | string;
  measurements?: SizeMeasurement[];
  measurementSynonymMap?: { [key: string]: string };
  weave_type?: string;
  manufacturing_finish?: string;
  construction_details?: string[];
}

// Type for newly learned properties, making them persistent
export interface UserDefinedProperty {
  id: string; // e.g., 'weave_type-boucle'
  property: keyof WardrobeItem | 'measurement_synonym';
  value: string;
  data: {
    description: string;
    simulation_params?: any;
    canonical?: string;
  };
}

// New type to reference a specific garment and variant in a product
export interface ProductGarment {
  garmentId: string; // ID of the WardrobeItem (style)
  variantId: string; // ID of the selected GarmentVariant
  size?: string; // The size selected for this specific layer
}

export interface FlatLayProduct {
    id: string;
    garmentId: string;
    variantId: string;
    imageUrl: string;
    createdAt: Date;
    settings: {
        background: string;
        layout: string;
        props: string[];
        lighting: string;
        view: GarmentView;
    }
}

// FIX: Define FlatLaySettings and DesignStudioSettings here for sharing.
// Settings for generating a flat lay image
export interface FlatLaySettings {
    background: string;
    layout: string;
    lighting: string;
    props: string[];
    view: GarmentView;
    variantId: string;
}

// Settings for generating a garment design with AI
export interface DesignStudioSettings {
    prompt: string;
    type: string;
    color: string;
    applicationStyle: string;
}

// Type for the AI Tailor pipeline
export interface IdentifiedItem {
    label: string;
    box: [number, number, number, number]; // y_min, x_min, y_max, x_max (normalized)
}

// --- Realism Engine Types (Phase 4 - Ultimate Directive) ---

// REVISED: TensionMap is now zoned for greater control.
export interface TensionMap {
  torsoTension: {
    bustEaseInches: number;
    underBustEaseInches: number;
    waistEaseInches: number;
  };
  sleeveProfile: {
    tightness: 'loose' | 'fitted' | 'compression';
    length: 'cap' | 'short' | 'elbow' | 'full';
  };
  shoulderFit: 'fitted_seam' | 'drop_shoulder';
  lengthTermination: string;
}

export interface MaterialProperties {
  blendDescription: string;
  sheen: number; // 0-1 (matte to high-sheen)
  stretch: number; // 0-1 (none to high)
  wrinkleResistance: number; // 0-1 (low to high)
  lightInteraction: {
    specularResponse: number; // 0-1 Sharpness of highlights
    diffuseScattering: number; // 0-1 How much light scatters across surface
  };
}

export interface DesignProperties {
    description: string;
}

export interface SimulationDirective {
  tensionMap: TensionMap;
  fabricPhysics?: FabricPhysics;
  materialProperties: MaterialProperties;
  designProperties?: DesignProperties;
  fitProfile?: FitProfile; // Pass fit profile for prompt formatting
}

// FIX: Added missing AIFitAnalysis type for AI-powered fit suggestions.
export interface AIFitAnalysis {
  overallFit: string;
  torsoFitDescription: string;
  sleeveFitDescription: string;
  lengthDescription: string;
  potentialIssues: string[];
  finalRecommendation: string;
}

export interface ModelInfo {
    id?: string;
    imageUrl: string;
    height?: string;
    physique: Physique;
    gender: Gender;
    measurements?: { [key: string]: string };
    bodyShape?: BodyShape;
    fitPreference?: FitPreference;
    recommendedSizes?: { [garmentId: string]: string; };
}

// --- Phase 3: Shoot Templates ---

export interface PosePreset {
  id: string;
  name: string;
  description: string;
  instruction: string; // Simple instruction for pose generation
  prompt?: string; // Detailed prompt for Gemini
  direction?: string;
  previewImageUrl: string;
  isPreset?: boolean;
}

export interface TwoModelPosePreset {
  id: string;
  name: string;
  description: string;
  model1Instruction: string;
  model2Instruction: string;
  previewImageUrl: string;
}

export interface BackgroundStyle {
  type: 'studio_clean' | 'urban_street' | 'lifestyle_home' | 'nature' | 'custom';
  description: string; // Prompt for background generation
}

export interface ShootTemplate {
  id: string;
  name: string;
  description: string;
  posePresets: PosePreset[];
  backgroundStyle: BackgroundStyle;
  lightingDirection: 'studio' | 'natural' | 'dramatic';
  fabricRealismDefault: boolean;
  humanizeModelDefault: boolean;
  createdAt: Date;
}


// --- Metadata & Advanced Sub-Features ---

export interface CollectionMetadata {
  tags: string[];
  season?: string;
  theme?: string;
  archived: boolean;
}

export interface ProductMetadata {
  sku?: string;
  tags: string[];
  notes: string;
  createdAt: Date;
  lastModified: Date;
}

export interface DesignGraphic {
  id: string;
  name: string;
  imageUrl: string;
  colorPalette?: string[];
}

export interface VariationMetadata {
  generatedAt: Date;
  fabricRealismApplied: boolean;
  humanizeModelApplied: boolean;
  tags: string[];
  quality: 'standard' | '4k';
  renderStyle?: RenderStyle;
  size?: string;
}

export interface EditStep {
  id: string;
  timestamp: Date;
  editType: 'pose_change' | 'background_swap' | 'brush_edit' | 'inpaint';
  prompt: string;
  resultImageUrl: string;
}

// --- Main Data Architecture ---

export interface Variation {
  id: string;
  poseInstruction: string;
  imageUrl: string;
  backgroundDescription: string;
  lightingStyle: string;
  metadata: VariationMetadata;
  editHistory?: EditStep[];
  // New from spec: For future overrides
  backgroundStyle?: BackgroundStyle;
}

export interface Product {
  id: string;
  collectionId: string | null;
  shootTemplateId: string;
  name: string;
  modelInfo: ModelInfo;
  garments: ProductGarment[]; // Changed from WardrobeItem[]
  variations: Variation[];
  metadata: ProductMetadata;
  designGraphic?: DesignGraphic;
  // For Lookbook feature
  isSavedLook?: boolean;
  lookName?: string;
  recommendedSize?: string;
}

export interface Collection {
  id: string;
  name: string;
  createdAt: Date;
  description?: string;
  metadata: CollectionMetadata;
}

export interface SavedModel extends ModelInfo {
  id: string;
  name: string;
  // New fields from spec
  shootTemplatesUsedWith?: string[];
  totalMockupsGenerated?: number;
  lastUsedAt?: Date;
}

export interface FeatureSpotlight {
  id: string;
  featureName: string;
  description: string;
  imageUrl: string;
  lighting?: string;
}

// --- New Marketing Kit Types ---
export interface VisualFeature {
  id: string;
  text: string;
  image_prompt: string;
  imageUrl: string;
  isGenerating?: boolean;
}

export interface MarketingCopy {
  features: VisualFeature[];
  details: string[];
  materials_care: {
    fabric_details: string[];
    washing_instructions: string[];
  };
}


// --- Campaign Studio Types ---
export interface CampaignBrief {
    objective: string;
    // Scene prompt for images, Video prompt for videos
    prompt: string; 
    lighting: string;
    cameraLens: string;
    // Image-specific
    framingAndCrop?: string;
    // Video-specific
    aspectRatio?: '16:9' | '9:16';
    resolution?: '720p' | '1080p';
}

export interface CampaignMedia {
    type: 'image' | 'video';
    url: string;
    usedGarmentIds: string[];
}

export interface CampaignModel {
    slotId: string;
    modelId: string | null;
    outfit: ProductGarment[]; // Changed from WardrobeItem[]
    poseInstruction: string;
}

// --- New Campaign Director Types ---
export interface TextOverlay {
    id: string;
    heading: string;
    subheading: string;
    position: 'top-left' | 'top-center' | 'top-right' | 'center-left' | 'center' | 'center-right' | 'bottom-left' | 'bottom-center' | 'bottom-right';
    style: 'Minimal Sans' | 'Bold Serif' | 'Streetwear' | 'Editorial';
    color: 'white' | 'black';
    active: boolean;
}

export interface CampaignShot {
    id: string;
    type: 'Hero' | 'Detail' | 'Lifestyle' | 'Flat Lay' | 'Portrait';
    title: string;
    description: string;
    assignedGarments: ProductGarment[]; // Which items appear in this specific shot
    status: 'empty' | 'generating' | 'done' | 'error';
    imageUrl?: string;
    overlay?: TextOverlay;
}

export interface CampaignProject {
    id: string;
    name: string;
    createdAt: Date;
    updatedAt: Date;
    heroItem: string | null; // ID of the WardrobeItem
    stylingRack: string[]; // IDs of WardrobeItems
    modelId: string | null; // ID of SavedModel
    vibe: string;
    shots: CampaignShot[];
    globalOverlay?: TextOverlay;
    captions?: {
        technical: string;
        vibe: string;
        story: string;
    };
}


export interface VideoGenerationState {
    status: 'IDLE' | 'GENERATING_MANNEQUIN' | 'GENERATING_VIDEO' | 'POLLING' | 'FETCHING' | 'DONE' | 'ERROR';
    message: string;
    subMessage?: string;
}

// --- Data Management Types ---
export type ExportType = 'models' | 'wardrobe' | 'everything';

export interface PoseHistoryCacheItem {
  signature: string; // model:{modelId};garments:{sorted_ids};pose:{poseId}
  imageUrl: string;
  poseId: string;
}

export interface AppDataExport {
    appName: string;
    fileVersion: string;
    exportedAt: string;
    content: {
        savedModels?: SavedModel[];
        wardrobe?: WardrobeItem[];
        collections?: Collection[];
        products?: Product[];
        campaignProjects?: CampaignProject[];
        userDefinedProperties?: UserDefinedProperty[];
        featureSpotlightLibrary?: { [garmentId: string]: FeatureSpotlight[] };
        marketingCopyLibrary?: { [garmentId: string]: { data: MarketingCopy | null, isLoading: boolean, error: string | null } };
        fitNotes?: { [key: string]: { customFitDescription: string } };
        poseHistoryCache?: PoseHistoryCacheItem[];
        fitAnalyses?: { [key: string]: AIFitAnalysis };
    };
}

export interface ImportReport {
    models: { added: number; skipped: number; replaced: number; };
    wardrobe: { added: number; skipped: number; replaced: number; };
    collections: { added: number; skipped: number; replaced: number; };
    products: { added: number; skipped: number; replaced: number; };
    campaigns: { added: number; skipped: number; replaced: number; };
    userDefinedProperties: { added: number; skipped: number; replaced: number; };
    featureSpotlightLibrary: { added: number; };
    marketingCopyLibrary: { added: number; };
    fitNotes: { added: number; };
    poseHistoryCache: { added: number; };
    fitAnalyses: { added: number; };
}

export type StudioMode = 'fittingRoom' | 'productStudio' | 'aiDesign' | 'campaignStudio' | 'wardrobe';

export interface AppState {
  modelInfo: ModelInfo | null;
  collections: Collection[];
  products: Product[];
  shootTemplates: ShootTemplate[];
  activeCollectionId: string | null;
  activeProductId: string | null;
  activeVariationId: string | null;
  prevActiveVariationId: string | null;
  isLoading: boolean;
  isFinalizingModel: boolean;
  loadingMessage: string;
  loadingSubMessage: string;
  error: { message: string; onRetry?: () => void } | null;
  isSheetCollapsed: boolean;
  wardrobe: WardrobeItem[];
  savedModels: SavedModel[];
  campaignProjects: CampaignProject[]; // New: Global Campaign Projects
  userDefinedProperties: UserDefinedProperty[];
  isAddGarmentModalOpen: boolean;
  isNewProductModalOpen: boolean;
  isAddLayerModalOpen: boolean;
  isChangeTemplateModalOpen: boolean;
  isChangeModelModalOpen: boolean;
  isShareModalOpen: boolean;
  isSaveModelModalOpen: boolean;
  isSizeGuideModalOpen: boolean;
  isPoseLibraryOpen: boolean;
  isFeatureSpotlightViewerOpen: boolean;
  isDetailSpotlightEditorOpen: boolean;
  viewingFeatureSpotlight: FeatureSpotlight | null;
  sizeGuideItem: WardrobeItem | null;
  editingGarmentId: string | null; // For editing existing garments
  isLibraryDrawerOpen: boolean;
  isChatOpen: boolean;
  activePanelTab: 'wardrobe' | 'assistant';
  lastReferenceImage: File | null;
  isFabricRealismActive: boolean;
  isHumanizeModelActive: boolean;
  isBrushEditMode: boolean;
  isBatchGenerating: boolean;
  batchProgress: { current: number; total: number; message: string };
  aiGarmentDescription: string | null;
  posePreviews: { [poseId: string]: { status: 'loading' | 'success' | 'error'; imageUrl?: string } };
  poseHistoryCache: PoseHistoryCacheItem[];
  isPoseImageLibraryOpen: boolean;
  viewingPoseId: string | null;
  activeStudioMode: StudioMode;
  activeWardrobeItemId: string | null;
  activeFlatLayGarmentId: string | null;
  activeFlatLayImagePreview: string | null;
  flatLayLibrary: FlatLayProduct[];
  featureSpotlightLibrary: { [garmentId: string]: FeatureSpotlight[] };
  hasSkippedModelCreation: boolean;
  campaignBrief: CampaignBrief;
  campaignModels: CampaignModel[];
  campaignMediaHistory: CampaignMedia[];
  activeCampaignMediaIndex: number;
  // New state for multi-model modals
  isSelectCampaignModelOpen: boolean;
  isAssignWardrobeOpen: boolean;
  activeCampaignModelSlot: string | null;
  importReport: ImportReport | null;
  shareModalInitialTab: 'share' | 'data';
  // New state for Outfit Staging
  isOutfitStaging: boolean;
  stagedOutfit: ProductGarment[];
  videoGenerationState: VideoGenerationState;
  hasVeoApiKey: boolean | null;
  // New state for marketing kit
  marketingCopyLibrary: { [garmentId: string]: { data: MarketingCopy | null, isLoading: boolean, error: string | null } };
  viewingImageUrl: string | null;
  isMeasurementsModalOpen: boolean;
  fitNotes: { [key: string]: { customFitDescription: string } };
  fitAnalyses: { [key: string]: AIFitAnalysis };
  isBulkImportModalOpen: boolean;
  isCampaignDirectorOpen: boolean; // New State for Campaign Director
}

export type AppAction =
  | { type: 'START_OVER' }
  | { type: 'MODEL_ANALYSIS_START'; payload?: { message: string } }
  | { type: 'MODEL_ANALYSIS_FAILURE'; payload: { message: string } }
  | { type: 'MODEL_READY'; payload: ModelInfo }
  | { type: 'UPDATE_HEIGHT_AND_MEASUREMENTS'; payload: { height: string; measurements: { [key: string]: string; }; recommendedSizes: { [garmentId: string]: string } } }
  | { type: 'UPDATE_MODEL_MEASUREMENTS'; payload: { modelId: string, updates: Partial<Pick<ModelInfo, 'measurements' | 'recommendedSizes' | 'bodyShape'>> } }
  | { type: 'OPERATION_START'; payload: { message: string, subMessage?: string } }
  | { type: 'OPERATION_FINISH' }
  | { type: 'OPERATION_FAILURE'; payload: { message: string; onRetry?: () => void } }
  | { type: 'CLEAR_ERROR' }
  | { type: 'CREATE_COLLECTION'; payload: { name: string, description?: string } }
  | { type: 'UPDATE_COLLECTION'; payload: { collectionId: string, updates: Partial<Pick<Collection, 'name' | 'description'>> } }
  | { type: 'DELETE_COLLECTION'; payload: { collectionId: string } }
  | { type: 'SET_ACTIVE_COLLECTION'; payload: { collectionId: string | null } }
  | { type: 'CREATE_PRODUCT_SUCCESS'; payload: { product: Product } }
  | { type: 'SET_ACTIVE_PRODUCT'; payload: { productId: string | null } }
  | { type: 'UPDATE_PRODUCT_COLLECTION'; payload: { productId: string, collectionId: string | null } }
  | { type: 'UPDATE_PRODUCT_METADATA'; payload: { productId: string, notes: string } }
  | { type: 'SAVE_LOOK_SUCCESS'; payload: { productId: string, name: string } }
  | { type: 'APPLY_TEMPLATE_SUCCESS'; payload: { productId: string, newTemplateId: string, newVariation: Variation } }
  | { type: 'SET_ACTIVE_VARIATION'; payload: { variationId: string } }
  | { type: 'CREATE_VARIATION_START'; payload: { poseInstruction: string } }
  | { type: 'CREATE_VARIATION_SUCCESS'; payload: { variation: Variation } }
  | { type: 'CREATE_VARIATION_FAILURE'; payload: { message: string } }
  | { type: 'DELETE_LAST_VARIATION' }
  | { type: 'APPLY_BRUSH_EDIT_SUCCESS'; payload: { poseInstruction: string; imageUrl: string } }
  | { type: 'TOGGLE_REALISM'; payload: { type: 'fabric' | 'humanize'; willBeActive: boolean } }
  | { type: 'SET_REALISM_FROM_TEMPLATE'; payload: { fabric: boolean, humanize: boolean } }
  | { type: 'UPDATE_VARIATION_IMAGE'; payload: { variationId: string; imageUrl: string; metadata: VariationMetadata } }
  | { type: 'TOGGLE_SHEET' }
  | { type: 'SET_ACTIVE_PANEL_TAB'; payload: 'wardrobe' | 'assistant' }
  | { type: 'ADD_GARMENT_TO_WARDROBE'; payload: { item: WardrobeItem, groupWithId?: string } }
  | { type: 'ADD_BULK_GARMENTS_TO_WARDROBE'; payload: WardrobeItem[] }
  | { type: 'DELETE_GARMENT'; payload: { garmentId: string } }
  | { type: 'EDIT_GARMENT'; payload: string }
  | { type: 'SAVE_NEW_MODEL'; payload: SavedModel } // This will now handle upsert
  | { type: 'LOAD_SAVED_MODEL'; payload: SavedModel }
  | { type: 'DELETE_SAVED_MODEL'; payload: string }
  | { type: 'IMPORT_MODELS'; payload: SavedModel[] }
  | { type: 'ADD_USER_DEFINED_PROPERTY'; payload: UserDefinedProperty }
  | { type: 'SET_LAST_REFERENCE_IMAGE', payload: File | null }
  | { type: 'TOGGLE_MODAL'; payload: ({ modal: 'share'; isOpen: boolean; initialTab?: 'share' | 'data' } | { modal: 'addGarment' | 'newProduct' | 'addLayer' | 'changeTemplate' | 'saveModel' | 'brushEdit' | 'chat' | 'sizeGuide' | 'poseLibrary' | 'libraryDrawer' | 'selectCampaignModel' | 'assignWardrobe' | 'detailSpotlight' | 'changeModel' | 'measurements' | 'poseImageLibrary' | 'bulkImport' | 'campaignDirector'; isOpen: boolean; item?: WardrobeItem; slotId?: string; poseId?: string }) }
  | { type: 'CLOSE_ALL_MODALS' }
  | { type: 'BATCH_GENERATE_START'; payload: { total: number; message: string } }
  | { type: 'BATCH_GENERATE_PROGRESS'; payload: { current: number; message: string } }
  | { type: 'CREATE_PRODUCT_WITH_BATCH_SUCCESS'; payload: { product: Product } }
  | { type: 'BATCH_GENERATE_FINISH' }
  | { type: 'START_AI_GARMENT_GENERATION'; payload: string }
  | { type: 'CLEAR_AI_GARMENT_GENERATION' }
  | { type: 'GO_TO_LOOKBOOK' }
  | { type: 'POSE_PREVIEW_START'; payload: { poseId: string } }
  | { type: 'POSE_PREVIEW_SUCCESS'; payload: { poseId: string, imageUrl: string } }
  | { type: 'POSE_PREVIEW_FAILURE'; payload: { poseId: string } }
  | { type: 'REVERT_POSE_PREVIEW'; payload: { poseId: string } }
  | { type: 'CLEAR_ALL_POSE_PREVIEWS' }
  | { type: 'SAVE_POSE_TO_HISTORY'; payload: PoseHistoryCacheItem }
  | { type: 'SET_POSE_HISTORY_CACHE'; payload: PoseHistoryCacheItem[] }
  | { type: 'CLEAR_ALL_POSE_HISTORY' }
  | { type: 'SET_STUDIO_MODE'; payload: StudioMode }
  | { type: 'SET_ACTIVE_WARDROBE_ITEM'; payload: string | null }
  | { type: 'SET_ACTIVE_FLAT_LAY_GARMENT'; payload: string | null }
  | { type: 'GENERATE_FLAT_LAY_SUCCESS'; payload: FlatLayProduct }
  | { type: 'SET_FLAT_LAY_PREVIEW'; payload: string | null }
  | { type: 'GENERATE_FEATURE_SPOTLIGHT_SUCCESS'; payload: { garmentId: string, features: FeatureSpotlight[] } }
  | { type: 'ADD_DETAIL_SPOTLIGHT_SUCCESS', payload: { garmentId: string, feature: FeatureSpotlight } }
  | { type: 'VIEW_FEATURE_SPOTLIGHT'; payload: FeatureSpotlight | null }
  | { type: 'ENTER_STUDIO_MODE_DIRECTLY' }
  | { type: 'RESET_TO_MODEL_CREATION' }
  | { type: 'CHANGE_ACTIVE_MODEL_SUCCESS'; payload: { newProduct: Product } }
  | { type: 'SWITCH_BASE_MODEL'; payload: SavedModel }
  | { type: 'UPDATE_CAMPAIGN_BRIEF'; payload: Partial<CampaignBrief> }
  | { type: 'UPDATE_MODEL_POSE_INSTRUCTION'; payload: string } // Obsolete, kept for safety
  | { type: 'CAMPAIGN_GENERATION_START' }
  | { type: 'CAMPAIGN_GENERATION_SUCCESS'; payload: CampaignMedia }
  | { type: 'CAMPAIGN_GENERATION_FAILURE'; payload: string }
  | { type: 'ADD_CAMPAIGN_MODEL_SLOT' }
  | { type: 'REMOVE_CAMPAIGN_MODEL_SLOT'; payload: { slotId: string } }
  | { type: 'UPDATE_CAMPAIGN_MODEL_POSE'; payload: { slotId: string, pose: string } }
  | { type: 'UPDATE_CAMPAIGN_MODEL_POSES'; payload: { model1Pose: string; model2Pose: string } }
  | { type: 'ASSIGN_MODEL_TO_CAMPAIGN_SLOT'; payload: { slotId: string, modelId: string } }
  | { type: 'ASSIGN_OUTFIT_TO_CAMPAIGN_SLOT'; payload: { slotId: string, outfit: ProductGarment[] } }
  | { type: 'UPDATE_CAMPAIGN_GARMENT_SIZE'; payload: { slotId: string; garmentIndex: number; newSize: string } }
  | { type: 'SET_ACTIVE_CAMPAIGN_MEDIA_INDEX'; payload: number }
  | { type: 'LOAD_APP_DATA'; payload: any }
  | { type: 'IMPORT_DATA'; payload: { data: AppDataExport; strategy: 'merge' | 'overwrite' | 'replaceAll' } }
  | { type: 'CLEAR_IMPORT_REPORT' }
  // Staging actions
  | { type: 'ENTER_OUTFIT_STAGING_MODE' }
  | { type: 'EXIT_OUTFIT_STAGING_MODE' }
  | { type: 'UPDATE_STAGED_OUTFIT'; payload: ProductGarment[] }
  | { type: 'CREATE_LOOK_SUCCESS'; payload: { product: Product } }
  | { type: 'SET_VIDEO_GENERATION_STATE'; payload: VideoGenerationState }
  | { type: 'SET_HAS_VEO_API_KEY'; payload: boolean }
  // New actions for marketing kit
  | { type: 'GENERATE_MARKETING_COPY_START'; payload: { garmentId: string } }
  | { type: 'GENERATE_MARKETING_COPY_SUCCESS'; payload: { garmentId: string; copy: MarketingCopy } }
  | { type: 'GENERATE_MARKETING_COPY_FAILURE'; payload: { garmentId: string; error: string } }
  | { type: 'REGENERATE_VISUAL_FEATURE_START'; payload: { garmentId: string; featureId: string } }
  | { type: 'REGENERATE_VISUAL_FEATURE_SUCCESS'; payload: { garmentId: string; featureId: string; imageUrl: string } }
  | { type: 'REGENERATE_VISUAL_FEATURE_FAILURE'; payload: { garmentId: string; featureId: string } }
  | { type: 'SET_VIEWING_IMAGE'; payload: string | null }
  | { type: 'SAVE_FIT_NOTE'; payload: { key: string; description: string } }
  | { type: 'SAVE_AI_FIT_ANALYSIS'; payload: { key: string; analysis: AIFitAnalysis } }
  | { type: 'DELETE_MODEL_MEASUREMENT'; payload: { measurementKey: string } }
  | { type: 'UPDATE_GARMENT_MEASUREMENT_MAP'; payload: { garmentId: string; garmentDimension: string; canonicalDimension: string; } }
  | { type: 'SAVE_CAMPAIGN_PROJECT'; payload: CampaignProject }
  | { type: 'DELETE_CAMPAIGN_PROJECT'; payload: string };

// --- Style Assistant & Task Automation Types ---
// FIX: Add missing types for Style Assistant feature.
export interface PlanStep {
  stepNumber: number;
  toolToUse: string;
  reason: string;
}

export interface ArtisticPlan {
  overallGoal: string;
  steps: PlanStep[];
}

export type MessagePart =
  | { type: 'text'; content: string }
  | { type: 'image'; url: string; alt: string }
  | { type: 'plan_approval'; plan: ArtisticPlan }
  | { type: 'suggestion_chips'; suggestions: string[] };

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  parts: MessagePart[];
}

export interface PlanExecutionState {
    status: 'idle' | 'awaiting_approval' | 'executing' | 'verifying' | 'paused' | 'complete' | 'failed';
    plan: ArtisticPlan | null;
    currentStepIndex: number;
}
