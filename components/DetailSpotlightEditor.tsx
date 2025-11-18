/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState, useRef, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import ReactCrop, { type Crop } from 'react-image-crop';
import { XIcon, SparklesIcon } from './icons';
import Spinner from './Spinner';
import CustomSelect from './ui/CustomSelect';
import { WardrobeItem } from '../types';

interface DetailSpotlightEditorProps {
  isOpen: boolean;
  onClose: () => void;
  onApply: (garment: WardrobeItem, croppedDataUrl: string, description: string, lighting: string) => Promise<void>;
  imageUrl: string | null;
  garment: WardrobeItem | null;
}

// Function to get cropped image data URL
function getCroppedImg(image: HTMLImageElement, crop: Crop): string {
    const canvas = document.createElement('canvas');
    const scaleX = image.naturalWidth / image.width;
    const scaleY = image.naturalHeight / image.height;
    canvas.width = crop.width * scaleX;
    canvas.height = crop.height * scaleY;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
        throw new Error('No 2d context');
    }

    ctx.drawImage(
        image,
        crop.x * scaleX,
        crop.y * scaleY,
        crop.width * scaleX,
        crop.height * scaleY,
        0,
        0,
        crop.width * scaleX,
        crop.height * scaleY
    );
    return canvas.toDataURL('image/png');
}

const DetailSpotlightEditor: React.FC<DetailSpotlightEditorProps> = ({ isOpen, onClose, onApply, imageUrl, garment }) => {
    const [crop, setCrop] = useState<Crop>();
    const [lighting, setLighting] = useState('Clean Studio Light');
    const [description, setDescription] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const imgRef = useRef<HTMLImageElement>(null);

    useEffect(() => {
        if (!isOpen) {
            setCrop(undefined);
            setDescription('');
            setLighting('Clean Studio Light');
            setError(null);
            setIsLoading(false);
        }
    }, [isOpen]);

    const handleApplyClick = async () => {
        if (!imgRef.current || !crop || crop.width === 0 || crop.height === 0 || !garment) {
            setError("Please select an area to crop.");
            return;
        }
        if (!description.trim()) {
            setError("Please describe the selected area.");
            return;
        }
        setError(null);
        setIsLoading(true);
        try {
            const croppedDataUrl = getCroppedImg(imgRef.current, crop);
            await onApply(garment, croppedDataUrl, description, lighting);
        } catch (e) {
            setError(e instanceof Error ? e.message : "Failed to generate detail shot.");
        } finally {
            setIsLoading(false);
        }
    };

    if (!isOpen || !imageUrl) return null;

    return (
       <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={onClose}
                    className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40 flex items-center justify-center p-4"
                >
                    <motion.div
                        initial={{ scale: 0.95, y: 20 }}
                        animate={{ scale: 1, y: 0 }}
                        exit={{ scale: 0.95, y: 20 }}
                        onClick={(e) => e.stopPropagation()}
                        className="relative bg-background rounded-2xl w-full max-w-6xl h-[90vh] flex flex-row overflow-hidden shadow-xl"
                        role="dialog"
                        aria-modal="true"
                    >
                        {/* Left Side: Image Cropper */}
                        <div className="flex-grow w-2/3 bg-gray-100 flex items-center justify-center p-4 relative">
                            <ReactCrop
                                crop={crop}
                                onChange={c => setCrop(c)}
                                aspect={1}
                                className="max-w-full max-h-full"
                            >
                                <img ref={imgRef} src={imageUrl} alt="Crop" className="max-w-full max-h-full object-contain" />
                            </ReactCrop>
                        </div>

                        {/* Right Side: Controls Panel */}
                        <div className="w-1/3 flex-shrink-0 flex flex-col bg-white border-l border-borderLight">
                            <div className="p-4 border-b border-borderLight flex items-center justify-between">
                                <h2 className="text-2xl font-serif tracking-wider text-textPrimary flex items-center gap-2">
                                    <SparklesIcon className="w-5 h-5 text-accent"/>
                                    Detail Spotlight
                                </h2>
                                <button onClick={onClose} className="p-1 rounded-full text-textSecondary hover:bg-gray-100" aria-label="Close">
                                    <XIcon className="w-6 h-6" />
                                </button>
                            </div>

                            <div className="p-6 space-y-6 overflow-y-auto flex-grow">
                                <p className="text-sm text-textSecondary bg-slate-50 border border-borderLight p-3 rounded-lg">
                                    Draw a square on the image to select a feature, then describe it and generate a hyper-realistic macro shot.
                                </p>
                                {error && <p className="text-red-500 text-xs text-center p-2 bg-red-50 rounded-md">{error}</p>}
                                
                                <div>
                                    <label className="block text-sm font-semibold text-textPrimary mb-1">Lighting Style</label>
                                    <CustomSelect
                                        options={['Clean Studio Light', 'Soft Natural Light', 'Hard Direct Sunlight'].map(l => ({value: l, label: l}))}
                                        value={lighting}
                                        onChange={setLighting}
                                        disabled={isLoading}
                                        direction="down"
                                    />
                                </div>
                                <div>
                                    <label htmlFor="area-description" className="block text-sm font-semibold text-textPrimary mb-1">Describe Selection</label>
                                    <input
                                        id="area-description"
                                        type="text"
                                        value={description}
                                        onChange={(e) => setDescription(e.target.value)}
                                        placeholder="e.g., Close up of collar stitching"
                                        className="w-full px-3 py-2 bg-white text-textPrimary border border-borderLight rounded-md focus:outline-none focus:ring-2 focus:ring-accent text-sm"
                                        disabled={isLoading}
                                    />
                                </div>
                            </div>

                            <div className="p-4 border-t border-borderLight flex-shrink-0 bg-slate-50/50">
                                <div className="flex items-center gap-3 w-full">
                                    <button onClick={onClose} className="flex-1 text-sm font-semibold py-3 px-4 rounded-lg bg-gray-200 hover:bg-gray-300">Cancel</button>
                                    <button onClick={handleApplyClick} disabled={!description.trim() || isLoading || !crop} className="flex-1 flex items-center justify-center gap-2 text-sm font-semibold p-3 bg-accent text-white rounded-lg hover:bg-accentHover disabled:bg-gray-400">
                                        {isLoading ? <Spinner/> : <><SparklesIcon className="w-5 h-5"/> Generate Detail</>}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export default DetailSpotlightEditor;