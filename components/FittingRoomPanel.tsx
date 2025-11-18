/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AppState } from '../state/appReducer';
import type { AppAction } from '../state/appReducer';
import type { useAppLogic } from '../hooks/useAppLogic';
import { Product, ProductGarment, WardrobeItem, ModelInfo } from '../types';
import { GripVerticalIcon, XIcon, PlusIcon, PencilIcon, BookmarkIcon, CheckCircle2Icon, ChevronLeftIcon, Undo2Icon, SparklesIcon, RulerIcon, HangerIcon } from './icons';
import { Reorder, useDragControls } from 'framer-motion';
import CustomSelect from './ui/CustomSelect';
import PosePanel from './PosePanel';
import FinalDetailsPanel from './FinalDetailsPanel';
import WardrobePanel from './WardrobePanel';
import TabButton from './TabButton';

// --- Reusable Components for Outfit Management ---

const DraggableGarmentItem: React.FC<{
    garment: ProductGarment,
    wardrobe: WardrobeItem[],
    onRemove: () => void,
    isLoading: boolean,
    onSizeChange: (newSize: string) => void;
    onOpenSizeGuide: (item: WardrobeItem) => void;
}> = ({ garment, wardrobe, onRemove, isLoading, onSizeChange, onOpenSizeGuide }) => {
    const dragControls = useDragControls();
    const fullGarment = wardrobe.find(w => w.id === garment.garmentId);
    if (!fullGarment) return null;
    const variant = fullGarment.variants.find(v => v.id === garment.variantId) || fullGarment.variants[0];
    if (!variant) return null;

    const availableSizes = fullGarment.measurements?.map(m => ({ value: m.sizeLabel, label: m.sizeLabel })) || [];

    return (
        <Reorder.Item
            key={`${garment.garmentId}-${garment.variantId}`}
            value={garment}
            dragListener={!isLoading}
            dragControls={dragControls}
            className="flex flex-col gap-2 bg-white/50 p-2 rounded-lg border border-borderLight/80"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
        >
            <div className="flex items-center justify-between">
                <div className="flex items-center overflow-hidden">
                    <div 
                        onPointerDown={(e) => dragControls.start(e)}
                        className="flex-shrink-0 cursor-grab active:cursor-grabbing touch-none p-2 -ml-2 text-textSecondary/50"
                    >
                        <GripVerticalIcon className="w-4 h-4" />
                    </div>
                    <img src={variant.views.front} alt={fullGarment.name} className="flex-shrink-0 w-12 h-12 object-cover rounded-md mr-3" />
                    <div className="flex flex-col items-start">
                        <span className="font-semibold text-textPrimary truncate" title={fullGarment.name}>
                            {fullGarment.name}
                        </span>
                        <span className="text-xs text-textSecondary">{variant.colorName}</span>
                    </div>
                </div>
                <div className="flex items-center">
                    <button onClick={() => onOpenSizeGuide(fullGarment)} className="p-1.5 rounded-full hover:bg-slate-100 text-textSecondary hover:text-accent transition-colors mr-1" title="Fit & Size Analysis">
                        <RulerIcon className="w-4 h-4"/>
                    </button>
                    <button onClick={onRemove} className="p-1.5 rounded-full hover:bg-red-100 text-textSecondary hover:text-red-600 transition-colors">
                        <XIcon className="w-4 h-4" />
                    </button>
                </div>
            </div>
             {availableSizes.length > 0 && (
                <div className="pl-8 flex items-center gap-2">
                    <div className="flex-grow">
                        <CustomSelect 
                            options={availableSizes} 
                            value={garment.size || ''} 
                            onChange={onSizeChange}
                            disabled={isLoading}
                        />
                    </div>
                </div>
            )}
        </Reorder.Item>
    );
};

const ReadOnlyGarmentItem: React.FC<{ garment: ProductGarment; wardrobe: WardrobeItem[]; onOpenSizeGuide: (item: WardrobeItem) => void; }> = ({ garment, wardrobe, onOpenSizeGuide }) => {
    const fullGarment = wardrobe.find(w => w.id === garment.garmentId);
    if (!fullGarment) return null;
    const variant = fullGarment.variants.find(v => v.id === garment.variantId) || fullGarment.variants[0];
    if (!variant) return null;

    return (
        <div className="flex items-center justify-between gap-3 p-2 bg-white/50 rounded-lg border border-borderLight/80">
            <div className="flex items-center gap-3 flex-grow overflow-hidden">
                <img src={variant.views.front} alt={fullGarment.name} className="flex-shrink-0 w-12 h-12 object-cover rounded-md" />
                <div className="flex-grow">
                    <p className="font-semibold text-textPrimary truncate">{fullGarment.name}</p>
                    <p className="text-xs text-textSecondary">Size: {garment.size}</p>
                </div>
            </div>
             <button onClick={() => onOpenSizeGuide(fullGarment)} className="p-1.5 rounded-full hover:bg-slate-100 text-textSecondary hover:text-accent transition-colors flex-shrink-0" title="Fit & Size Analysis">
                <RulerIcon className="w-5 h-5"/>
            </button>
        </div>
    );
};

// --- Panel Content Components ---

const OutfitPanel: React.FC<{
    state: AppState,
    dispatch: React.Dispatch<AppAction>,
    logic: ReturnType<typeof useAppLogic>,
    onAddLayerClick: () => void,
}> = ({ state, dispatch, logic, onAddLayerClick }) => {
    const { activeProductId, wardrobe, isLoading, isOutfitStaging, stagedOutfit } = state;
    const activeProduct = state.products.find(p => p.id === activeProductId);
    const [justSaved, setJustSaved] = useState(false);

    if (!activeProduct) return null;
    
    const handleOpenSizeGuide = (item: WardrobeItem) => {
        dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'sizeGuide', isOpen: true, item } });
    };

    const handleSaveClick = () => {
        const lookName = activeProduct.isSavedLook ? prompt('Rename look:', activeProduct.lookName) ?? undefined : undefined;
        logic.handleSaveLook(activeProduct.id, lookName);
        if (!activeProduct.isSavedLook) {
            setJustSaved(true);
            setTimeout(() => setJustSaved(false), 2000);
        }
    };
    
    const handleRemoveItem = (index: number) => {
        dispatch({ type: 'UPDATE_STAGED_OUTFIT', payload: stagedOutfit.filter((_, i) => i !== index) });
    };

    const handleSizeChange = (index: number, newSize: string) => {
        dispatch({ type: 'UPDATE_STAGED_OUTFIT', payload: stagedOutfit.map((item, i) => i === index ? { ...item, size: newSize } : item) });
    };
    
    return (
        <div className="flex flex-col gap-4">
            <div>
                <div className="flex justify-between items-center mb-2">
                    <h4 className="font-semibold text-textPrimary">Outfit Layers</h4>
                    <div className="flex items-center gap-2">
                        {!isOutfitStaging && (
                            <button onClick={() => dispatch({ type: 'ENTER_OUTFIT_STAGING_MODE' })} className="flex items-center gap-1.5 text-sm font-semibold text-accent hover:text-accentHover p-1">
                                <PencilIcon className="w-4 h-4"/> Edit Outfit
                            </button>
                        )}
                        <button onClick={handleSaveClick} disabled={isLoading || isOutfitStaging} title={activeProduct.isSavedLook ? 'Rename this Look' : 'Save this Look'} className="p-2 -mr-2 text-textSecondary hover:text-accent transition-colors disabled:opacity-50">
                            <AnimatePresence mode="wait" initial={false}>
                                {justSaved ? (
                                    <motion.div key="saved" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }}>
                                        <CheckCircle2Icon className="w-5 h-5 text-green-500" />
                                    </motion.div>
                                ) : (
                                    <motion.div key="bookmark" initial={false} animate={{ scale: 1, opacity: 1 }}>
                                        <BookmarkIcon className={`w-5 h-5 ${activeProduct.isSavedLook ? 'text-accent fill-accent' : ''}`} />
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </button>
                    </div>
                </div>
                <div className="space-y-2">
                    {isOutfitStaging ? (
                        <Reorder.Group axis="y" values={stagedOutfit} onReorder={(payload) => dispatch({ type: 'UPDATE_STAGED_OUTFIT', payload })} className="space-y-2">
                            {stagedOutfit.map((garment, index) => (
                                <DraggableGarmentItem key={`${garment.garmentId}-${garment.variantId}-${index}`} garment={garment} wardrobe={wardrobe} onRemove={() => handleRemoveItem(index)} isLoading={isLoading} onSizeChange={(newSize) => handleSizeChange(index, newSize)} onOpenSizeGuide={handleOpenSizeGuide} />
                            ))}
                        </Reorder.Group>
                    ) : (
                        activeProduct.garments.map((garment, index) => (
                            <ReadOnlyGarmentItem key={`${garment.garmentId}-${garment.variantId}-${index}`} garment={garment} wardrobe={wardrobe} onOpenSizeGuide={handleOpenSizeGuide}/>
                        ))
                    )}
                </div>
                <AnimatePresence>
                    {isOutfitStaging && (
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                            <button onClick={onAddLayerClick} disabled={isLoading} className="w-full mt-2 flex items-center justify-center gap-2 text-sm font-semibold p-2.5 bg-gray-100 rounded-lg hover:bg-gray-200 border border-borderLight/60 transition-colors disabled:opacity-50">
                                <PlusIcon className="w-4 h-4"/> Add Layer
                            </button>
                            <div className="flex gap-2 mt-3">
                                <button onClick={() => dispatch({ type: 'EXIT_OUTFIT_STAGING_MODE' })} className="flex-1 text-sm font-semibold py-2 px-4 rounded-md bg-gray-200 hover:bg-gray-300">Cancel</button>
                                <button onClick={logic.handleApplyStagedOutfit} disabled={isLoading} className="flex-1 text-sm font-semibold py-2 px-4 rounded-md bg-accent text-white hover:bg-accentHover disabled:bg-gray-400">Apply Outfit</button>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </div>
    );
};


// --- Main Fitting Room Panel Component ---

interface FittingRoomPanelProps {
    state: AppState,
    dispatch: React.Dispatch<AppAction>,
    logic: ReturnType<typeof useAppLogic>,
    isMobile: boolean,
    onDownloadImage: (url: string, filename: string) => void;
    onGoToLookbook: () => void;
}

type FittingRoomView = 'editor' | 'wardrobe';
type EditorTab = 'Outfit' | 'Pose' | 'Scene';

const FittingRoomPanel: React.FC<FittingRoomPanelProps> = ({ state, dispatch, logic, isMobile, onDownloadImage, onGoToLookbook }) => {
    const [view, setView] = useState<FittingRoomView>('editor');
    const [activeTab, setActiveTab] = useState<EditorTab>('Outfit');
    
    const { activeProductId, activeVariationId, isLoading, modelInfo } = state;
    const activeProduct = state.products.find(p => p.id === activeProductId);
    const activeTemplate = state.shootTemplates.find(t => t.id === activeProduct?.shootTemplateId);

    const handleAddLayerSelect = (garmentId: string, variantId: string) => {
        const garment = state.wardrobe.find(w => w.id === garmentId);
        if (!garment || !state.modelInfo) return;
        const size = state.modelInfo.recommendedSizes?.[garment.id] || garment.measurements?.[0]?.sizeLabel || 'M';
        dispatch({ type: 'UPDATE_STAGED_OUTFIT', payload: [...state.stagedOutfit, { garmentId, variantId, size }] });
        setView('editor');
    };
    
    if (!activeProduct) {
        return (
            <div className="flex flex-col items-center justify-center h-full text-center">
                <HangerIcon className="w-12 h-12 text-gray-300 mb-4" />
                <h3 className="text-lg font-serif">No Look Selected</h3>
                <p className="text-sm text-textSecondary mb-4">Choose a look from your Lookbook to start editing.</p>
                <button onClick={onGoToLookbook} className="px-4 py-2 bg-accent text-white font-semibold rounded-lg hover:bg-accentHover">
                    Go to Lookbook
                </button>
            </div>
        );
    }
    
    const editorContent = (
        <>
            <div className="flex items-center mb-4">
                <button onClick={onGoToLookbook} className="flex items-center gap-1.5 text-sm font-semibold text-textSecondary hover:text-textPrimary p-1.5 -ml-1.5 rounded-md">
                    <ChevronLeftIcon className="w-4 h-4"/> Change Look
                </button>
            </div>

            <div className="border-b border-border mb-4">
                <div className="flex items-center gap-2">
                    {(['Outfit', 'Pose', 'Scene'] as EditorTab[]).map(tab => <TabButton key={tab} label={tab} isActive={activeTab === tab} onClick={() => setActiveTab(tab)} />)}
                </div>
            </div>

            <AnimatePresence mode="wait">
                <motion.div key={activeTab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }}>
                    {activeTab === 'Outfit' && <OutfitPanel state={state} dispatch={dispatch} logic={logic} onAddLayerClick={() => setView('wardrobe')} />}
                    {activeTab === 'Pose' && (
                            <div className="space-y-4">
                            <div className="flex items-center justify-end">
                                <button onClick={() => dispatch({ type: 'DELETE_LAST_VARIATION' })} disabled={isLoading || !(!!activeProduct && activeProduct.variations.length > 1)} className="flex items-center gap-1.5 text-sm font-semibold text-destructive/80 hover:text-destructive disabled:opacity-50 disabled:cursor-not-allowed" aria-label="Undo last pose change">
                                    <Undo2Icon className="w-4 h-4"/> Undo
                                </button>
                            </div>
                            <PosePanel
                                variations={activeProduct?.variations || []}
                                activeVariationId={activeVariationId}
                                onVariationSelect={(id) => dispatch({ type: 'SET_ACTIVE_VARIATION', payload: { variationId: id } })}
                                onPoseGenerate={logic.handlePoseGenerate}
                                onDownload={onDownloadImage}
                                isLoading={isLoading}
                                onBrowseLibrary={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'poseLibrary', isOpen: true } })}
                                activeTemplate={activeTemplate}
                            />
                            </div>
                    )}
                    {activeTab === 'Scene' && (
                        <FinalDetailsPanel onToggleFabricRealism={() => logic.handleToggleRealism('fabric')} isFabricRealismActive={state.isFabricRealismActive} onToggleHumanizeModel={() => logic.handleToggleRealism('humanize')} isHumanizeModelActive={state.isHumanizeModelActive} isLoading={isLoading} disabled={!activeProduct} />
                    )}
                </motion.div>
            </AnimatePresence>
        </>
    );

    const wardrobeContent = (
        <>
             <button onClick={() => setView('editor')} className="flex items-center gap-1 text-sm font-semibold mb-4 text-textSecondary hover:text-textPrimary">
                <ChevronLeftIcon className="w-4 h-4"/> Back to Outfit
            </button>
            <WardrobePanel 
                onGarmentSelect={handleAddLayerSelect} 
                wardrobe={state.wardrobe} 
                onUploadClick={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'addGarment', isOpen: true }})} 
                onEditClick={(id) => dispatch({ type: 'EDIT_GARMENT', payload: id })} 
                activeGarmentIds={state.stagedOutfit.map(g => g.garmentId)} />
        </>
    );

    // Negative margin to reclaim the padding from the parent in App.tsx
    // Then re-apply padding and scroll behavior to each view.
    return (
        <div className="relative h-full -m-6">
            <AnimatePresence initial={false}>
                {view === 'editor' && (
                    <motion.div
                        key="editor"
                        className="absolute w-full h-full p-6 overflow-y-auto"
                        initial={{ x: '0%' }}
                        animate={{ x: '0%' }}
                        exit={{ x: '-100%' }}
                        transition={{ ease: 'easeInOut', duration: 0.35 }}
                    >
                        {editorContent}
                    </motion.div>
                )}
                {view === 'wardrobe' && (
                     <motion.div
                        key="wardrobe"
                        className="absolute w-full h-full p-6 overflow-y-auto"
                        initial={{ x: '100%' }}
                        animate={{ x: '0%' }}
                        exit={{ x: '100%' }}
                        transition={{ ease: 'easeInOut', duration: 0.35 }}
                    >
                        {wardrobeContent}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default FittingRoomPanel;