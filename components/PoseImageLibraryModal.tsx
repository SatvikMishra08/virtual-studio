/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { XIcon, DownloadIcon, LayoutGridIcon, EyeIcon } from './icons';
import { PoseHistoryCacheItem } from '../types';
import { downloadImage } from '../lib/utils';

interface PoseImageLibraryModalProps {
  isOpen: boolean;
  onClose: () => void;
  poseId: string | null;
  poseName: string | null;
  poseHistory: PoseHistoryCacheItem[];
  onViewImage: (url: string) => void;
}

const PoseImageLibraryModal: React.FC<PoseImageLibraryModalProps> = ({ isOpen, onClose, poseId, poseName, poseHistory, onViewImage }) => {
    
    const imagesForPose = poseHistory.filter(item => item.poseId === poseId);

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={onClose}
                    className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
                >
                    <motion.div
                        initial={{ scale: 0.95, y: 20 }}
                        animate={{ scale: 1, y: 0 }}
                        exit={{ scale: 0.95, y: 20 }}
                        onClick={(e) => e.stopPropagation()}
                        className="relative bg-white rounded-2xl w-full max-w-4xl max-h-[80vh] flex flex-col shadow-xl text-textPrimary"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="pose-image-library-title"
                    >
                        <div className="flex items-center justify-between p-4 border-b border-borderLight">
                            <h2 id="pose-image-library-title" className="text-2xl font-serif tracking-wider text-textPrimary flex items-center gap-2">
                                <LayoutGridIcon className="w-5 h-5" />
                                Image Library: {poseName}
                            </h2>
                            <button onClick={onClose} className="p-1 rounded-full text-textSecondary hover:bg-gray-100 hover:text-textPrimary" aria-label="Close dialog">
                                <XIcon className="w-6 h-6" />
                            </button>
                        </div>

                        <div className="p-6 overflow-y-auto">
                            {imagesForPose.length > 0 ? (
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                                    {imagesForPose.map(item => (
                                        <div key={item.signature} className="relative group aspect-square">
                                            <img src={item.imageUrl} alt={`Pose preview`} className="w-full h-full object-cover rounded-lg bg-gray-100 border" />
                                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg flex items-center justify-center gap-2">
                                                <button 
                                                    onClick={() => onViewImage(item.imageUrl)}
                                                    className="p-2 bg-white/20 text-white rounded-full backdrop-blur-sm hover:bg-white/40"
                                                    title="View Image"
                                                >
                                                    <EyeIcon className="w-6 h-6" />
                                                </button>
                                                <button 
                                                    onClick={() => downloadImage(item.imageUrl, `pose-preview-${item.poseId}.png`)}
                                                    className="p-2 bg-white/20 text-white rounded-full backdrop-blur-sm hover:bg-white/40"
                                                    title="Download Image"
                                                >
                                                    <DownloadIcon className="w-6 h-6" />
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="text-center py-10 text-textSecondary">
                                    <p>No saved previews for this pose yet.</p>
                                    <p className="text-xs mt-1">Generate previews in the main library to see them here.</p>
                                </div>
                            )}
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export default PoseImageLibraryModal;