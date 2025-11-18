/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { WardrobeItem } from '../types';
import { XIcon, ArrowRightIcon, ChevronLeftIcon, CheckCircle2Icon, VideoIcon } from './icons';

interface CollectionShotModalProps {
    isOpen: boolean;
    onClose: () => void;
    wardrobe: WardrobeItem[];
    onGenerate: (settings: { garmentIds: string[], background: string, layout: string, lighting: string, props: string[] }) => void;
    isLoading: boolean;
}

const CollectionShotModal: React.FC<CollectionShotModalProps> = ({ isOpen, onClose, wardrobe, onGenerate, isLoading }) => {
    const [step, setStep] = useState(1);
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    
    // Config state
    const [background, setBackground] = useState('White Wood Planks');
    const [layout, setLayout] = useState('Outfit Layout');
    const [lighting, setLighting] = useState('Soft Natural Light');
    const [selectedProps, setSelectedProps] = useState<Set<string>>(new Set());
    const [customProp, setCustomProp] = useState('');

    const handleToggle = (itemId: string) => {
        setSelectedIds(prev => {
            const newSet = new Set(prev);
            if (newSet.has(itemId)) {
                newSet.delete(itemId);
            } else {
                newSet.add(itemId);
            }
            return newSet;
        });
    };

    const handleNext = () => {
        if (selectedIds.size > 0) {
            setStep(2);
        }
    };
    
    const handleGenerate = () => {
        const allProps = Array.from(selectedProps);
        if (customProp.trim()) {
            allProps.push(customProp.trim());
        }
        onGenerate({
            garmentIds: Array.from(selectedIds),
            background,
            layout,
            lighting,
            props: allProps,
        });
    };

    const handleClose = () => {
        onClose();
        setTimeout(() => {
            setStep(1);
            setSelectedIds(new Set());
        }, 300);
    };

    const backgrounds = ['Plain White', 'White Wood Planks', 'Polished Concrete', 'Crinkled Linen Sheet', 'Marble Slab', 'Neutral Gray'];
    const layouts = ['Outfit Layout', 'Themed Grid', 'Artistic Overlap'];
    const lightings = ['Soft Natural Light', 'Hard Direct Sunlight', 'Clean Studio Light'];
    const commonProps = ['Sunglasses', 'Open Book', 'Coffee Cup', 'Plant Leaf'];

    const handlePropToggle = (prop: string) => {
        setSelectedProps(prev => {
            const newSet = new Set(prev);
            if (newSet.has(prop)) {
                newSet.delete(prop);
            } else {
                newSet.add(prop);
            }
            return newSet;
        });
    };
    
    const selectedGarments = useMemo(() => wardrobe.filter(item => selectedIds.has(item.id)), [selectedIds, wardrobe]);

    const step1Content = (
        <motion.div
            key="step1"
            initial={{ opacity: 0, x: "-20%" }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: "20%" }}
            className="flex flex-col h-full"
        >
            <div className="flex-shrink-0 p-6 overflow-y-auto">
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-4">
                  {wardrobe.map(item => (
                    <button
                      key={item.id}
                      onClick={() => handleToggle(item.id)}
                      className="relative w-full aspect-square rounded-lg overflow-hidden border-2 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-accent group"
                    >
                      <img src={item.variants[0].views.front} alt={item.name} className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <p className="text-white text-xs font-bold text-center p-1">{item.name}</p>
                      </div>
                      {selectedIds.has(item.id) && (
                        <div className="absolute inset-0 bg-accent/70 flex items-center justify-center">
                          <CheckCircle2Icon className="w-8 h-8 text-white" />
                        </div>
                      )}
                    </button>
                  ))}
                </div>
            </div>
             <div className="flex-shrink-0 p-4 border-t border-borderLight flex items-center justify-between bg-background/50">
                <p className="text-sm font-semibold text-textSecondary">{selectedIds.size} items selected</p>
                <button
                    onClick={handleNext}
                    disabled={selectedIds.size === 0}
                    className="flex items-center justify-center text-center bg-accent text-white font-semibold py-2 px-5 rounded-lg transition-colors duration-200 ease-in-out hover:bg-accentHover active:scale-95 text-base disabled:bg-gray-400 disabled:cursor-not-allowed"
                >
                    Next
                </button>
            </div>
        </motion.div>
    );
    
    const step2Content = (
         <motion.div
            key="step2"
            initial={{ opacity: 0, x: "20%" }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: "-20%" }}
            className="flex flex-col h-full"
        >
            <div className="flex-shrink-0 p-6 overflow-y-auto space-y-4">
                 <div className="space-y-4">
                    <div>
                        <label htmlFor="layout-select" className="block text-sm font-semibold text-textPrimary mb-1">Arrangement Style</label>
                        <select id="layout-select" value={layout} onChange={e => setLayout(e.target.value)} className="w-full px-3 py-2 bg-white border border-borderLight rounded-md focus:outline-none focus:ring-2 focus:ring-accent">
                            {layouts.map(l => <option key={l} value={l}>{l}</option>)}
                        </select>
                    </div>
                    <div>
                        <label htmlFor="background-select" className="block text-sm font-semibold text-textPrimary mb-1">Background Surface</label>
                        <select id="background-select" value={background} onChange={e => setBackground(e.target.value)} className="w-full px-3 py-2 bg-white border border-borderLight rounded-md focus:outline-none focus:ring-2 focus:ring-accent">
                            {backgrounds.map(b => <option key={b} value={b}>{b}</option>)}
                        </select>
                    </div>
                    <div>
                        <label htmlFor="lighting-select" className="block text-sm font-semibold text-textPrimary mb-1">Lighting Style</label>
                        <select id="lighting-select" value={lighting} onChange={e => setLighting(e.target.value)} className="w-full px-3 py-2 bg-white border border-borderLight rounded-md focus:outline-none focus:ring-2 focus:ring-accent">
                            {lightings.map(l => <option key={l} value={l}>{l}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="block text-sm font-semibold text-textPrimary mb-2">Styling Props (Optional)</label>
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
                            />
                        </div>
                    </div>
                </div>
            </div>
             <div className="flex-shrink-0 p-4 border-t border-borderLight flex items-center justify-between bg-background/50">
                <div className="flex items-center gap-2 overflow-hidden">
                    {selectedGarments.map(g => (
                        <img key={g.id} src={g.variants[0].views.front} alt={g.name} className="w-8 h-8 object-cover rounded-md border border-borderLight" title={g.name}/>
                    ))}
                </div>
                <button
                    onClick={handleGenerate}
                    disabled={isLoading}
                    className="flex items-center justify-center text-center bg-accent text-white font-semibold py-2 px-5 rounded-lg transition-colors duration-200 ease-in-out hover:bg-accentHover active:scale-95 text-base disabled:bg-gray-400 disabled:cursor-not-allowed"
                >
                    <ArrowRightIcon className="w-5 h-5 mr-2"/>
                    Generate
                </button>
            </div>
        </motion.div>
    );

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={handleClose}
                    className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
                >
                    <motion.div
                        initial={{ scale: 0.95, y: 20 }}
                        animate={{ scale: 1, y: 0 }}
                        exit={{ scale: 0.95, y: 20 }}
                        onClick={(e) => e.stopPropagation()}
                        className="relative bg-white rounded-2xl w-full max-w-3xl max-h-[80vh] flex flex-col shadow-xl text-textPrimary"
                        role="dialog" aria-modal="true" aria-labelledby="collection-shot-title"
                    >
                        <div className="flex-shrink-0 flex items-center justify-between p-4 border-b border-borderLight">
                            <div className="flex items-center gap-4">
                                {step === 2 && (
                                    <button onClick={() => setStep(1)} className="p-1 rounded-full text-textSecondary hover:bg-gray-100 hover:text-textPrimary">
                                        <ChevronLeftIcon className="w-6 h-6" />
                                    </button>
                                )}
                                <h2 id="collection-shot-title" className="text-2xl font-serif tracking-wider text-textPrimary flex items-center gap-2">
                                    <VideoIcon className="w-5 h-5" />
                                    {step === 1 ? 'Select Items for Collection' : 'Configure Your Shot'}
                                </h2>
                            </div>
                            <button onClick={handleClose} className="p-1 rounded-full text-textSecondary hover:bg-gray-100 hover:text-textPrimary" aria-label="Close dialog">
                                <XIcon className="w-6 h-6" />
                            </button>
                        </div>
                        
                        <div className="flex-grow overflow-hidden relative">
                           <AnimatePresence mode="wait">
                                {step === 1 ? step1Content : step2Content}
                           </AnimatePresence>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export default CollectionShotModal;