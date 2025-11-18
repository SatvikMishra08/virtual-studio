/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

// FIX: Corrected React import syntax and removed incorrect 'aistudio' alias.
import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import StartScreen from './components/StartScreen';
import Canvas from './components/Canvas';
import { ChevronLeftIcon, HangerIcon, XIcon, LayoutTemplateIcon, VideoIcon, ShirtIcon, ChevronRightIcon, SparklesIcon } from './components/icons';
import ModelInfoOverlay from './components/ModelInfoOverlay';
import LoadingScreen from './components/LoadingScreen';
import ProductStudioPanel from './components/ProductStudioPanel';
import WardrobeStudio from './components/WardrobeStudio';
import FittingRoomPanel from './components/FittingRoomPanel';
import AIDesignStudioPanel from './components/AIDesignStudioPanel';


import { appReducer, initialState } from './state/appReducer';
import { useAppLogic } from './hooks/useAppLogic';
import { saveAllData, getAllData } from './lib/db';
import { downloadImage, getFriendlyErrorMessage } from './lib/utils';
import { RenderStyle, StudioMode, WardrobeItem } from './types';
import { poseLibrary } from './data/poses';


// FIX: Replaced 'aistudio' with 'React' to correctly use lazy loading.
const AddGarmentModal = React.lazy(() => import('./components/AddGarmentModal'));
// FIX: Replaced 'aistudio' with 'React' to correctly use lazy loading.
const NewProductModal = React.lazy(() => import('./components/NewProductModal'));
// FIX: Replaced 'aistudio' with 'React' to correctly use lazy loading.
const ChangeTemplateModal = React.lazy(() => import('./components/ChangeTemplateModal'));
// FIX: Replaced 'aistudio' with 'React' to correctly use lazy loading.
const ChangeModelModal = React.lazy(() => import('./components/ChangeModelModal'));
// FIX: Replaced 'aistudio' with 'React' to correctly use lazy loading.
const ShareExportModal = React.lazy(() => import('./components/ShareExportModal'));
// FIX: Replaced 'aistudio' with 'React' to correctly use lazy loading.
const SaveModelModal = React.lazy(() => import('./components/SaveModelModal'));
// FIX: Replaced 'aistudio' with 'React' to correctly use lazy loading.
const BrushEditor = React.lazy(() => import('./components/BrushEditor'));
// FIX: Replaced 'aistudio' with 'React' to correctly use lazy loading.
const SizeGuideModal = React.lazy(() => import('./components/SizeGuideModal'));
// FIX: Replaced 'aistudio' with 'React' to correctly use lazy loading.
const PoseLibraryModal = React.lazy(() => import('./components/PoseLibraryModal'));
// FIX: Replaced 'aistudio' with 'React' to correctly use lazy loading.
const PoseImageLibraryModal = React.lazy(() => import('./components/PoseImageLibraryModal'));
// FIX: Replaced 'aistudio' with 'React' to correctly use lazy loading.
const LibraryDrawer = React.lazy(() => import('./components/LibraryDrawer'));
// FIX: Replaced 'aistudio' with 'React' to correctly use lazy loading.
const SelectCampaignModelModal = React.lazy(() => import('./components/SelectCampaignModelModal'));
// FIX: Replaced 'aistudio' with 'React' to correctly use lazy loading.
const AssignWardrobeModal = React.lazy(() => import('./components/AssignWardrobeModal'));
// FIX: Replaced 'aistudio' with 'React' to correctly use lazy loading.
const FeatureSpotlightViewerModal = React.lazy(() => import('./components/FeatureSpotlightViewerModal'));
// FIX: Replaced 'aistudio' with 'React' to correctly use lazy loading.
const DetailSpotlightEditor = React.lazy(() => import('./components/DetailSpotlightEditor'));
// FIX: Replaced 'aistudio' with 'React' to correctly use lazy loading.
const ProductHub = React.lazy(() => import('./components/ProductHub'));
// FIX: Replaced 'aistudio' with 'React' to correctly use lazy loading.
const ImageViewerModal = React.lazy(() => import('./components/ImageViewerModal'));
// FIX: Replaced 'aistudio' with 'React' to correctly use lazy loading.
const MeasurementsModal = React.lazy(() => import('./components/MeasurementsModal'));
// FIX: Replaced 'aistudio' with 'React' to correctly use lazy loading.
const BulkImportModal = React.lazy(() => import('./components/BulkImportModal'));
const CampaignDirectorModal = React.lazy(() => import('./components/CampaignDirectorModal'));


const useMediaQuery = (query: string): boolean => {
  const [matches, setMatches] = React.useState(false);

  React.useEffect(() => {
    // Set initial value
    const mediaQueryList = window.matchMedia(query);
    setMatches(mediaQueryList.matches);

    // Add listener for changes
    const listener = (event: MediaQueryListEvent) => setMatches(event.matches);
    mediaQueryList.addEventListener('change', listener);
    
    // Cleanup listener on unmount
    return () => {
      mediaQueryList.removeEventListener('change', listener);
    };
  }, [query]);

  return matches;
};


// --- App Component ---

// FIX: Replaced 'aistudio' with 'React' for the component type definition.
const App: React.FC = () => {
  // FIX: Replaced 'aistudio' with 'React' to correctly use the useReducer hook.
  const [state, dispatch] = React.useReducer(appReducer, initialState);
  const isMobile = useMediaQuery('(max-width: 768px)');
  // FIX: Replaced 'aistudio' with 'React' to correctly use the useRef hook.
  const isDataLoaded = React.useRef(false);
  
  const logic = useAppLogic({ state, dispatch });

  // FIX: Replaced 'aistudio' with 'React' to correctly use the useMemo hook.
  const activeProduct = React.useMemo(() => state.products.find(p => p.id === state.activeProductId), [state.products, state.activeProductId]);
  // FIX: Replaced 'aistudio' with 'React' to correctly use the useMemo hook.
  const activeVariation = React.useMemo(() => activeProduct?.variations.find(v => v.id === state.activeVariationId), [activeProduct, state.activeVariationId]);
  // FIX: Replaced 'aistudio' with 'React' to correctly use the useMemo hook.
  const activeTemplate = React.useMemo(() => state.shootTemplates.find(t => t.id === activeProduct?.shootTemplateId), [state.shootTemplates, activeProduct]);
  // FIX: Replaced 'aistudio' with 'React' to correctly use the useMemo hook.
  const activeFlatLayGarment = React.useMemo(() => state.wardrobe.find(g => g.id === state.activeFlatLayGarmentId), [state.wardrobe, state.activeFlatLayGarmentId]);
  // FIX: Replaced 'aistudio' with 'React' to correctly use the useMemo hook.
  const garmentToEdit = React.useMemo(() => state.wardrobe.find(g => g.id === state.editingGarmentId), [state.wardrobe, state.editingGarmentId]);


  // Load all app data from IndexedDB on initial render
  // FIX: Replaced 'aistudio' with 'React' to correctly use the useEffect hook.
  React.useEffect(() => {
    const loadData = async () => {
        try {
            const savedData = await getAllData();
            if (savedData) {
                dispatch({ type: 'LOAD_APP_DATA', payload: savedData });
            }
        } catch (e) {
            console.error("Failed to load app data from IndexedDB", e);
        } finally {
            isDataLoaded.current = true;
        }
    };
    loadData();
  }, []);

  // Save app data to IndexedDB whenever it changes
  // FIX: Replaced 'aistudio' with 'React' to correctly use the useEffect hook.
  React.useEffect(() => {
    // We don't want to save on the very first render before data is loaded.
    if (isDataLoaded.current) {
        const dataToSave = {
            savedModels: state.savedModels,
            wardrobe: state.wardrobe,
            collections: state.collections,
            products: state.products,
            userDefinedProperties: state.userDefinedProperties,
            featureSpotlightLibrary: state.featureSpotlightLibrary,
            marketingCopyLibrary: state.marketingCopyLibrary,
            fitNotes: state.fitNotes,
            poseHistoryCache: state.poseHistoryCache,
            fitAnalyses: state.fitAnalyses,
        };
        saveAllData(dataToSave);
    }
  }, [state.savedModels, state.wardrobe, state.collections, state.products, state.userDefinedProperties, state.featureSpotlightLibrary, state.marketingCopyLibrary, state.fitNotes, state.poseHistoryCache, state.fitAnalyses]);


  // FIX: Hydrate pose previews from cache when the library is opened.
  const allPoses = React.useMemo(() => Object.values(poseLibrary).flatMap(category => category.poses), []);
  React.useEffect(() => {
    // When the pose library opens, check the persistent cache for any existing previews
    // for the current model and garment combination, and hydrate the session state (`posePreviews`).
    if (state.isPoseLibraryOpen && activeProduct?.modelInfo?.id) {
        const garmentIds = activeProduct.garments.map(g => g.garmentId).sort().join(',');

        for (const pose of allPoses) {
            const signature = `model:${activeProduct.modelInfo.id};garments:${garmentIds};pose:${pose.id}`;
            const cachedPreview = state.poseHistoryCache.find(item => item.signature === signature);

            // If a cached version exists but isn't in the current session's state, add it.
            if (cachedPreview && !state.posePreviews[pose.id]) {
                dispatch({
                    type: 'POSE_PREVIEW_SUCCESS',
                    payload: {
                        poseId: pose.id,
                        imageUrl: cachedPreview.imageUrl
                    }
                });
            }
        }
    }
  }, [state.isPoseLibraryOpen, activeProduct, state.poseHistoryCache, allPoses, dispatch]);


  const handleStudioModeChange = (mode: StudioMode) => {
    if ((mode === 'fittingRoom' || mode === 'campaignStudio') && !state.modelInfo) {
        if (confirm("This feature requires a model. Would you like to create one now?")) {
            dispatch({ type: 'RESET_TO_MODEL_CREATION' });
        }
        return;
    }
    // For campaignStudio, we just open the modal
    if (mode === 'campaignStudio') {
        dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'campaignDirector', isOpen: true } });
        return;
    }
    
    dispatch({ type: 'CLOSE_ALL_MODALS' });
    dispatch({ type: 'SET_STUDIO_MODE', payload: mode });
  };

  // FIX: Replaced 'aistudio' with 'React' to correctly use the useMemo hook.
  const variationNavProps = React.useMemo(() => {
    if (state.activeStudioMode !== 'fittingRoom' || !activeProduct || !activeVariation || activeProduct.variations.length <= 1) {
      return { hasNext: false, hasPrevious: false, onNext: () => {}, onPrevious: () => {} };
    }

    const currentIndex = activeProduct.variations.findIndex(v => v.id === activeVariation.id);
    const hasNext = currentIndex < activeProduct.variations.length - 1;
    const hasPrevious = currentIndex > 0;

    const handleNext = () => {
      if (hasNext) {
        dispatch({ type: 'SET_ACTIVE_VARIATION', payload: { variationId: activeProduct.variations[currentIndex + 1].id } });
      }
    };
    const handlePrevious = () => {
      if (hasPrevious) {
        dispatch({ type: 'SET_ACTIVE_VARIATION', payload: { variationId: activeProduct.variations[currentIndex - 1].id } });
      }
    };

    return { hasNext, hasPrevious, onNext: handleNext, onPrevious: handlePrevious };
  }, [activeProduct, activeVariation, state.activeStudioMode, dispatch]);

  // FIX: Replaced 'aistudio' with 'React' to correctly use the useMemo hook.
  const productStudioNavProps = React.useMemo(() => {
    if (state.activeStudioMode !== 'productStudio' || !activeFlatLayGarment) {
      return { hasNext: false, hasPrevious: false, onNext: () => {}, onPrevious: () => {} };
    }
    const originalViews = Object.values(activeFlatLayGarment.variants[0]?.views || {}).filter(Boolean) as string[];
    const flatLays = state.flatLayLibrary.filter(fl => fl.garmentId === activeFlatLayGarment.id).map(fl => fl.imageUrl);
    
    const allImages = [...originalViews, ...flatLays];
    const currentImage = state.activeFlatLayImagePreview ?? activeFlatLayGarment.variants[0]?.views.front;
    const currentIndex = allImages.findIndex(img => img === currentImage);

    if (currentIndex === -1 || allImages.length <= 1) {
      return { hasNext: false, hasPrevious: false, onNext: () => {}, onPrevious: () => {} };
    }

    const hasNext = currentIndex < allImages.length - 1;
    const hasPrevious = currentIndex > 0;

    const handleNext = () => {
      if (hasNext) {
        dispatch({ type: 'SET_FLAT_LAY_PREVIEW', payload: allImages[currentIndex + 1] });
      }
    };
    const handlePrevious = () => {
      if (hasPrevious) {
        dispatch({ type: 'SET_FLAT_LAY_PREVIEW', payload: allImages[currentIndex - 1] });
      }
    };

    return { hasNext, hasPrevious, onNext: handleNext, onPrevious: handlePrevious };
  }, [activeFlatLayGarment, state.activeFlatLayImagePreview, state.flatLayLibrary, state.activeStudioMode, dispatch]);

  // FIX: Replaced 'aistudio' with 'React' to correctly use the useCallback hook.
  const getDisplayMedia = React.useCallback(() => {
    if (state.activeStudioMode === 'productStudio') {
      const url = state.activeFlatLayImagePreview ?? activeFlatLayGarment?.variants[0]?.views.front ?? null;
      return url ? { type: 'image' as const, url } : null;
    }
    // campaignStudio now handled by modal, so displayMedia for it in Canvas is irrelevant.
    const variationUrl = activeVariation?.imageUrl ?? null;
    return variationUrl ? { type: 'image' as const, url: variationUrl } : null;
  }, [state.activeStudioMode, state.activeFlatLayImagePreview, activeFlatLayGarment, activeVariation]);
  
  // FIX: Replaced 'aistudio' with 'React' to correctly use the useCallback hook.
  const getShareImageUrl = React.useCallback(() => {
    const media = getDisplayMedia();
    if (media?.type === 'image') return media.url;
    // For videos, fallback to the base model image for sharing previews
    return state.modelInfo?.imageUrl ?? null;
  }, [getDisplayMedia, state.modelInfo]);

  // FIX: Replaced 'aistudio' with 'React' to correctly use the useCallback hook.
  const handleDownloadImage = React.useCallback((url: string, filename?: string) => {
    if (url) {
        downloadImage(url, filename || `download-${Date.now()}.png`);
    }
  }, []);

  // FIX: Replaced 'aistudio' with 'React' to correctly use the useCallback hook.
  const handleDirectCanvasDownload = React.useCallback(async () => {
    const media = getDisplayMedia();
    if (media?.type === 'video' && media.url) {
        const filename = `vto-video-${Date.now()}.mp4`;
        handleDownloadImage(media.url, filename);
        return;
    }
    
    if (media?.type === 'image' && media.url) {
        const setProgress = (p: { percent: number; message: string; }) => {
            dispatch({ type: 'OPERATION_START', payload: { message: p.message, subMessage: `Upscaling... this may take a moment. (${p.percent}%)` } });
        };
        
        try {
            // Force 'Digital Clean' as there's no UI to select style here.
            const resultUrl = await logic.handleDownload(media.url, '4k', 'Digital Clean', setProgress);
            if (resultUrl) {
                const filename = `vto-image-4k-${Date.now()}.png`;
                handleDownloadImage(resultUrl, filename);
            }
        } catch (err) {
            dispatch({ type: 'OPERATION_FAILURE', payload: { message: getFriendlyErrorMessage(err, "Failed to download 4K image") } });
        } finally {
            dispatch({ type: 'OPERATION_FINISH' });
        }
    }
  }, [getDisplayMedia, handleDownloadImage, logic, dispatch]);

  // FIX: Replaced 'aistudio' with 'React' to correctly use the useCallback hook.
  const handleShareModalDownload = React.useCallback(async (quality: 'standard' | '4k', renderStyle: RenderStyle, setProgress: (p: { percent: number; message: string; }) => void): Promise<string | void> => {
    const imageUrl = getShareImageUrl();
    if (!imageUrl) {
        dispatch({ type: 'OPERATION_FAILURE', payload: { message: "No image available to download." } });
        return;
    };
    return await logic.handleDownload(imageUrl, quality, renderStyle, setProgress);
  }, [getShareImageUrl, logic, dispatch]);
  
  const renderMainPanel = () => {
    switch(state.activeStudioMode) {
      case 'fittingRoom':
        return (
            <FittingRoomPanel
              state={state}
              dispatch={dispatch}
              logic={logic}
              isMobile={isMobile}
              onDownloadImage={handleDownloadImage}
              onGoToLookbook={() => dispatch({ type: 'GO_TO_LOOKBOOK' })}
            />
        );
      case 'productStudio':
        return <ProductStudioPanel 
                  state={state}
                  dispatch={dispatch}
                  logic={logic}
                  onDownloadImage={handleDownloadImage}
               />;
      case 'aiDesign':
         return <AIDesignStudioPanel
                  logic={logic}
                  isLoading={state.isLoading}
              />;
      default:
        return null;
    }
  }

  const navButtons = (
      <>
          <div className="p-4 border-b border-border">
              <button
                  onClick={() => handleStudioModeChange('wardrobe')}
                  className={`w-full flex items-center justify-between text-left p-3 rounded-xl font-semibold transition-colors ${state.activeStudioMode === 'wardrobe' ? 'bg-selection-soft text-selection' : 'bg-slate-100 text-text-primary hover:bg-slate-200'}`}
              >
                  <div className="flex items-center gap-3">
                      <ShirtIcon className="w-5 h-5" />
                      <span>Asset Manager</span>
                  </div>
                  <ChevronRightIcon className="w-5 h-5" />
              </button>
          </div>
          <div className="p-2 border-b border-border">
              <div className="flex-shrink-0 grid grid-cols-4 items-center gap-1">
                  <button 
                      onClick={() => handleStudioModeChange('fittingRoom')}
                      className={`flex-1 flex flex-col items-center justify-center p-2 rounded-lg font-semibold transition-colors text-xs gap-1 ${state.activeStudioMode === 'fittingRoom' ? 'text-selection bg-selection-soft' : 'text-text-secondary hover:bg-slate-100'} disabled:opacity-50 disabled:cursor-not-allowed`}
                  >
                      <HangerIcon className="w-5 h-5" />
                      Fitting Room
                  </button>
                  <button 
                      onClick={() => handleStudioModeChange('productStudio')}
                      className={`flex-1 flex flex-col items-center justify-center p-2 rounded-lg font-semibold transition-colors text-xs gap-1 ${state.activeStudioMode === 'productStudio' ? 'text-selection bg-selection-soft' : 'text-text-secondary hover:bg-slate-100'}`}
                  >
                      <LayoutTemplateIcon className="w-5 h-5" />
                      Product Studio
                  </button>
                  <button 
                      onClick={() => handleStudioModeChange('campaignStudio')}
                      className={`flex-1 flex flex-col items-center justify-center p-2 rounded-lg font-semibold transition-colors text-xs gap-1 text-text-secondary hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed`}
                  >
                      <VideoIcon className="w-5 h-5" />
                      Campaign Studio
                  </button>
                  <button 
                      onClick={() => handleStudioModeChange('aiDesign')}
                      className={`flex-1 flex flex-col items-center justify-center p-2 rounded-lg font-semibold transition-colors text-xs gap-1 ${state.activeStudioMode === 'aiDesign' ? 'text-selection bg-selection-soft' : 'text-text-secondary hover:bg-slate-100'}`}
                  >
                      <SparklesIcon className="w-5 h-5" />
                      AI Design
                  </button>
              </div>
          </div>
      </>
  );

  const mobileNavButtons = (
      <>
          <div className="p-4 mt-4 border-b border-border">
              <button
                  onClick={() => handleStudioModeChange('wardrobe')}
                  className={`w-full flex items-center justify-between text-left p-3 rounded-xl font-semibold transition-colors ${state.activeStudioMode === 'wardrobe' ? 'bg-selection-soft text-selection' : 'bg-slate-100 text-text-primary hover:bg-slate-200'}`}
              >
                  <div className="flex items-center gap-3">
                      <ShirtIcon className="w-5 h-5" />
                      <span>Asset Manager</span>
                  </div>
                  <ChevronRightIcon className="w-5 h-5" />
              </button>
          </div>
          <div className="flex-shrink-0 grid grid-cols-4 items-center p-4 border-b border-border">
              <button 
                  onClick={() => handleStudioModeChange('fittingRoom')}
                  className={`flex-1 flex flex-col items-center justify-center p-2 font-semibold transition-colors text-xs ${state.activeStudioMode === 'fittingRoom' ? 'text-selection' : 'text-text-secondary'} disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                  <HangerIcon className="w-5 h-5 mb-1" />
                  Fitting Room
              </button>
              <button 
                  onClick={() => handleStudioModeChange('productStudio')}
                  className={`flex-1 flex flex-col items-center justify-center p-2 font-semibold transition-colors text-xs ${state.activeStudioMode === 'productStudio' ? 'text-selection' : 'text-text-secondary'}`}
              >
                  <LayoutTemplateIcon className="w-5 h-5 mb-1" />
                  Product Studio
              </button>
              <button 
                  onClick={() => handleStudioModeChange('campaignStudio')}
                  className={`flex-1 flex flex-col items-center justify-center p-2 font-semibold transition-colors text-xs text-text-secondary disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                  <VideoIcon className="w-5 h-5 mb-1" />
                  Campaign Studio
              </button>
              <button 
                  onClick={() => handleStudioModeChange('aiDesign')}
                  className={`flex-1 flex flex-col items-center justify-center p-2 font-semibold transition-colors text-xs ${state.activeStudioMode === 'aiDesign' ? 'text-selection' : 'text-text-secondary'}`}
              >
                  <SparklesIcon className="w-5 h-5 mb-1" />
                  AI Design
              </button>
          </div>
      </>
  );
  
  return (
    <>
      {state.error && (
          <div className="fixed top-4 right-4 bg-destructive-soft border border-destructive text-destructive px-4 py-3 rounded-xl shadow-lg z-50 animate-fade-in" role="alert">
              <strong className="font-bold">Error: </strong>
              <span className="block sm:inline">{state.error.message}</span>
              {state.error.onRetry && (
                  <button onClick={state.error.onRetry} className="ml-4 font-bold underline">Retry</button>
              )}
              <button onClick={() => dispatch({ type: 'CLEAR_ERROR' })} className="absolute top-0 bottom-0 right-0 px-4 py-3">
                  <XIcon className="w-4 h-4"/>
              </button>
          </div>
      )}

      {(!state.modelInfo && !state.hasSkippedModelCreation) ? (
          <div className="w-full min-h-screen flex flex-col p-4 lg:p-8 bg-background font-sans overflow-y-auto">
              <div className="my-auto w-full flex flex-col items-center">
                  <StartScreen
                      onModelFinalized={logic.handleModelFinalized}
                      savedModels={state.savedModels}
                      onLoadSavedModel={logic.handleLoadSavedModel}
                      onDeleteSavedModel={(id) => dispatch({ type: 'DELETE_SAVED_MODEL', payload: id })}
                      onOpenDataManagement={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'share', isOpen: true, initialTab: 'data' }})}
                      onDownloadImage={handleDownloadImage}
                  />
              </div>
              {state.isFinalizingModel && <LoadingScreen message={state.loadingMessage} />}
          </div>
      ) : (
          <div className="w-full h-screen flex flex-col md:flex-row bg-background font-sans text-text-primary overflow-hidden">
              <main className="flex-grow flex flex-col relative min-w-0">
                  { state.activeStudioMode === 'wardrobe' ? (
                      <div className="w-full h-full">
                          <AnimatePresence mode="wait">
                              <motion.div
                                  key={state.activeWardrobeItemId ? 'product-hub' : 'wardrobe-studio'}
                                  initial={{ opacity: 0 }}
                                  animate={{ opacity: 1 }}
                                  exit={{ opacity: 0 }}
                                  transition={{ duration: 0.2 }}
                                  className="h-full"
                              >
                                  {state.activeWardrobeItemId ? (
                                      // FIX: Replaced 'aistudio' with 'React' to correctly use Suspense.
                                      <React.Suspense fallback={<LoadingScreen message="Loading..." />}>
                                          <ProductHub
                                              garmentId={state.activeWardrobeItemId}
                                              state={state}
                                              dispatch={dispatch}
                                              logic={logic}
                                              onDownloadImage={handleDownloadImage}
                                          />
                                      </React.Suspense>
                                   ) : (
                                       <WardrobeStudio
                                          wardrobe={state.wardrobe}
                                          products={state.products}
                                          flatLayLibrary={state.flatLayLibrary}
                                          featureSpotlightLibrary={state.featureSpotlightLibrary}
                                          campaignMediaHistory={state.campaignMediaHistory}
                                          activeWardrobeItemId={state.activeWardrobeItemId}
                                          dispatch={dispatch}
                                          onDownloadImage={handleDownloadImage}
                                      />
                                  )}
                              </motion.div>
                          </AnimatePresence>
                      </div>
                  ) : (
                      <Canvas
                          displayMedia={getDisplayMedia()}
                          onGoToStartScreen={logic.handleStartOver}
                          onShareClick={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'share', isOpen: true } })}
                          onSaveModelClick={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'saveModel', isOpen: true } })}
                          onToggleBrushEditMode={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'brushEdit', isOpen: !state.isBrushEditMode } })}
                          isLoading={state.isLoading}
                          loadingMessage={state.loadingMessage}
                          loadingSubMessage={state.loadingSubMessage}
                          videoGenerationState={state.videoGenerationState}
                          onCancelOperation={logic.handleCancelOperation}
                          isMobile={isMobile}
                          isBatchGenerating={state.isBatchGenerating}
                          batchProgress={state.batchProgress}
                          mode={state.activeStudioMode === 'campaignStudio' ? 'campaignStudio' : state.activeStudioMode} // Pass correct mode for potential future use, though Canvas mostly relies on displayMedia
                          onDownload={handleDirectCanvasDownload}
                          {...(state.activeStudioMode === 'productStudio' ? productStudioNavProps : variationNavProps)}
                      />
                  )}

                  {state.activeStudioMode === 'fittingRoom' && state.modelInfo && (
                      <ModelInfoOverlay
                          onChangeModelClick={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'changeModel', isOpen: true }})}
                          onMeasurementsClick={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'measurements', isOpen: true }})}
                      />
                  )}
              </main>
              
              {/* --- Mobile Bottom Sheet --- */}
              {isMobile && (
              <motion.div
                  className="fixed bottom-0 left-0 right-0 glass-panel shadow-2xl rounded-t-2xl z-20"
                  drag="y"
                  dragConstraints={{ top: 0, bottom: 0 }}
                  dragElastic={0.1}
                  onDragEnd={(_, info) => {
                  if (info.offset.y > 100 && !state.isSheetCollapsed) {
                      dispatch({ type: 'TOGGLE_SHEET' });
                  } else if (info.offset.y < -100 && state.isSheetCollapsed) {
                      dispatch({ type: 'TOGGLE_SHEET' });
                  }
                  }}
                  animate={{ y: state.isSheetCollapsed ? 'calc(100% - 140px - env(safe-area-inset-bottom))' : 0 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 40 }}
                  style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
              >
                  <div className="absolute top-0 left-0 right-0 flex justify-center py-3" onClick={() => dispatch({ type: 'TOGGLE_SHEET' })}>
                      <div className="w-8 h-1 bg-gray-300 rounded-full"/>
                  </div>
                  <div className="h-[75svh] flex flex-col">
                  {mobileNavButtons}
                  {state.activeStudioMode !== 'wardrobe' && (
                      <div className="flex-grow p-4 overflow-y-auto">
                          <AnimatePresence mode="wait">
                              <motion.div
                                  key={state.activeStudioMode}
                                  initial={{ opacity: 0, x: 0 }}
                                  animate={{ opacity: 1, x: 0 }}
                                  exit={{ opacity: 0, x: 0 }}
                                  transition={{ duration: 0.2 }}
                              >
                                  <div className="space-y-6">
                                      {renderMainPanel()}
                                  </div>
                              </motion.div>
                          </AnimatePresence>
                      </div>
                  )}
                  </div>
              </motion.div>
              )}

              {/* --- Desktop Sidebar --- */}
              {!isMobile && (
              <aside className="w-96 flex-shrink-0 glass-panel flex flex-col">
                  {navButtons}
                  {state.activeStudioMode !== 'wardrobe' && (
                      <div className="flex-grow p-6 overflow-y-auto">
                          <AnimatePresence mode="wait">
                              <motion.div
                                  key={state.activeStudioMode}
                                  initial={{ opacity: 0 }}
                                  animate={{ opacity: 1 }}
                                  exit={{ opacity: 0 }}
                                  transition={{ duration: 0.2 }}
                                  className="h-full"
                              >
                                  {renderMainPanel()}
                              </motion.div>
                          </AnimatePresence>
                      </div>
                  )}
              </aside>
              )}
          </div>
      )}

      {/* FIX: Replaced 'aistudio' with 'React' to correctly use Suspense. */}
      <React.Suspense fallback={<div></div>}>
        <CampaignDirectorModal
            isOpen={state.isCampaignDirectorOpen}
            onClose={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'campaignDirector', isOpen: false } })}
            wardrobe={state.wardrobe}
            savedModels={state.savedModels}
            onGenerateShot={logic.handleGenerateCampaignShot}
            dispatch={dispatch}
        />
        <ImageViewerModal
            imageUrl={state.viewingImageUrl}
            onClose={() => dispatch({ type: 'SET_VIEWING_IMAGE', payload: null })}
        />
        <NewProductModal
            isOpen={state.isNewProductModalOpen}
            onClose={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'newProduct', isOpen: false } })}
            onCreate={logic.handleCreateProduct}
            onCreateBatch={logic.handleCreateBatch}
            wardrobe={state.wardrobe}
            userDefinedProperties={state.userDefinedProperties}
            templates={state.shootTemplates}
            isLoading={state.isLoading}
            onUploadClick={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'addGarment', isOpen: true } })}
            onEditClick={(id) => dispatch({ type: 'EDIT_GARMENT', payload: id })}
            onOpenSizeGuide={(item) => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'sizeGuide', isOpen: true, item } })}
            isAddGarmentModalOpen={state.isAddGarmentModalOpen}
            aiGarmentDescription={state.aiGarmentDescription}
            dispatch={dispatch}
            onDownloadImage={handleDownloadImage}
        />
        <AddGarmentModal 
            isOpen={state.isAddGarmentModalOpen} 
            onClose={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'addGarment', isOpen: false } })}
            onSave={(data) => dispatch({ type: 'ADD_GARMENT_TO_WARDROBE', payload: data })}
            garmentToEdit={garmentToEdit}
            userDefinedProperties={state.userDefinedProperties}
            wardrobe={state.wardrobe}
            dispatch={dispatch}
        />
        <BulkImportModal
            isOpen={state.isBulkImportModalOpen}
            onClose={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'bulkImport', isOpen: false }})}
            onImport={(items: WardrobeItem[]) => dispatch({ type: 'ADD_BULK_GARMENTS_TO_WARDROBE', payload: items })}
            userDefinedProperties={state.userDefinedProperties}
        />
        <ChangeTemplateModal
            isOpen={state.isChangeTemplateModalOpen}
            onClose={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'changeTemplate', isOpen: false } })}
            onSelect={logic.handleChangeTemplate}
            templates={state.shootTemplates}
            currentTemplateId={activeProduct?.shootTemplateId || null}
        />
        <ChangeModelModal
            isOpen={state.isChangeModelModalOpen}
            onClose={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'changeModel', isOpen: false }})}
            savedModels={state.savedModels}
            onSelect={logic.handleChangeModel}
            onCreateNew={logic.handleStartOver}
        />
        <ShareExportModal
            isOpen={state.isShareModalOpen}
            onClose={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'share', isOpen: false } })}
            onDownload={handleShareModalDownload}
            previewImageUrl={getShareImageUrl()}
            onImportData={logic.handleImportData}
            appData={{
                savedModels: state.savedModels,
                wardrobe: state.wardrobe,
                collections: state.collections,
                products: state.products,
                userDefinedProperties: state.userDefinedProperties,
                featureSpotlightLibrary: state.featureSpotlightLibrary,
                marketingCopyLibrary: state.marketingCopyLibrary,
                fitNotes: state.fitNotes,
                poseHistoryCache: state.poseHistoryCache,
                fitAnalyses: state.fitAnalyses,
            }}
            importReport={state.importReport}
            onClearImportReport={() => dispatch({ type: 'CLEAR_IMPORT_REPORT' })}
            initialTab={state.shareModalInitialTab}
        />
        {state.modelInfo && (
            <SaveModelModal
                isOpen={state.isSaveModelModalOpen}
                onClose={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'saveModel', isOpen: false } })}
                onSave={(name) => dispatch({ type: 'SAVE_NEW_MODEL', payload: { ...state.modelInfo!, id: state.modelInfo!.id || `model-${Date.now()}`, name }})}
                previewImageUrl={state.modelInfo.imageUrl}
            />
        )}
        {getDisplayMedia()?.url && state.isBrushEditMode && (
            <BrushEditor
                imageUrl={getDisplayMedia()!.url}
                onCancel={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'brushEdit', isOpen: false } })}
                onApply={logic.handleApplyBrushEdit}
            />
        )}
        <SizeGuideModal
            isOpen={state.isSizeGuideModalOpen}
            onClose={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'sizeGuide', isOpen: false } })}
            item={state.sizeGuideItem}
            modelInfo={activeProduct?.modelInfo || state.modelInfo}
            fitNotes={state.fitNotes}
            onSaveFitNote={(key, description) => dispatch({ type: 'SAVE_FIT_NOTE', payload: { key, description } })}
            userDefinedProperties={state.userDefinedProperties}
            dispatch={dispatch}
            fitAnalyses={state.fitAnalyses}
            logic={logic}
        />
        <PoseLibraryModal
            isOpen={state.isPoseLibraryOpen}
            onClose={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'poseLibrary', isOpen: false } })}
            mode={(state.activeStudioMode === 'campaignStudio' && state.campaignModels.length === 2) ? 'two-model' : 'single'}
            onPoseSelect={(instruction, poseId) => {
              logic.handlePoseGenerate({ poseInstruction: instruction }, poseId);
              dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'poseLibrary', isOpen: false } });
            }}
            onTwoModelPoseSelect={(poses) => {
                logic.handleSelectTwoModelPose(poses);
                dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'poseLibrary', isOpen: false } });
            }}
            modelInfo={state.modelInfo}
            garments={activeProduct?.garments.map(pg => state.wardrobe.find(w => w.id === pg.garmentId)).filter(g => !!g) as any}
            isLoading={state.isLoading}
            posePreviews={state.posePreviews}
            poseHistoryCache={state.poseHistoryCache}
            onPreviewGenerate={logic.handlePosePreviewGenerate}
            onRevertPreview={logic.handleRevertPosePreview}
            onClearAllPreviews={logic.handleClearAllPosePreviews}
            onBulkPreviewGenerate={logic.handleBulkPosePreviewGenerate}
            onViewLibrary={(poseId) => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'poseImageLibrary', isOpen: true, poseId }})}
        />
        <PoseImageLibraryModal
            isOpen={state.isPoseImageLibraryOpen}
            onClose={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'poseImageLibrary', isOpen: false }})}
            poseId={state.viewingPoseId}
            poseName={activeTemplate?.posePresets.find(p => p.id === state.viewingPoseId)?.name || state.viewingPoseId}
            poseHistory={state.poseHistoryCache}
            onViewImage={(url) => dispatch({ type: 'SET_VIEWING_IMAGE', payload: url })}
        />
        <LibraryDrawer
            isOpen={state.isLibraryDrawerOpen}
            onClose={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'libraryDrawer', isOpen: false } })}
            library={state.flatLayLibrary}
            activeGarment={activeFlatLayGarment}
            onImageSelect={(imageUrl) => dispatch({ type: 'SET_FLAT_LAY_PREVIEW', payload: imageUrl })}
            onDownload={handleDownloadImage}
        />
        <SelectCampaignModelModal
            isOpen={state.isSelectCampaignModelOpen}
            onClose={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'selectCampaignModel', isOpen: false } })}
            savedModels={state.savedModels}
            onSelect={(modelId) => {
                if (state.activeCampaignModelSlot) {
                    dispatch({ type: 'ASSIGN_MODEL_TO_CAMPAIGN_SLOT', payload: { slotId: state.activeCampaignModelSlot, modelId } });
                }
            }}
        />
        <AssignWardrobeModal
            isOpen={state.isAssignWardrobeOpen}
            onClose={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'assignWardrobe', isOpen: false } })}
            wardrobe={state.wardrobe}
            onSave={(outfit) => {
                if (state.activeCampaignModelSlot) {
                    dispatch({ type: 'ASSIGN_OUTFIT_TO_CAMPAIGN_SLOT', payload: { slotId: state.activeCampaignModelSlot, outfit } });
                }
            }}
            modelInfo={state.campaignModels.find(m => m.slotId === state.activeCampaignModelSlot)?.modelId ? state.savedModels.find(sm => sm.id === state.campaignModels.find(m => m.slotId === state.activeCampaignModelSlot)?.modelId) : state.modelInfo}
            dispatch={dispatch}
        />
        <FeatureSpotlightViewerModal
            isOpen={state.isFeatureSpotlightViewerOpen}
            onClose={() => dispatch({ type: 'VIEW_FEATURE_SPOTLIGHT', payload: null })}
            feature={state.viewingFeatureSpotlight}
        />
        {getDisplayMedia()?.url && state.isDetailSpotlightEditorOpen && activeFlatLayGarment && (
            <DetailSpotlightEditor
                isOpen={state.isDetailSpotlightEditorOpen}
                onClose={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'detailSpotlight', isOpen: false } })}
                onApply={logic.handleGenerateDetailSpotlight}
                imageUrl={getDisplayMedia()!.url}
                garment={activeFlatLayGarment}
            />
        )}
        <MeasurementsModal
            isOpen={state.isMeasurementsModalOpen}
            onClose={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'measurements', isOpen: false }})}
            modelInfo={state.modelInfo}
            onUpdateHeight={logic.handleUpdateHeight}
            onDeleteMeasurement={logic.handleDeleteMeasurement}
            isLoading={state.isLoading && state.loadingMessage.includes('measurements')}
        />
      </React.Suspense>
    </>
  );
};

export default App;