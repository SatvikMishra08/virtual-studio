/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState, useEffect, useMemo } from 'react';
import { WardrobeItem, GarmentView, FlatLaySettings, FeatureSpotlight } from '../types';
import type { AppAction, AppState } from '../state/appReducer';
import type { useAppLogic } from '../hooks/useAppLogic';
import { LayoutGridIcon, SparklesIcon, ImageIcon, ChevronLeftIcon, CopyIcon, CheckIcon, EyeIcon, PencilIcon, DownloadIcon } from './icons';
import { motion, AnimatePresence } from 'framer-motion';
import WardrobePanel from './WardrobePanel';
import TabButton from './TabButton';
import CustomSelect from './ui/CustomSelect';
import Spinner from './Spinner';

interface ProductStudioPanelProps {
    state: AppState;
    dispatch: React.Dispatch<AppAction>;
    logic: ReturnType<typeof useAppLogic>;
    onDownloadImage: (url: string, filename: string) => void;
}

type ProductStudioView = 'selection' | 'editor';
type EditorTab = 'Flat Lay' | 'Features';

const FeatureCard: React.FC<{ feature: FeatureSpotlight, onView: () => void, onDownload: (url: string, filename: string) => void }> = ({ feature, onView, onDownload }) => {
    const [copied, setCopied] = useState(false);

    const handleCopy = (e: React.MouseEvent) => {
        e.stopPropagation();
        navigator.clipboard.writeText(feature.description);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    return (
        <div className="bg-white rounded-lg border border-borderLight overflow-hidden group">
            <div className="w-full aspect-square object-cover relative">
                <img src={feature.imageUrl} alt={feature.featureName} className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <button onClick={onView} className="p-2 text-white hover:text-yellow-300">
                        <EyeIcon className="w-8 h-8" />
                    </button>
                </div>
                 <button
                    onClick={(e) => { e.stopPropagation(); onDownload(feature.imageUrl, `feature-${feature.id}.png`); }}
                    className="absolute top-1.5 right-1.5 bg-black/50 text-white rounded-full p-1.5 backdrop-blur-sm hover:bg-accent opacity-0 group-hover:opacity-100 transition-opacity"
                    title="Download feature"
                >
                    <DownloadIcon className="w-4 h-4" />
                </button>
            </div>
            <div className="p-3">
                <p className="text-sm font-semibold text-textPrimary">{feature.featureName}</p>
                <p className="text-xs text-textSecondary mt-1">{feature.description}</p>
                <button
                    onClick={handleCopy}
                    className="mt-2 text-xs font-semibold text-accent hover:text-accentHover flex items-center gap-1"
                >
                    {copied ? <CheckIcon className="w-3 h-3" /> : <CopyIcon className="w-3 h-3" />}
                    {copied ? 'Copied!' : 'Copy Text'}
                </button>
            </div>
        </div>
    );
};


const ProductStudioPanel: React.FC<ProductStudioPanelProps> = ({ state, dispatch, logic, onDownloadImage }) => {
    const { wardrobe, activeFlatLayGarmentId, isLoading, featureSpotlightLibrary } = state;
    const activeGarment = wardrobe.find(g => g.id === activeFlatLayGarmentId);
    
    const [view, setView] = useState<ProductStudioView>(activeGarment ? 'editor' : 'selection');
    const [activeTab, setActiveTab] = useState<EditorTab>('Flat Lay');
    const [featureMode, setFeatureMode] = useState<'Automatic' | 'Manual'>('Automatic');


    // State for Flat Lay Generator
    const [background, setBackground] = useState('White Wood Planks');
    const [layout, setLayout] = useState('Classic Flat');
    const [lighting, setLighting] = useState('Soft Natural Light');
    const [garmentView, setGarmentView] = useState<GarmentView>('front');
    const [activeVariantId, setActiveVariantId] = useState<string | null>(null);
    const [selectedProps, setSelectedProps] = useState<Set<string>>(new Set());
    const [customProp, setCustomProp] = useState('');

    const garmentFeatures = activeGarment ? featureSpotlightLibrary[activeGarment.id] : undefined;

    useEffect(() => {
        if (activeGarment) {
            setView('editor');
            if (activeGarment.variants.length > 0 && !activeVariantId) {
                setActiveVariantId(activeGarment.variants[0].id);
            }
        } else {
            setView('selection');
            setActiveVariantId(null);
        }
    }, [activeGarment, activeVariantId]);

    const handleGarmentSelect = (garmentId: string) => {
        dispatch({ type: 'SET_ACTIVE_FLAT_LAY_GARMENT', payload: garmentId });
    };

    const handleGenerateFlatLay = () => {
        if (!activeGarment || !activeVariantId) return;
        const allProps = Array.from(selectedProps);
        if (customProp.trim()) allProps.push(customProp.trim());
        logic.handleGenerateFlatLay({ background, layout, lighting, props: allProps, view: garmentView, variantId: activeVariantId });
    };
    
    const handleGenerateFeatures = () => {
        if (!activeGarment || !activeVariantId) return;
        logic.handleGenerateFeatureSpotlight(activeGarment, activeVariantId);
    };

    const handleViewFeature = (feature: FeatureSpotlight) => {
        dispatch({ type: 'VIEW_FEATURE_SPOTLIGHT', payload: feature });
    };

    const handleBackToSelection = () => {
        dispatch({ type: 'SET_ACTIVE_FLAT_LAY_GARMENT', payload: null });
    };

    const backgrounds = ['Plain White', 'White Wood Planks', 'Polished Concrete', 'Crinkled Linen Sheet', 'Marble Slab', 'Neutral Gray'];
    const layouts = ['Classic Flat', 'Neatly Folded', 'Casually Draped'];
    const lightings = ['Soft Natural Light', 'Hard Direct Sunlight', 'Clean Studio Light'];
    const commonProps = ['Sunglasses', 'Open Book', 'Coffee Cup', 'Plant Leaf'];

    const handlePropToggle = (prop: string) => {
        setSelectedProps(prev => {
            const newSet = new Set(prev);
            if (newSet.has(prop)) newSet.delete(prop); else newSet.add(prop);
            return newSet;
        });
    };

    const availableViews = useMemo(() => {
        if (!activeGarment || !activeVariantId) return [];
        const variant = activeGarment.variants.find(v => v.id === activeVariantId);
        if (!variant) return [];
        return Object.keys(variant.views).filter(v => (variant.views as any)[v as GarmentView]);
    }, [activeGarment, activeVariantId]);
    
    // Main Render Logic
    if (view === 'selection') {
        return (
            <div className="space-y-4">
                 <h2 className="text-xl font-serif tracking-wider text-textPrimary border-b border-borderLight pb-2">Select a Garment</h2>
                 <WardrobePanel 
                    wardrobe={wardrobe}
                    onGarmentSelect={(id, variantId) => handleGarmentSelect(id)} // Simplified for product studio
                    onUploadClick={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'addGarment', isOpen: true }})}
                    onEditClick={(id) => dispatch({ type: 'EDIT_GARMENT', payload: id })}
                    onDownload={onDownloadImage}
                />
            </div>
        );
    }

    if (!activeGarment) return null; // Should not happen if view is 'editor'
    
    return (
        <div className="space-y-4">
            <div className="flex items-center gap-3">
                <button onClick={handleBackToSelection} className="p-1.5 text-textSecondary hover:text-textPrimary rounded-full hover:bg-slate-100">
                    <ChevronLeftIcon className="w-5 h-5"/>
                </button>
                 <img src={activeGarment.variants.find(v => v.id === activeVariantId)?.views.front || activeGarment.variants[0].views.front} alt={activeGarment.name} className="w-12 h-12 object-cover rounded-md flex-shrink-0 bg-white border"/>
                <div>
                    <h2 className="text-xl font-serif tracking-wider text-textPrimary">{activeGarment.name}</h2>
                    <p className="text-xs text-textSecondary">{activeGarment.category} / {activeGarment.gender}</p>
                </div>
            </div>
            
             <div className="border-b border-border">
                <div className="flex items-center gap-2">
                    {(['Flat Lay', 'Features'] as EditorTab[]).map(tab => <TabButton key={tab} label={tab} isActive={activeTab === tab} onClick={() => setActiveTab(tab)} />)}
                </div>
            </div>
            
            <AnimatePresence mode="wait">
                <motion.div key={activeTab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }}>
                    {activeTab === 'Flat Lay' && (
                        <div className="space-y-4">
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="text-xs font-semibold text-textSecondary mb-1 block">Colorway</label>
                                    <CustomSelect options={activeGarment.variants.map(v => ({ value: v.id, label: v.colorName }))} value={activeVariantId!} onChange={v => setActiveVariantId(v)} disabled={isLoading} />
                                </div>
                                <div>
                                    <label className="text-xs font-semibold text-textSecondary mb-1 block">View</label>
                                    <CustomSelect options={availableViews.map(v => ({ value: v, label: v.charAt(0).toUpperCase() + v.slice(1) }))} value={garmentView} onChange={v => setGarmentView(v as GarmentView)} disabled={isLoading} />
                                </div>
                            </div>
                            <div>
                                <label className="text-xs font-semibold text-textSecondary mb-1 block">Layout</label>
                                <CustomSelect options={layouts.map(l => ({ value: l, label: l }))} value={layout} onChange={setLayout} disabled={isLoading} />
                            </div>
                            <div>
                                <label className="text-xs font-semibold text-textSecondary mb-1 block">Background</label>
                                <CustomSelect options={backgrounds.map(b => ({ value: b, label: b }))} value={background} onChange={setBackground} disabled={isLoading} />
                            </div>
                            <div>
                                <label className="text-xs font-semibold text-textSecondary mb-1 block">Lighting</label>
                                <CustomSelect options={lightings.map(l => ({ value: l, label: l }))} value={lighting} onChange={setLighting} disabled={isLoading} />
                            </div>
                            <div>
                                <label className="text-xs font-semibold text-textSecondary mb-2 block">Styling Props (Optional)</label>
                                <div className="p-3 bg-gray-50/80 rounded-lg border border-borderLight space-y-3">
                                    <div className="flex flex-wrap gap-2">
                                        {commonProps.map(prop => (
                                            <button key={prop} onClick={() => handlePropToggle(prop)} className={`px-3 py-1 text-xs font-semibold border rounded-full transition-colors ${selectedProps.has(prop) ? 'bg-accent text-white border-accent' : 'bg-white text-textSecondary border-borderLight hover:border-gray-400'}`}>
                                                {prop}
                                            </button>
                                        ))}
                                    </div>
                                    <input
                                        type="text"
                                        value={customProp}
                                        onChange={(e) => setCustomProp(e.target.value)}
                                        placeholder="Add other items, comma separated..."
                                        className="w-full px-3 py-2 bg-white border border-borderLight rounded-md focus:outline-none focus:ring-2 focus:ring-accent text-sm"
                                        disabled={isLoading}
                                    />
                                </div>
                            </div>

                            <div className="flex gap-2 items-center">
                                <button onClick={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'libraryDrawer', isOpen: true } })} className="flex-1 flex items-center justify-center gap-2 text-sm font-semibold p-3 bg-slate-100 rounded-lg hover:bg-slate-200 border border-border/60 transition-colors">
                                    <LayoutGridIcon className="w-4 h-4" />
                                    View Library
                                </button>
                                <button onClick={handleGenerateFlatLay} disabled={isLoading} className="flex-1 flex items-center justify-center gap-2 text-sm font-semibold p-3 bg-accent text-white rounded-lg hover:bg-accentHover disabled:bg-gray-400">
                                    <SparklesIcon className="w-4 h-4" />
                                    Generate
                                </button>
                            </div>
                        </div>
                    )}
                    {activeTab === 'Features' && (
                        <div className="space-y-4">
                            <div className="p-1 bg-gray-100 rounded-lg flex items-center gap-1">
                                <button onClick={() => setFeatureMode('Automatic')} className={`flex-1 text-sm font-semibold p-1.5 rounded-md transition-colors ${featureMode === 'Automatic' ? 'bg-white shadow-sm' : 'text-textSecondary'}`}>
                                    Automatic
                                </button>
                                <button onClick={() => setFeatureMode('Manual')} className={`flex-1 text-sm font-semibold p-1.5 rounded-md transition-colors ${featureMode === 'Manual' ? 'bg-white shadow-sm' : 'text-textSecondary'}`}>
                                    Manual
                                </button>
                            </div>
                            
                            {featureMode === 'Automatic' && (
                                <button onClick={handleGenerateFeatures} disabled={isLoading} className="w-full flex items-center justify-center gap-2 text-sm font-semibold p-3 bg-accent text-white rounded-lg hover:bg-accentHover disabled:bg-gray-400">
                                    {isLoading ? <Spinner /> : <SparklesIcon className="w-4 h-4" />}
                                    {garmentFeatures ? 'Regenerate All Features' : 'Generate Features with AI'}
                                </button>
                            )}
                            {featureMode === 'Manual' && (
                                <button onClick={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'detailSpotlight', isOpen: true } })} className="w-full flex items-center justify-center gap-2 text-sm font-semibold p-3 bg-slate-100 rounded-lg hover:bg-slate-200 border border-border/60 transition-colors">
                                    <PencilIcon className="w-4 h-4" />
                                    Create Detail Spotlight
                                </button>
                            )}

                            {isLoading && !garmentFeatures && (
                                <div className="text-center p-4">
                                    <Spinner />
                                    <p className="text-sm text-text-secondary mt-2">Analyzing garment...</p>
                                </div>
                            )}

                            {garmentFeatures && garmentFeatures.length > 0 && (
                                <div className="grid grid-cols-2 gap-3">
                                    {garmentFeatures.map(feature => (
                                        <FeatureCard key={feature.id} feature={feature} onView={() => handleViewFeature(feature)} onDownload={onDownloadImage} />
                                    ))}
                                </div>
                            )}

                        </div>
                    )}
                </motion.div>
            </AnimatePresence>
        </div>
    );
};

export default ProductStudioPanel;