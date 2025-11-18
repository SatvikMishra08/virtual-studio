/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { XIcon, DownloadIcon } from './icons';
import { FeatureSpotlight } from '../types';

interface FeatureSpotlightViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  feature: FeatureSpotlight | null;
}

const FeatureSpotlightViewerModal: React.FC<FeatureSpotlightViewerModalProps> = ({ isOpen, onClose, feature }) => {
    if (!feature) return null;

    const handleDownload = async (e: React.MouseEvent<HTMLAnchorElement>) => {
        e.preventDefault();
        try {
            const response = await fetch(feature.imageUrl);
            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `feature-${feature.id}.png`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        } catch (error) {
            console.error("Download failed:", error);
            alert("Sorry, the image could not be downloaded.");
        }
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={onClose}
                    className="fixed inset-0 bg-black/60 backdrop-blur-md z-50 flex items-center justify-center p-4"
                >
                    <motion.div
                        initial={{ scale: 0.9, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.9, opacity: 0 }}
                        onClick={(e) => e.stopPropagation()}
                        className="relative bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-xl text-textPrimary"
                    >
                        <div className="flex items-start justify-between p-4 border-b border-borderLight">
                            <div>
                                <h2 className="text-xl font-serif tracking-wider text-textPrimary">{feature.featureName}</h2>
                                <p className="text-sm text-textSecondary">{feature.description}</p>
                            </div>
                            <button onClick={onClose} className="p-1 rounded-full text-textSecondary hover:bg-gray-100 hover:text-textPrimary" aria-label="Close dialog">
                                <XIcon className="w-6 h-6" />
                            </button>
                        </div>

                        <div className="flex-grow p-4 overflow-hidden flex items-center justify-center bg-gray-50">
                            <img src={feature.imageUrl} alt={feature.featureName} className="max-w-full max-h-full object-contain rounded-lg" />
                        </div>

                        <div className="flex-shrink-0 p-4 border-t border-borderLight flex justify-end bg-background/50">
                            <a
                                href={feature.imageUrl}
                                onClick={handleDownload}
                                className="flex items-center justify-center text-center bg-accent text-white font-semibold py-2 px-5 rounded-lg transition-colors duration-200 ease-in-out hover:bg-accentHover active:scale-95 text-base"
                            >
                                <DownloadIcon className="w-5 h-5 mr-2"/> Download
                            </a>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export default FeatureSpotlightViewerModal;