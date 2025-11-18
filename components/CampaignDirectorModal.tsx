/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { WardrobeItem, SavedModel, CampaignShot, CampaignProject, ProductGarment, TextOverlay } from '../types';
import { XIcon, FilmIcon, PlusIcon, Trash2Icon, CheckCircle2Icon, ArrowRightIcon, ImageIcon, DownloadIcon, SparklesIcon, LayoutGridIcon, PencilIcon, DatabaseIcon, CameraIcon } from './icons';
import { AppAction } from '../state/appReducer';
import Spinner from './Spinner';
import { getRecommendedSize, getFriendlyErrorMessage } from '../lib/utils';
import { generateCampaignCaptions, analyzeStyleReference, analyzeShotReference } from '../services/geminiService';
import html2canvas from 'html2canvas';
import JSZip from 'jszip';
import saveAs from 'file-saver';

interface CampaignDirectorModalProps {
    isOpen: boolean;
    onClose: () => void;
    wardrobe: WardrobeItem[];
    savedModels: SavedModel[];
    onGenerateShot: (shot: CampaignShot, model: SavedModel, projectVibe: string) => Promise<string>;
    dispatch: React.Dispatch<AppAction>;
}

const STEPS = ['Setup', 'Wardrobe', 'Storyboard', 'Review'];

type SetupData = {
    name: string;
    vibe: string;
    modelId: string | null;
};

type WardrobeData = {
    heroItemId: string | null;
    stylingRackIds: Set<string>;
    primaryVariants: { [garmentId: string]: string }; // Maps garmentId to variantId
};

const SHOT_TEMPLATES = [
    { title: 'Hero Shot', type: 'Hero', description: 'Full body, dynamic pose, main product focus.' },
    { title: 'Detail Shot', type: 'Detail', description: 'Close up on fabric texture or key feature.' },
    { title: 'Lifestyle Context', type: 'Lifestyle', description: 'Candid moment, natural interaction with environment.' },
    { title: 'Flat Lay', type: 'Flat Lay', description: 'Product laid out on a surface with props.' },
];

const CampaignDirectorModal: React.FC<CampaignDirectorModalProps> = ({ isOpen, onClose, wardrobe, savedModels, onGenerateShot, dispatch }) => {
    const [currentStep, setCurrentStep] = useState(0);
    
    // State for different steps
    const [setupData, setSetupData] = useState<SetupData>({ name: '', vibe: '', modelId: null });
    const [wardrobeData, setWardrobeData] = useState<WardrobeData>({ heroItemId: null, stylingRackIds: new Set(), primaryVariants: {} });
    const [shots, setShots] = useState<CampaignShot[]>([]);
    const [activeShotId, setActiveShotId] = useState<string | null>(null);
    const [isGeneratingAll, setIsGeneratingAll] = useState(false);
    
    // AI Analysis State
    const [isAnalyzingVibe, setIsAnalyzingVibe] = useState(false);
    const [isAnalyzingShot, setIsAnalyzingShot] = useState(false);
    const vibeInputRef = useRef<HTMLInputElement>(null);
    const shotRefInputRef = useRef<HTMLInputElement>(null);
    
    // Review Phase State
    const [globalOverlay, setGlobalOverlay] = useState<TextOverlay>({
        id: 'default-overlay',
        heading: '',
        subheading: '',
        position: 'bottom-left',
        style: 'Minimal Sans',
        color: 'white',
        active: false
    });
    const [captions, setCaptions] = useState<{ technical: string; vibe: string; story: string; } | null>(null);
    const [isGeneratingCaptions, setIsGeneratingCaptions] = useState(false);
    const [previewFormat, setPreviewFormat] = useState<'Grid' | 'Portrait' | 'Story'>('Portrait');
    const [isExporting, setIsExporting] = useState(false);
    const reviewRefs = useRef<{ [key: string]: HTMLDivElement | null }>({});

    // State for Variant Popover
    const [activePopoverShotId, setActivePopoverShotId] = useState<string | null>(null);
    const [activePopoverGarmentId, setActivePopoverGarmentId] = useState<string | null>(null);


    // Reset when opening
    useEffect(() => {
        if (isOpen) {
            // Initialize with a default name if empty
            if (!setupData.name) {
                 setSetupData(prev => ({ ...prev, name: `Campaign ${new Date().toLocaleDateString()}`, modelId: savedModels[0]?.id || null }));
            }
        }
    }, [isOpen, savedModels]);

    const handleNext = () => {
        if (currentStep === 1) {
             // Initialize shots when moving from Wardrobe to Storyboard
             if (shots.length === 0) {
                 const initialShots: CampaignShot[] = SHOT_TEMPLATES.map((tpl, idx) => ({
                     id: `shot-${Date.now()}-${idx}`,
                     type: tpl.type as any,
                     title: tpl.title,
                     description: tpl.description,
                     assignedGarments: [], // Will be populated based on logic
                     status: 'empty'
                 }));
                 
                 // Auto-assign wardrobe to shots
                 const heroItem = wardrobe.find(w => w.id === wardrobeData.heroItemId);
                 const model = savedModels.find(m => m.id === setupData.modelId);
                 
                 if (heroItem && model) {
                    initialShots.forEach(shot => {
                         const assigned: ProductGarment[] = [];
                         // Hero item is in every shot
                         // Use primary variant if set, else first variant
                         const heroVariantId = wardrobeData.primaryVariants[heroItem.id] || heroItem.variants[0].id;

                         assigned.push({
                             garmentId: heroItem.id,
                             variantId: heroVariantId,
                             size: getRecommendedSize(model, heroItem) || 'M'
                         });
                         
                         // Add styling rack items to Hero and Lifestyle shots
                         if (shot.type === 'Hero' || shot.type === 'Lifestyle') {
                             wardrobeData.stylingRackIds.forEach(id => {
                                 const item = wardrobe.find(w => w.id === id);
                                 if (item) {
                                     const itemVariantId = wardrobeData.primaryVariants[item.id] || item.variants[0].id;
                                     assigned.push({
                                         garmentId: item.id,
                                         variantId: itemVariantId,
                                         size: getRecommendedSize(model, item) || 'M'
                                     });
                                 }
                             });
                         }
                         shot.assignedGarments = assigned;
                    });
                 }
                 setShots(initialShots);
             }
        }
        setCurrentStep(prev => Math.min(prev + 1, STEPS.length - 1));
    };

    const handleBack = () => setCurrentStep(prev => Math.max(prev - 1, 0));

    const toggleStylingItem = (id: string) => {
        setWardrobeData(prev => {
            const newSet = new Set(prev.stylingRackIds);
            if (newSet.has(id)) newSet.delete(id);
            else newSet.add(id);
            return { ...prev, stylingRackIds: newSet };
        });
    };
    
    const setPrimaryVariant = (garmentId: string, variantId: string) => {
        setWardrobeData(prev => ({
            ...prev,
            primaryVariants: { ...prev.primaryVariants, [garmentId]: variantId }
        }));
    };

    const updateShotVariant = (shotId: string, garmentId: string, variantId: string) => {
        setShots(prev => prev.map(shot => {
            if (shot.id === shotId) {
                const newAssigned = shot.assignedGarments.map(g => 
                    g.garmentId === garmentId ? { ...g, variantId } : g
                );
                return { ...shot, assignedGarments: newAssigned };
            }
            return shot;
        }));
        setActivePopoverGarmentId(null); // Close popover
        setActivePopoverShotId(null);
    };


    // --- AI Analysis Handlers ---
    
    const handleAnalyzeVibe = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        
        setIsAnalyzingVibe(true);
        try {
            const result = await analyzeStyleReference(file);
            setSetupData(prev => ({ 
                ...prev, 
                vibe: result.vibe,
                name: result.suggestedName || prev.name 
            }));
        } catch (err) {
            console.error(err);
            alert("Failed to analyze image.");
        } finally {
            setIsAnalyzingVibe(false);
            if (vibeInputRef.current) vibeInputRef.current.value = '';
        }
    };

    const handleAnalyzeShotRef = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !activeShotId) return;

        setIsAnalyzingShot(true);
        try {
            const result = await analyzeShotReference(file);
            setShots(prev => prev.map(s => s.id === activeShotId ? { ...s, description: result.visualPrompt } : s));
        } catch (err) {
            console.error(err);
            alert("Failed to analyze reference.");
        } finally {
            setIsAnalyzingShot(false);
            if (shotRefInputRef.current) shotRefInputRef.current.value = '';
        }
    };


    const handleGenerateSingleShot = async (shotId: string) => {
        const shot = shots.find(s => s.id === shotId);
        const model = savedModels.find(m => m.id === setupData.modelId);
        if (!shot || !model) return;

        setShots(prev => prev.map(s => s.id === shotId ? { ...s, status: 'generating' } : s));
        
        try {
            const imageUrl = await onGenerateShot(shot, model, setupData.vibe);
            setShots(prev => prev.map(s => s.id === shotId ? { ...s, status: 'done', imageUrl } : s));
        } catch (error) {
            console.error(getFriendlyErrorMessage(error, "Shot generation failed"));
            setShots(prev => prev.map(s => s.id === shotId ? { ...s, status: 'error' } : s));
        }
    };

    const handleGenerateAll = async () => {
        setIsGeneratingAll(true);
        // Sequentially generate to avoid rate limits
        for (const shot of shots) {
            if (shot.status !== 'done') {
                await handleGenerateSingleShot(shot.id);
            }
        }
        setIsGeneratingAll(false);
    };

    const handleGenerateCaptions = async () => {
        const garments = wardrobe.filter(w => w.id === wardrobeData.heroItemId || wardrobeData.stylingRackIds.has(w.id));
        if (garments.length === 0) return;
        
        setIsGeneratingCaptions(true);
        try {
            const result = await generateCampaignCaptions(garments, setupData.vibe);
            setCaptions(result);
        } catch (e) {
            console.error("Caption generation failed", getFriendlyErrorMessage(e, "Failed to generate captions"));
        } finally {
            setIsGeneratingCaptions(false);
        }
    };

    const handleSaveProject = () => {
        const project: CampaignProject = {
            id: `proj-${Date.now()}`,
            name: setupData.name,
            createdAt: new Date(),
            updatedAt: new Date(),
            heroItem: wardrobeData.heroItemId,
            stylingRack: Array.from(wardrobeData.stylingRackIds),
            modelId: setupData.modelId,
            vibe: setupData.vibe,
            shots: shots,
            globalOverlay: globalOverlay,
            captions: captions || undefined,
        };
        dispatch({ type: 'SAVE_CAMPAIGN_PROJECT', payload: project });
        alert("Campaign saved successfully!");
    };

    const handleExport = async () => {
        setIsExporting(true);
        const zip = new JSZip();
        
        try {
            // 1. Add Raw Images
            const rawFolder = zip.folder("raw_images");
            const completedShots = shots.filter(s => s.status === 'done' && s.imageUrl);
            
            for (let i = 0; i < completedShots.length; i++) {
                const shot = completedShots[i];
                if (shot.imageUrl) {
                    const response = await fetch(shot.imageUrl);
                    const blob = await response.blob();
                    rawFolder?.file(`${shot.type}_${i+1}.png`, blob);
                }
            }

            // 2. Add Branded Images (Burned in)
            if (globalOverlay.active) {
                const brandedFolder = zip.folder("branded_images");
                for (let i = 0; i < completedShots.length; i++) {
                    const shot = completedShots[i];
                    const ref = reviewRefs.current[shot.id];
                    if (ref) {
                        try {
                            const canvas = await html2canvas(ref, { 
                                useCORS: true, 
                                scale: 2, // High res
                                backgroundColor: null 
                            });
                            const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
                            if (blob) brandedFolder?.file(`${shot.type}_branded_${i+1}.png`, blob);
                        } catch (e) {
                            console.error("Failed to render branded image", e);
                        }
                    }
                }
            }

            // 3. Add Captions
            if (captions) {
                const captionText = `
CAMPAIGN: ${setupData.name}
VIBE: ${setupData.vibe}

OPTION 1: TECHNICAL
${captions.technical}

OPTION 2: VIBE
${captions.vibe}

OPTION 3: STORY
${captions.story}
                `;
                zip.file("captions.txt", captionText);
            }

            // 4. Download
            const content = await zip.generateAsync({ type: "blob" });
            saveAs(content, `${setupData.name.replace(/\s+/g, '_')}_campaign_assets.zip`);
        } catch (err) {
            console.error("Export failed", getFriendlyErrorMessage(err as any, "Failed to export campaign assets"));
        } finally {
            setIsExporting(false);
        }
    };


    // --- Render Helpers ---

    const renderSetupStep = () => (
        <div className="space-y-6 max-w-xl mx-auto mt-8">
            <div>
                <label className="block text-sm font-semibold text-textPrimary mb-1">Campaign Name</label>
                <input
                    type="text"
                    value={setupData.name}
                    onChange={e => setSetupData(d => ({ ...d, name: e.target.value }))}
                    className="w-full px-4 py-2 bg-white border border-borderLight rounded-lg focus:outline-none focus:ring-2 focus:ring-accent"
                />
            </div>
            <div>
                <div className="flex justify-between items-center mb-1">
                    <label className="block text-sm font-semibold text-textPrimary">Art Direction / Vibe</label>
                    <input type="file" ref={vibeInputRef} className="hidden" onChange={handleAnalyzeVibe} accept="image/*" />
                    <button 
                        onClick={() => vibeInputRef.current?.click()} 
                        disabled={isAnalyzingVibe}
                        className="text-xs font-semibold text-accent hover:underline flex items-center gap-1"
                    >
                        {isAnalyzingVibe ? <Spinner className="w-3 h-3"/> : <SparklesIcon className="w-3 h-3"/>}
                        {isAnalyzingVibe ? 'Analyzing...' : 'Analyze Reference Image'}
                    </button>
                </div>
                <textarea
                    value={setupData.vibe}
                    onChange={e => setSetupData(d => ({ ...d, vibe: e.target.value }))}
                    placeholder="e.g., Urban Minimalist, Golden Hour, High Contrast, Future Tech..."
                    className="w-full h-24 px-4 py-2 bg-white border border-borderLight rounded-lg focus:outline-none focus:ring-2 focus:ring-accent resize-none"
                />
            </div>
            <div>
                <label className="block text-sm font-semibold text-textPrimary mb-2">Select Model</label>
                <div className="grid grid-cols-3 gap-4">
                    {savedModels.map(model => (
                        <button
                            key={model.id}
                            onClick={() => setSetupData(d => ({ ...d, modelId: model.id }))}
                            className={`relative aspect-[2/3] rounded-lg overflow-hidden border-2 transition-all ${setupData.modelId === model.id ? 'border-accent ring-2 ring-accent/20' : 'border-borderLight hover:border-gray-300'}`}
                        >
                            <img src={model.imageUrl} className="w-full h-full object-cover" alt={model.name} />
                            <div className="absolute bottom-0 left-0 right-0 bg-black/60 text-white text-xs p-1 truncate text-center">
                                {model.name}
                            </div>
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );

    const renderWardrobeStep = () => (
        <div className="space-y-6 max-w-5xl mx-auto mt-8">
            <div className="grid grid-cols-2 gap-8">
                {/* Hero Selection */}
                <div>
                    <h3 className="text-lg font-serif text-textPrimary mb-4 flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-accent text-white text-xs flex items-center justify-center">1</span>
                        Select Hero Item
                    </h3>
                    <div className="grid grid-cols-3 gap-3">
                        {wardrobe.map(item => {
                            const primaryVariantId = wardrobeData.primaryVariants[item.id] || item.variants[0].id;
                            const primaryVariant = item.variants.find(v => v.id === primaryVariantId);
                            return (
                                <div key={item.id} className="relative group">
                                    <button
                                        onClick={() => setWardrobeData(d => ({ ...d, heroItemId: item.id }))}
                                        className={`relative w-full aspect-square rounded-lg overflow-hidden border-2 transition-all ${wardrobeData.heroItemId === item.id ? 'border-accent ring-2 ring-accent/20' : 'border-borderLight hover:border-gray-300'}`}
                                    >
                                        <img src={primaryVariant?.views.front} className="w-full h-full object-cover bg-gray-50" alt={item.name} />
                                        {wardrobeData.heroItemId === item.id && <div className="absolute top-1 right-1 bg-accent text-white p-1 rounded-full"><CheckCircle2Icon className="w-3 h-3"/></div>}
                                    </button>
                                    {/* Variant Swatches */}
                                    {item.variants.length > 1 && (
                                        <div className="flex justify-center gap-1 mt-1">
                                            {item.variants.map(v => (
                                                <button 
                                                    key={v.id} 
                                                    onClick={(e) => { e.stopPropagation(); setPrimaryVariant(item.id, v.id); }}
                                                    className={`w-3 h-3 rounded-full border ${primaryVariantId === v.id ? 'border-black scale-110' : 'border-gray-300'}`}
                                                    style={{ backgroundColor: 'gray' /* Placeholder for color code if available, otherwise use image */ }}
                                                    title={v.colorName}
                                                >
                                                   {/* Use tiny image if no color code */}
                                                   <img src={v.views.front} className="w-full h-full rounded-full object-cover" />
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
                
                {/* Styling Selection */}
                <div>
                    <h3 className="text-lg font-serif text-textPrimary mb-4 flex items-center gap-2">
                         <span className="w-6 h-6 rounded-full bg-gray-800 text-white text-xs flex items-center justify-center">2</span>
                        Styling Rack
                    </h3>
                    <div className="grid grid-cols-3 gap-3">
                        {wardrobe.filter(i => i.id !== wardrobeData.heroItemId).map(item => {
                             const primaryVariantId = wardrobeData.primaryVariants[item.id] || item.variants[0].id;
                             const primaryVariant = item.variants.find(v => v.id === primaryVariantId);
                             return (
                                <div key={item.id}>
                                    <button
                                        onClick={() => toggleStylingItem(item.id)}
                                        className={`relative w-full aspect-square rounded-lg overflow-hidden border-2 transition-all ${wardrobeData.stylingRackIds.has(item.id) ? 'border-gray-800' : 'border-borderLight hover:border-gray-300'}`}
                                    >
                                        <img src={primaryVariant?.views.front} className="w-full h-full object-cover bg-gray-50" alt={item.name} />
                                        {wardrobeData.stylingRackIds.has(item.id) && <div className="absolute top-1 right-1 bg-gray-800 text-white p-1 rounded-full"><CheckCircle2Icon className="w-3 h-3"/></div>}
                                    </button>
                                      {/* Variant Swatches */}
                                      {item.variants.length > 1 && (
                                        <div className="flex justify-center gap-1 mt-1">
                                            {item.variants.map(v => (
                                                <button 
                                                    key={v.id} 
                                                    onClick={(e) => { e.stopPropagation(); setPrimaryVariant(item.id, v.id); }}
                                                    className={`w-3 h-3 rounded-full border ${primaryVariantId === v.id ? 'border-black scale-110' : 'border-gray-300'}`}
                                                    title={v.colorName}
                                                >
                                                   <img src={v.views.front} className="w-full h-full rounded-full object-cover" />
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>
        </div>
    );

    const renderStoryboardStep = () => (
        <div className="flex h-full gap-6 pt-4">
             {/* Shot List */}
             <div className="flex-grow flex flex-col gap-4">
                 <div className="flex justify-between items-center">
                     <h3 className="text-xl font-serif text-textPrimary">Shot List</h3>
                     <button onClick={handleGenerateAll} disabled={isGeneratingAll} className="bg-accent text-white px-4 py-2 rounded-full font-semibold text-sm hover:bg-accentHover disabled:opacity-50 flex items-center gap-2">
                         {isGeneratingAll ? <Spinner className="w-4 h-4"/> : <FilmIcon className="w-4 h-4"/>}
                         {isGeneratingAll ? 'Rolling Camera...' : 'Generate All Shots'}
                     </button>
                 </div>
                 <div className="flex-grow overflow-y-auto space-y-3 pr-2 pb-20">
                     {shots.map((shot, index) => (
                         <div 
                            key={shot.id} 
                            onClick={() => setActiveShotId(shot.id)}
                            className={`flex items-start gap-4 p-3 rounded-xl border cursor-pointer transition-all relative ${activeShotId === shot.id ? 'border-accent bg-accent/5' : 'border-borderLight bg-white hover:border-gray-300'}`}
                         >
                             <div className="w-32 h-32 flex-shrink-0 bg-gray-100 rounded-lg overflow-hidden border border-borderLight relative">
                                 {shot.status === 'done' ? (
                                     <img src={shot.imageUrl} className="w-full h-full object-cover" alt={shot.title} />
                                 ) : shot.status === 'generating' ? (
                                     <div className="absolute inset-0 flex items-center justify-center"><Spinner/></div>
                                 ) : (
                                     <div className="absolute inset-0 flex items-center justify-center text-textSecondary text-xs">Empty</div>
                                 )}
                             </div>
                             <div className="flex-grow">
                                 <div className="flex justify-between items-start">
                                     <div>
                                        <h4 className="font-semibold text-textPrimary">{shot.title}</h4>
                                        <span className="text-xs font-mono text-textSecondary bg-gray-100 px-1.5 py-0.5 rounded">{shot.type}</span>
                                     </div>
                                     <button onClick={(e) => { e.stopPropagation(); setShots(s => s.filter(x => x.id !== shot.id)); }} className="p-1 text-textSecondary hover:text-destructive"><Trash2Icon className="w-4 h-4"/></button>
                                 </div>
                                 <p className="text-sm text-textSecondary mt-2 line-clamp-2">{shot.description}</p>
                                 
                                 {/* Assigned Garments with Variant Popover */}
                                 <div className="mt-3 flex gap-2 flex-wrap">
                                     {shot.assignedGarments.map(g => {
                                         const item = wardrobe.find(w => w.id === g.garmentId);
                                         const variant = item?.variants.find(v => v.id === g.variantId);
                                         
                                         if (!item || !variant) return null;
                                         
                                         const isPopoverOpen = activePopoverShotId === shot.id && activePopoverGarmentId === item.id;
                                         
                                         return (
                                             <div key={g.garmentId} className="relative">
                                                 <button 
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        if (item.variants.length > 1) {
                                                            setActivePopoverShotId(shot.id);
                                                            setActivePopoverGarmentId(item.id);
                                                        }
                                                    }}
                                                    className="relative w-8 h-8 rounded-full border border-white shadow-sm overflow-hidden hover:scale-110 transition-transform"
                                                    title={`${item.name} - ${variant.colorName} (Click to change)`}
                                                >
                                                     <img src={variant.views.front} className="w-full h-full object-cover" alt={item.name} />
                                                     {item.variants.length > 1 && <div className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-white rounded-full flex items-center justify-center"><div className="w-1.5 h-1.5 bg-gray-500 rounded-full"/></div>}
                                                 </button>
                                                 
                                                 {/* Variant Popover */}
                                                 <AnimatePresence>
                                                     {isPopoverOpen && (
                                                         <motion.div 
                                                            initial={{ opacity: 0, scale: 0.9, y: 5 }}
                                                            animate={{ opacity: 1, scale: 1, y: 0 }}
                                                            exit={{ opacity: 0, scale: 0.9, y: 5 }}
                                                            className="absolute top-full left-0 mt-2 bg-white border border-borderLight rounded-lg shadow-xl p-2 z-20 flex gap-1 min-w-max"
                                                            onClick={(e) => e.stopPropagation()}
                                                         >
                                                             {item.variants.map(v => (
                                                                 <button 
                                                                    key={v.id}
                                                                    onClick={() => updateShotVariant(shot.id, item.id, v.id)}
                                                                    className={`w-8 h-8 rounded-md border ${v.id === variant.id ? 'border-accent ring-1 ring-accent' : 'border-gray-200 hover:border-gray-400'} overflow-hidden`}
                                                                    title={v.colorName}
                                                                >
                                                                     <img src={v.views.front} className="w-full h-full object-cover" />
                                                                 </button>
                                                             ))}
                                                             <button onClick={() => { setActivePopoverGarmentId(null); setActivePopoverShotId(null); }} className="absolute -top-2 -right-2 bg-white rounded-full border shadow-sm p-0.5"><XIcon className="w-3 h-3"/></button>
                                                         </motion.div>
                                                     )}
                                                 </AnimatePresence>
                                             </div>
                                         );
                                     })}
                                 </div>
                             </div>
                             <div className="flex flex-col gap-2 justify-center self-center">
                                 {shot.status !== 'generating' && (
                                     <button onClick={(e) => { e.stopPropagation(); handleGenerateSingleShot(shot.id); }} className="p-2 rounded-full bg-gray-100 hover:bg-accent hover:text-white transition-colors">
                                         <ArrowRightIcon className="w-4 h-4"/>
                                     </button>
                                 )}
                             </div>
                         </div>
                     ))}
                     <button 
                        onClick={() => setShots(prev => [...prev, { id: `shot-${Date.now()}`, type: 'Lifestyle', title: 'New Shot', description: '', assignedGarments: [], status: 'empty' }])}
                        className="w-full py-3 border-2 border-dashed border-borderLight rounded-xl text-textSecondary hover:text-textPrimary hover:border-gray-400 font-semibold flex items-center justify-center gap-2"
                    >
                         <PlusIcon className="w-4 h-4"/> Add Shot
                     </button>
                 </div>
             </div>

             {/* Shot Editor Sidebar */}
             <div className="w-80 flex-shrink-0 bg-gray-50 border-l border-borderLight p-4 overflow-y-auto">
                 {activeShotId ? (
                     <div className="space-y-4">
                         <h4 className="font-serif text-lg text-textPrimary">Shot Settings</h4>
                         {(() => {
                             const shot = shots.find(s => s.id === activeShotId);
                             if (!shot) return null;
                             return (
                                 <>
                                     <div>
                                         <label className="block text-xs font-semibold text-textSecondary mb-1">Title</label>
                                         <input 
                                            type="text" 
                                            value={shot.title} 
                                            onChange={(e) => setShots(prev => prev.map(s => s.id === activeShotId ? { ...s, title: e.target.value } : s))}
                                            className="w-full px-3 py-2 bg-white border rounded-md text-sm"
                                        />
                                     </div>
                                     <div>
                                        <div className="flex justify-between items-center mb-1">
                                            <label className="block text-xs font-semibold text-textSecondary">Visual Prompt</label>
                                            <input type="file" ref={shotRefInputRef} className="hidden" onChange={handleAnalyzeShotRef} accept="image/*" />
                                            <button 
                                                onClick={() => shotRefInputRef.current?.click()} 
                                                disabled={isAnalyzingShot}
                                                className="text-[10px] font-semibold text-accent hover:underline flex items-center gap-1"
                                            >
                                                {isAnalyzingShot ? <Spinner className="w-3 h-3"/> : <CameraIcon className="w-3 h-3"/>}
                                                Upload Ref
                                            </button>
                                        </div>
                                         <textarea 
                                            value={shot.description} 
                                            onChange={(e) => setShots(prev => prev.map(s => s.id === activeShotId ? { ...s, description: e.target.value } : s))}
                                            className="w-full h-24 px-3 py-2 bg-white border rounded-md text-sm resize-none"
                                        />
                                     </div>
                                     <div>
                                         <label className="block text-xs font-semibold text-textSecondary mb-2">Assigned Items</label>
                                         <div className="grid grid-cols-4 gap-2">
                                             {wardrobe.filter(w => w.id === wardrobeData.heroItemId || wardrobeData.stylingRackIds.has(w.id)).map(item => {
                                                 const isAssigned = shot.assignedGarments.some(g => g.garmentId === item.id);
                                                 const variantId = shot.assignedGarments.find(g => g.garmentId === item.id)?.variantId || item.variants[0].id;
                                                 const variant = item.variants.find(v => v.id === variantId);
                                                 
                                                 return (
                                                     <button 
                                                        key={item.id}
                                                        onClick={() => {
                                                            const newAssigned = isAssigned 
                                                                ? shot.assignedGarments.filter(g => g.garmentId !== item.id)
                                                                : [...shot.assignedGarments, { garmentId: item.id, variantId: wardrobeData.primaryVariants[item.id] || item.variants[0].id, size: 'M' }];
                                                            setShots(prev => prev.map(s => s.id === activeShotId ? { ...s, assignedGarments: newAssigned } : s));
                                                        }}
                                                        className={`aspect-square rounded-md border-2 overflow-hidden ${isAssigned ? 'border-accent' : 'border-transparent opacity-50'}`}
                                                     >
                                                         <img src={variant?.views.front} className="w-full h-full object-cover" alt={item.name} />
                                                     </button>
                                                 );
                                             })}
                                         </div>
                                     </div>
                                 </>
                             );
                         })()}
                     </div>
                 ) : (
                     <div className="h-full flex flex-col items-center justify-center text-textSecondary text-center">
                         <ImageIcon className="w-8 h-8 mb-2 opacity-50"/>
                         <p className="text-sm">Select a shot to edit details</p>
                     </div>
                 )}
             </div>
        </div>
    );

    const renderReviewStep = () => {
        const finishedShots = shots.filter(s => s.status === 'done' && s.imageUrl);
        
        const getPositionClass = (pos: string) => {
            switch(pos) {
                case 'top-left': return 'top-4 left-4 text-left';
                case 'top-center': return 'top-4 left-1/2 -translate-x-1/2 text-center';
                case 'top-right': return 'top-4 right-4 text-right';
                case 'center-left': return 'top-1/2 -translate-y-1/2 left-4 text-left';
                case 'center': return 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-center';
                case 'center-right': return 'top-1/2 -translate-y-1/2 right-4 text-right';
                case 'bottom-left': return 'bottom-4 left-4 text-left';
                case 'bottom-center': return 'bottom-4 left-1/2 -translate-x-1/2 text-center';
                case 'bottom-right': return 'bottom-4 right-4 text-right';
                default: return 'bottom-4 left-4 text-left';
            }
        };
        
        const getFontClass = (style: string) => {
            switch(style) {
                case 'Bold Serif': return 'font-serif font-bold tracking-wide';
                case 'Streetwear': return 'font-sans font-black tracking-tighter uppercase italic';
                case 'Editorial': return 'font-serif italic font-light tracking-widest';
                case 'Minimal Sans': default: return 'font-sans font-medium tracking-normal';
            }
        };

        return (
            <div className="flex h-full">
                {/* Light Table (Canvas) */}
                <div className="flex-grow bg-gray-100 p-8 overflow-y-auto flex items-center justify-center">
                    <div className={`grid gap-6 w-full max-w-5xl transition-all duration-300 ${previewFormat === 'Grid' ? 'grid-cols-3' : previewFormat === 'Story' ? 'grid-cols-3' : 'grid-cols-2'}`}>
                        {finishedShots.map(shot => (
                            <div 
                                key={shot.id}
                                ref={el => reviewRefs.current[shot.id] = el} 
                                className={`relative bg-white shadow-lg overflow-hidden group ${previewFormat === 'Story' ? 'aspect-[9/16]' : previewFormat === 'Portrait' ? 'aspect-[4/5]' : 'aspect-square'}`}
                            >
                                <img src={shot.imageUrl} className="w-full h-full object-cover" alt={shot.title} />
                                {globalOverlay.active && (
                                    <div className={`absolute ${getPositionClass(globalOverlay.position)} z-10 pointer-events-none`}>
                                        <h2 className={`text-2xl md:text-3xl ${getFontClass(globalOverlay.style)} ${globalOverlay.color === 'white' ? 'text-white' : 'text-black'}`} style={{ textShadow: '0 2px 10px rgba(0,0,0,0.2)' }}>
                                            {globalOverlay.heading}
                                        </h2>
                                        {globalOverlay.subheading && (
                                            <p className={`text-xs md:text-sm mt-1 uppercase tracking-widest opacity-90 ${globalOverlay.color === 'white' ? 'text-white' : 'text-black'}`}>
                                                {globalOverlay.subheading}
                                            </p>
                                        )}
                                    </div>
                                )}
                            </div>
                        ))}
                        {finishedShots.length === 0 && (
                            <div className="col-span-full text-center text-textSecondary py-20">
                                <p>No shots generated yet. Go back to Storyboard to roll the camera.</p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Brand Inspector (Sidebar) */}
                <div className="w-80 flex-shrink-0 bg-white border-l border-borderLight p-5 overflow-y-auto shadow-xl z-10 flex flex-col gap-6">
                    <div>
                        <h3 className="font-serif text-xl text-textPrimary mb-4">Brand Inspector</h3>
                        
                        {/* Format Toggle */}
                        <div className="mb-6">
                            <label className="text-xs font-bold text-textSecondary uppercase mb-2 block">Preview Format</label>
                            <div className="flex bg-gray-100 p-1 rounded-lg">
                                {(['Grid', 'Portrait', 'Story'] as const).map(fmt => (
                                    <button 
                                        key={fmt}
                                        onClick={() => setPreviewFormat(fmt)}
                                        className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all ${previewFormat === fmt ? 'bg-white shadow-sm text-accent' : 'text-textSecondary'}`}
                                    >
                                        {fmt}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Typography Layer */}
                        <div className="mb-6 space-y-3">
                            <div className="flex justify-between items-center">
                                <label className="text-xs font-bold text-textSecondary uppercase">Typography Layer</label>
                                <input type="checkbox" className="toggle-checkbox scale-75" checked={globalOverlay.active} onChange={e => setGlobalOverlay(o => ({ ...o, active: e.target.checked }))} />
                            </div>
                            
                            {globalOverlay.active && (
                                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} className="space-y-3 overflow-hidden">
                                    <input 
                                        type="text" 
                                        placeholder="HEADLINE" 
                                        value={globalOverlay.heading}
                                        onChange={e => setGlobalOverlay(o => ({ ...o, heading: e.target.value }))}
                                        className="w-full px-3 py-2 border rounded text-sm font-bold"
                                    />
                                    <input 
                                        type="text" 
                                        placeholder="Subheading" 
                                        value={globalOverlay.subheading}
                                        onChange={e => setGlobalOverlay(o => ({ ...o, subheading: e.target.value }))}
                                        className="w-full px-3 py-2 border rounded text-xs"
                                    />
                                    
                                    <div className="grid grid-cols-2 gap-2">
                                        <select 
                                            value={globalOverlay.style} 
                                            onChange={e => setGlobalOverlay(o => ({ ...o, style: e.target.value as TextOverlay['style'] }))}
                                            className="px-2 py-1.5 border rounded text-xs bg-white"
                                        >
                                            <option>Minimal Sans</option>
                                            <option>Bold Serif</option>
                                            <option>Streetwear</option>
                                            <option>Editorial</option>
                                        </select>
                                        <select 
                                            value={globalOverlay.color} 
                                            onChange={e => setGlobalOverlay(o => ({ ...o, color: e.target.value as TextOverlay['color'] }))}
                                            className="px-2 py-1.5 border rounded text-xs bg-white"
                                        >
                                            <option value="white">White Text</option>
                                            <option value="black">Black Text</option>
                                        </select>
                                    </div>

                                    <div>
                                        <label className="text-[10px] font-bold text-textSecondary uppercase mb-1 block">Position</label>
                                        <div className="grid grid-cols-3 gap-1 w-24 mx-auto">
                                            {['top-left', 'top-center', 'top-right', 'center-left', 'center', 'center-right', 'bottom-left', 'bottom-center', 'bottom-right'].map(pos => (
                                                <button 
                                                    key={pos}
                                                    onClick={() => setGlobalOverlay(o => ({ ...o, position: pos as any }))}
                                                    className={`w-7 h-7 border rounded hover:bg-gray-100 ${globalOverlay.position === pos ? 'bg-accent text-white hover:bg-accent' : 'bg-white'}`}
                                                />
                                            ))}
                                        </div>
                                    </div>
                                </motion.div>
                            )}
                        </div>

                        {/* Smart Captions */}
                        <div className="mb-6">
                             <label className="text-xs font-bold text-textSecondary uppercase mb-2 block">Smart Captions</label>
                             {!captions ? (
                                 <button 
                                    onClick={handleGenerateCaptions} 
                                    disabled={isGeneratingCaptions}
                                    className="w-full py-2 border border-accent text-accent rounded-lg text-xs font-bold hover:bg-accent/5 flex items-center justify-center gap-2"
                                >
                                     {isGeneratingCaptions ? <Spinner className="w-3 h-3"/> : <SparklesIcon className="w-3 h-3"/>}
                                     Generate Options
                                 </button>
                             ) : (
                                 <div className="space-y-2">
                                     {Object.entries(captions).map(([key, text]) => (
                                         <div key={key} className="p-2 bg-gray-50 rounded border border-borderLight text-xs">
                                             <span className="font-bold uppercase text-[10px] text-textSecondary block mb-1">{key}</span>
                                             <p className="text-textPrimary">{text}</p>
                                             <button 
                                                onClick={() => navigator.clipboard.writeText(text)}
                                                className="mt-1 text-accent hover:underline text-[10px]"
                                            >
                                                Copy
                                            </button>
                                         </div>
                                     ))}
                                 </div>
                             )}
                        </div>
                    </div>

                    <div className="mt-auto space-y-3 pt-4 border-t border-borderLight">
                        <button 
                            onClick={handleSaveProject}
                            className="w-full py-3 bg-gray-900 text-white rounded-lg font-bold text-sm hover:bg-black flex items-center justify-center gap-2"
                        >
                            <DatabaseIcon className="w-4 h-4"/> Save Project
                        </button>
                        <button 
                            onClick={handleExport}
                            disabled={isExporting || finishedShots.length === 0}
                            className="w-full py-3 bg-accent text-white rounded-lg font-bold text-sm hover:bg-accentHover disabled:bg-gray-300 flex items-center justify-center gap-2"
                        >
                            {isExporting ? <Spinner className="w-4 h-4 text-white"/> : <DownloadIcon className="w-4 h-4"/>}
                            Download Assets (ZIP)
                        </button>
                    </div>
                </div>
            </div>
        );
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4"
                >
                    <motion.div
                        initial={{ scale: 0.95, y: 20 }}
                        animate={{ scale: 1, y: 0 }}
                        exit={{ scale: 0.95, y: 20 }}
                        className="bg-white rounded-2xl w-full max-w-7xl h-[90vh] flex flex-col shadow-2xl overflow-hidden"
                    >
                        {/* Header */}
                        <div className="flex-shrink-0 p-4 border-b border-borderLight flex items-center justify-between bg-white z-10">
                            <div className="flex items-center gap-4">
                                <h2 className="text-2xl font-serif tracking-wider text-textPrimary">Campaign Director</h2>
                                <div className="h-6 w-px bg-borderLight"/>
                                <nav className="flex gap-1">
                                    {STEPS.map((step, i) => (
                                        <div key={step} className={`flex items-center ${i > 0 ? 'ml-2' : ''}`}>
                                            <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${i === currentStep ? 'bg-accent text-white' : i < currentStep ? 'bg-green-500 text-white' : 'bg-gray-200 text-gray-500'}`}>
                                                {i < currentStep ? '✓' : i + 1}
                                            </div>
                                            <span className={`ml-2 text-sm font-medium ${i === currentStep ? 'text-textPrimary' : 'text-textSecondary'}`}>{step}</span>
                                            {i < STEPS.length - 1 && <div className="w-8 h-0.5 bg-gray-200 ml-2"/>}
                                        </div>
                                    ))}
                                </nav>
                            </div>
                            <button onClick={onClose} className="p-2 rounded-full hover:bg-gray-100"><XIcon className="w-6 h-6"/></button>
                        </div>

                        {/* Main Content */}
                        <div className="flex-grow overflow-hidden bg-slate-50/50 relative">
                            <AnimatePresence mode="wait">
                                <motion.div
                                    key={currentStep}
                                    initial={{ opacity: 0, x: 20 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    exit={{ opacity: 0, x: -20 }}
                                    className="h-full overflow-hidden" // Changed from p-6 overflow-y-auto to h-full to let sub-components handle scroll
                                >
                                    {currentStep === 0 && <div className="h-full overflow-y-auto p-6">{renderSetupStep()}</div>}
                                    {currentStep === 1 && <div className="h-full overflow-y-auto p-6">{renderWardrobeStep()}</div>}
                                    {currentStep === 2 && <div className="h-full overflow-hidden p-6">{renderStoryboardStep()}</div>}
                                    {currentStep === 3 && renderReviewStep()}
                                </motion.div>
                            </AnimatePresence>
                        </div>

                        {/* Footer Controls - Only show on first 3 steps, Review has its own controls */}
                        {currentStep < 3 && (
                            <div className="flex-shrink-0 p-4 border-t border-borderLight bg-white flex justify-between items-center">
                                <button 
                                    onClick={handleBack} 
                                    disabled={currentStep === 0} 
                                    className="px-6 py-2 rounded-lg text-sm font-semibold text-textSecondary hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    Back
                                </button>
                                <button 
                                    onClick={handleNext} 
                                    className="px-8 py-2.5 rounded-lg text-sm font-bold bg-accent text-white hover:bg-accentHover disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center gap-2"
                                >
                                    {currentStep === 2 ? 'Finish & Review' : 'Next Step'} <ArrowRightIcon className="w-4 h-4"/>
                                </button>
                            </div>
                        )}
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export default CampaignDirectorModal;
