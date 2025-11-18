/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { WardrobeItem, MarketingCopy, VisualFeature } from '../types';
import type { AppAction, AppState } from '../state/appReducer';
import type { useAppLogic } from '../hooks/useAppLogic';
import { ChevronLeftIcon, PencilIcon, CopyIcon, CheckIcon, RotateCcwIcon, EyeIcon, DownloadIcon, SparklesIcon } from './icons';
import TabButton from './TabButton';
import Accordion from './Accordion';
import Spinner from './Spinner';

interface ProductHubProps {
    garmentId: string;
    state: AppState;
    dispatch: React.Dispatch<AppAction>;
    logic: ReturnType<typeof useAppLogic>;
    onDownloadImage: (url: string, filename: string) => void;
}

type ImageTab = 'Model Images' | 'Flat Lays' | 'Marketing Images';

const ImageGrid: React.FC<{ images: { url: string; id: string }[], onImageClick: (url: string) => void }> = ({ images, onImageClick }) => (
    <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {images.map(({ url, id }) => (
            <div key={id} className="relative group aspect-square">
                <img src={url} alt="Garment usage" className="w-full h-full object-cover rounded-lg bg-gray-100 border" />
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg flex items-center justify-center">
                    <button onClick={() => onImageClick(url)} className="p-2 text-white hover:text-yellow-300">
                        <EyeIcon className="w-6 h-6" />
                    </button>
                </div>
            </div>
        ))}
    </div>
);

const CopyButton: React.FC<{ textToCopy: string }> = ({ textToCopy }) => {
    const [copied, setCopied] = useState(false);
    const handleCopy = (e: React.MouseEvent) => {
        e.stopPropagation();
        navigator.clipboard.writeText(textToCopy);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };
    return (
        <button onClick={handleCopy} className="text-accent hover:text-accentHover p-1 rounded-md hover:bg-accent-soft" aria-label="Copy text">
            {copied ? <CheckIcon className="w-4 h-4" /> : <CopyIcon className="w-4 h-4" />}
        </button>
    );
};

const ProductHub: React.FC<ProductHubProps> = ({ garmentId, state, dispatch, logic, onDownloadImage }) => {
    const { wardrobe, products, flatLayLibrary, campaignMediaHistory, marketingCopyLibrary } = state;
    const [activeTab, setActiveTab] = useState<ImageTab>('Model Images');
    const [activeVariantId, setActiveVariantId] = useState<string | null>(null);

    const garment = useMemo(() => wardrobe.find(item => item.id === garmentId), [garmentId, wardrobe]);

    useEffect(() => {
        if (garment && garment.variants.length > 0) {
            const currentVariantExists = garment.variants.some(v => v.id === activeVariantId);
            if (!currentVariantExists) {
                setActiveVariantId(garment.variants[0].id);
            }
        } else {
            setActiveVariantId(null);
        }
    }, [garment, activeVariantId]);
    
    const activeVariant = useMemo(() => {
        if (!garment || !activeVariantId) return null;
        return garment.variants.find(v => v.id === activeVariantId);
    }, [garment, activeVariantId]);

    const { displayedKit, isInherited, mainGarment } = useMemo(() => {
        if (!garment) return { displayedKit: undefined, isInherited: false, mainGarment: undefined };
        
        const mainGarmentId = garment.styleGroupId || garment.id;
        const mainGarment = wardrobe.find(item => item.id === mainGarmentId);

        const kitForThisGarment = marketingCopyLibrary[garment.id];
        const kitForMainGarment = marketingCopyLibrary[mainGarmentId];

        return {
            displayedKit: kitForThisGarment || kitForMainGarment,
            isInherited: !kitForThisGarment && !!kitForMainGarment,
            mainGarment: mainGarment
        };
    }, [garment, wardrobe, marketingCopyLibrary]);

    useEffect(() => {
        if (mainGarment && !displayedKit) {
            logic.handleGenerateMarketingCopy(mainGarment);
        }
    }, [mainGarment, displayedKit, logic]);

    const styleGroup = useMemo(() => {
        if (!garment) return [];
        const groupId = garment.styleGroupId || garment.id;
        return wardrobe.filter(item => item.styleGroupId === groupId || item.id === groupId);
    }, [garment, wardrobe]);

    const imageSources = useMemo(() => {
        if (!garmentId) {
            return { 'Model Images': [], 'Flat Lays': [], 'Marketing Images': [] };
        }

        const modelImages = products
            .filter(p => p.garments.some(g => g.garmentId === garmentId))
            .flatMap(p => p.variations.map(v => ({ url: v.imageUrl, id: v.id })));
        
        const flatLays = flatLayLibrary
            .filter(fl => fl.garmentId === garmentId && fl.variantId === activeVariantId)
            .map(fl => ({ url: fl.imageUrl, id: fl.id }));

        // Note: Campaign Media only tracks garmentId (style), not variantId.
        // This is a data model limitation, so we show all campaign images for the style.
        const marketingImages = campaignMediaHistory
            .filter(cm => cm.usedGarmentIds.includes(garmentId) && cm.type === 'image')
            .map((cm, i) => ({ url: cm.url, id: `campaign-${i}` }));

        return { 'Model Images': modelImages, 'Flat Lays': flatLays, 'Marketing Images': marketingImages };
    }, [garmentId, activeVariantId, products, flatLayLibrary, campaignMediaHistory]);

    if (!garment) {
        return <div className="p-8 text-center text-text-secondary">Garment not found.</div>;
    }

    const renderFeatureContent = () => {
        if (displayedKit?.isLoading) {
             return (
                <div className="flex items-center justify-center p-8 bg-gray-50 rounded-lg border">
                    <Spinner />
                    <p className="ml-4 text-text-secondary">Generating copy & images with Gemini...</p>
                </div>
            );
        }
        if (displayedKit?.error) {
            return <p className="text-sm text-center text-destructive py-8">{displayedKit.error}</p>;
        }
        if (displayedKit?.data) {
            const { features } = displayedKit.data;
            return (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {features.map(feature => (
                        <div key={feature.id} className="flex items-start gap-4 p-3 border rounded-lg">
                            <div className="w-24 h-24 md:w-32 md:h-32 flex-shrink-0 relative group">
                                <img src={feature.imageUrl} alt={feature.text} className="w-full h-full object-cover rounded-md bg-gray-100"/>
                                <div className={`absolute inset-0 bg-black/50 rounded-md opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 ${isInherited ? 'cursor-not-allowed' : ''}`}>
                                    <button onClick={() => dispatch({ type: 'SET_VIEWING_IMAGE', payload: feature.imageUrl })} className="p-2 bg-white/20 text-white rounded-full backdrop-blur-sm hover:bg-white/40" title="View Fullscreen">
                                        <EyeIcon className="w-5 h-5"/>
                                    </button>
                                     <button onClick={() => logic.handleRegenerateVisualFeature(garment, feature)} disabled={feature.isGenerating || isInherited} className="p-2 bg-white/20 text-white rounded-full backdrop-blur-sm hover:bg-white/40 disabled:opacity-50 disabled:cursor-not-allowed" title="Regenerate Image">
                                        <RotateCcwIcon className={`w-5 h-5 ${feature.isGenerating ? 'animate-spin' : ''}`}/>
                                    </button>
                                    <button onClick={() => onDownloadImage(feature.imageUrl, `feature-${garment.name.replace(/\s/g, '_')}-${feature.id}.png`)} className="p-2 bg-white/20 text-white rounded-full backdrop-blur-sm hover:bg-white/40" title="Download Image">
                                        <DownloadIcon className="w-5 h-5"/>
                                    </button>
                                </div>
                                {feature.isGenerating && (
                                    <div className="absolute inset-0 bg-black/60 rounded-md flex items-center justify-center">
                                        <Spinner className="w-6 h-6"/>
                                    </div>
                                )}
                            </div>
                            <p className="text-sm text-text-secondary">{feature.text}</p>
                        </div>
                    ))}
                </div>
            )
        }
        return null;
    }

    return (
        <div className="h-full flex flex-col bg-background">
            <div className="flex-shrink-0 p-4 border-b border-borderLight flex items-center">
                <button onClick={() => dispatch({ type: 'SET_ACTIVE_WARDROBE_ITEM', payload: null })} className="p-2 -ml-2 rounded-full hover:bg-slate-100">
                    <ChevronLeftIcon className="w-5 h-5 text-text-primary" />
                </button>
                <h2 className="text-xl font-serif tracking-wider text-textPrimary ml-2">Product Hub</h2>
            </div>

            <div className="flex-grow overflow-y-auto">
                <div className="max-w-4xl mx-auto p-4 md:p-8 space-y-8">
                    {/* Product Overview */}
                    <section className="grid md:grid-cols-2 gap-8 items-start">
                        <div className="aspect-square bg-gray-100 rounded-lg overflow-hidden border">
                            <AnimatePresence mode="wait">
                                <motion.img
                                    key={activeVariant?.id || 'placeholder'}
                                    src={activeVariant?.views.front}
                                    alt={garment.name}
                                    className="w-full h-full object-cover"
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    exit={{ opacity: 0 }}
                                    transition={{ duration: 0.2 }}
                                />
                            </AnimatePresence>
                        </div>
                        <div className="space-y-4">
                            <h1 className="text-4xl font-serif">{garment.name}</h1>
                            <div>
                                <p className="text-sm font-semibold text-text-secondary mb-2">Color: <span className="text-text-primary">{activeVariant?.colorName}</span></p>
                                <div className="flex flex-wrap gap-2">
                                    {garment.variants.map(variant => (
                                        <button
                                            key={variant.id}
                                            onClick={() => setActiveVariantId(variant.id)}
                                            className={`w-16 h-16 rounded-lg border-2 p-0.5 overflow-hidden transition-colors ${variant.id === activeVariantId ? 'border-accent' : 'border-transparent hover:border-gray-300'}`}
                                            aria-label={`Select color: ${variant.colorName}`}
                                        >
                                            <img src={variant.views.front} alt={variant.colorName} className="w-full h-full object-cover rounded-md" />
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <p className="text-text-secondary">{garment.garmentType || garment.category}</p>
                            <button onClick={() => dispatch({ type: 'EDIT_GARMENT', payload: garment.id })} className="flex items-center gap-1.5 text-sm font-semibold text-accent hover:text-accentHover p-2 rounded-md hover:bg-accent/10">
                                <PencilIcon className="w-4 h-4" /> Edit Details
                            </button>
                             <div className="text-sm text-text-secondary space-y-1 pt-4 border-t">
                                <p><strong>Gender:</strong> {garment.gender}</p>
                                <p><strong>Fit:</strong> {garment.fit}</p>
                                {garment.gsm && <p><strong>Fabric Weight:</strong> {garment.gsm} GSM</p>}
                                <p><strong>Materials:</strong> {garment.materialBlend.map(m => `${m.percentage}% ${m.material}`).join(', ')}</p>
                            </div>
                        </div>
                    </section>

                     {/* Style Variations */}
                    {styleGroup.length > 1 && (
                        <section>
                            <h2 className="text-2xl font-serif text-textPrimary mb-4">Style Variations</h2>
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                                {styleGroup.map(itemInGroup => (
                                    <div key={itemInGroup.id}>
                                        <button
                                            onClick={() => dispatch({ type: 'SET_ACTIVE_WARDROBE_ITEM', payload: itemInGroup.id })}
                                            className={`w-full aspect-square border-2 rounded-lg overflow-hidden transition-colors ${itemInGroup.id === garment.id ? 'border-accent' : 'border-transparent hover:border-gray-300'}`}
                                            aria-label={`View style: ${itemInGroup.name}`}
                                        >
                                            <img src={itemInGroup.variants[0].views.front} alt={itemInGroup.name} className="w-full h-full object-cover" />
                                        </button>
                                        <p className="text-xs text-center font-semibold mt-1 truncate" title={itemInGroup.name}>{itemInGroup.name}</p>
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}

                    {/* Image Gallery */}
                    <section>
                        <div className="border-b border-border mb-4">
                            <div className="flex items-center gap-2">
                                {(['Model Images', 'Flat Lays', 'Marketing Images'] as ImageTab[]).map(tab => 
                                    <TabButton key={tab} label={`${tab} (${imageSources[tab].length})`} isActive={activeTab === tab} onClick={() => setActiveTab(tab)} />
                                )}
                            </div>
                        </div>
                        <AnimatePresence mode="wait">
                            <motion.div key={activeTab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
                                {imageSources[activeTab].length > 0 ? (
                                    <ImageGrid images={imageSources[activeTab]} onImageClick={(url) => dispatch({ type: 'SET_VIEWING_IMAGE', payload: url })} />
                                ) : (
                                    <p className="text-sm text-center text-text-secondary py-8">No images available in this category for this color.</p>
                                )}
                            </motion.div>
                        </AnimatePresence>
                    </section>

                    {/* AI Marketing Kit */}
                    <section>
                         <h2 className="text-2xl font-serif text-textPrimary mb-4">AI-Powered Marketing Kit</h2>
                         {isInherited && (
                            <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-center mb-4">
                                <p className="text-sm text-blue-800">Showing shared marketing kit from <strong>{mainGarment?.name}</strong>.</p>
                                <button onClick={() => logic.handleGenerateMarketingCopy(garment)} disabled={displayedKit?.isLoading} className="mt-2 text-sm font-semibold bg-white text-accent border border-accent px-3 py-1 rounded-full hover:bg-accent/10 disabled:opacity-50">
                                    <SparklesIcon className="w-4 h-4 inline-block mr-1"/> Create Separate Kit for This Variation
                                </button>
                            </div>
                        )}
                         <div className="space-y-3">
                            <Accordion 
                                title="Features" 
                                actions={
                                    <button onClick={() => logic.handleGenerateMarketingCopy(garment)} disabled={displayedKit?.isLoading || isInherited} className="p-1 text-accent hover:text-accentHover disabled:text-text-tertiary disabled:cursor-not-allowed" title="Regenerate Features">
                                        <RotateCcwIcon className="w-4 h-4"/>
                                    </button>
                                }
                            >
                                {renderFeatureContent()}
                            </Accordion>
                            {displayedKit?.data && (
                                <>
                                <Accordion 
                                    title="Details" 
                                    actions={<>
                                        <CopyButton textToCopy={displayedKit.data.details.map(d => `- ${d}`).join('\n')} />
                                        <button onClick={() => logic.handleGenerateMarketingCopy(garment)} disabled={displayedKit?.isLoading || isInherited} className="p-1 text-accent hover:text-accentHover disabled:text-text-tertiary disabled:cursor-not-allowed" title="Regenerate Details">
                                            <RotateCcwIcon className="w-4 h-4"/>
                                        </button>
                                    </>}
                                >
                                     <ul className="list-disc pl-5 space-y-1 text-text-secondary text-sm">
                                        {displayedKit.data.details.map((item, i) => <li key={i}>{item}</li>)}
                                    </ul>
                                </Accordion>
                                <Accordion 
                                    title="Materials & Care" 
                                    actions={<>
                                        <CopyButton textToCopy={`Fabric Details:\n${displayedKit.data.materials_care.fabric_details.join('\n')}\n\nWashing Instructions:\n${displayedKit.data.materials_care.washing_instructions.join('\n')}`} />
                                        <button onClick={() => logic.handleGenerateMarketingCopy(garment)} disabled={displayedKit?.isLoading || isInherited} className="p-1 text-accent hover:text-accentHover disabled:text-text-tertiary disabled:cursor-not-allowed" title="Regenerate Materials & Care">
                                            <RotateCcwIcon className="w-4 h-4"/>
                                        </button>
                                    </>}
                                >
                                    <div className="space-y-4 text-sm text-text-secondary">
                                        <div>
                                            <h4 className="font-semibold text-text-primary mb-1">Fabric details</h4>
                                            {displayedKit.data.materials_care.fabric_details.map((item, i) => <p key={i}>{item}</p>)}
                                        </div>
                                         <div>
                                            <h4 className="font-semibold text-text-primary mb-1">Washing instructions</h4>
                                            {displayedKit.data.materials_care.washing_instructions.map((item, i) => <p key={i}>{item}</p>)}
                                        </div>
                                    </div>
                                </Accordion>
                                </>
                            )}
                         </div>
                    </section>
                </div>
            </div>
        </div>
    );
};

export default ProductHub;