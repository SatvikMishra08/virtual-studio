/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState, useCallback, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { WardrobeItem, FeatureSpotlight } from '../types';
import { XIcon, SparklesIcon, ArrowRightIcon, DownloadIcon } from './icons';
import Spinner from './Spinner';

interface DetailSpotlightModalProps {
  isOpen: boolean;
  onClose: () => void;
  garment: WardrobeItem | null | undefined;
  onGenerate: (description: string, lighting: string) => void;
  existingShots: FeatureSpotlight[] | undefined;
  isLoading: boolean;
}

type LightingStyle = 'Studio' | 'Natural Light' | 'Dramatic';

const DetailSpotlightModal: React.FC<DetailSpotlightModalProps> = ({ isOpen, onClose, garment, onGenerate, existingShots = [], isLoading }) => {
    const [lighting, setLighting] = useState<LightingStyle>('Studio');
    const [description, setDescription] = useState('');
    const [error, setError] = useState<string | null>(null);

    const handleClose = () => {
        onClose();
        setTimeout(() => {
            setLighting('Studio');
            setDescription('');
            setError(null);
        }, 300);
    };

    const handleGenerate = async () => {
        if (!garment || !description.trim()) {
            setError('Please provide a description for the cropped area.');
            return;
        }
        setError(null);
        onGenerate(description, lighting);
        setDescription(''); // Clear input after submitting
    };

    if (!garment) return null;

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 bg-transparent z-30 flex items-center justify-end p-4 pointer-events-none"
                >
                    <motion.div
                        initial={{ x: "100%" }}
                        animate={{ x: "0%" }}
                        exit={{ x: "100%" }}
                        transition={{ type: 'spring', stiffness: 400, damping: 40 }}
                        onClick={(e) => e.stopPropagation()}
                        className="relative bg-white/80 backdrop-blur-xl border border-borderLight rounded-2xl w-full max-w-sm h-full max-h-[calc(100vh-2rem)] flex flex-col shadow-2xl pointer-events-auto"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="detail-spotlight-title"
                    >
                        <div className="flex items-center justify-between p-4 border-b border-borderLight">
                            <h2 id="detail-spotlight-title" className="text-lg font-serif tracking-wider text-textPrimary flex items-center gap-2">
                                <SparklesIcon className="w-5 h-5 text-accent" />
                                Detail Spotlight
                            </h2>
                            <button onClick={handleClose} className="p-1 rounded-full text-textSecondary hover:bg-gray-100 hover:text-textPrimary" aria-label="Close dialog">
                                <XIcon className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="flex-grow p-4 space-y-4 overflow-y-auto">
                           <p className="text-sm text-textSecondary bg-gray-50 p-3 rounded-md border border-borderLight">Crop a square area on the main image to select a feature, then describe it below to generate a hyper-realistic macro shot.</p>
                           {error && <div className="text-red-500 text-sm text-center" role="alert">{error}</div>}
                           
                           <div>
                                <label className="text-sm font-semibold text-textPrimary mb-2 block">1. Lighting Style</label>
                                <div className="grid grid-cols-3 gap-2">
                                    {(['Studio', 'Natural Light', 'Dramatic'] as LightingStyle[]).map(style => (
                                        <button key={style} onClick={() => setLighting(style)} className={`p-2 border rounded-md text-sm text-center font-semibold ${lighting === style ? 'bg-accent/10 border-accent text-accent' : 'border-borderLight hover:bg-gray-100'}`}>{style}</button>
                                    ))}
                                </div>
                            </div>
                            <div>
                                <label htmlFor="area-description" className="text-sm font-semibold text-textPrimary mb-1 block">2. Describe the selected area</label>
                                <div className="flex items-center gap-2">
                                    <input
                                        id="area-description"
                                        type="text"
                                        value={description}
                                        onChange={(e) => setDescription(e.target.value)}
                                        placeholder="e.g., Close up of collar stitching"
                                        className="w-full px-4 py-2 bg-white border border-borderLight rounded-full focus:outline-none focus:ring-2 focus:ring-accent"
                                    />
                                    <button onClick={handleGenerate} disabled={isLoading || !description} className="p-3 bg-accent text-white rounded-full hover:bg-accentHover disabled:bg-gray-400 disabled:cursor-not-allowed flex-shrink-0">
                                        {isLoading ? <Spinner className="w-5 h-5"/> : <ArrowRightIcon className="w-5 h-5" />}
                                    </button>
                                </div>
                            </div>

                             <div>
                                <h3 className="font-serif text-lg tracking-wider mb-3">Generated Shots</h3>
                                {existingShots.length > 0 ? (
                                    <div className="grid grid-cols-3 gap-3">
                                        {existingShots.map(shot => (
                                            <div key={shot.id} className="relative group aspect-square">
                                                <img src={shot.imageUrl} alt={shot.featureName} className="w-full h-full object-cover rounded-md bg-gray-100 border border-borderLight" />
                                                <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent p-1.5 flex flex-col justify-end">
                                                    <p className="text-white text-[10px] font-semibold leading-tight">{shot.featureName}</p>
                                                    <p className="text-white/80 text-[9px] leading-tight">{shot.lighting}</p>
                                                </div>
                                                <a href={shot.imageUrl} download={`detail-shot-${garment.id}-${shot.id}.png`} className="absolute top-1.5 right-1.5 bg-black/50 text-white rounded-full p-1.5 backdrop-blur-sm hover:bg-accent opacity-0 group-hover:opacity-100 transition-opacity" title="Download image">
                                                    <DownloadIcon className="w-4 h-4" />
                                                </a>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="text-center text-sm text-textSecondary pt-6">
                                        <p>Your generated detail shots will appear here.</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export default DetailSpotlightModal;