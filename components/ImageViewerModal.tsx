/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { XIcon } from './icons';

interface ImageViewerModalProps {
  imageUrl: string | null;
  onClose: () => void;
}

const ImageViewerModal: React.FC<ImageViewerModalProps> = ({ imageUrl, onClose }) => {
  return (
    <AnimatePresence>
      {imageUrl && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/70 backdrop-blur-md z-50 flex items-center justify-center p-4"
          aria-label="Full screen image viewer"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            className="relative"
            onClick={e => e.stopPropagation()}
          >
            <img src={imageUrl} alt="Full screen view" className="max-w-[90vw] max-h-[90vh] object-contain rounded-lg shadow-2xl" />
            <button 
              onClick={onClose} 
              className="absolute -top-3 -right-3 bg-white text-black rounded-full p-1.5 shadow-lg hover:scale-110 active:scale-95 transition-transform"
              aria-label="Close image viewer"
            >
              <XIcon className="w-5 h-5" />
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default ImageViewerModal;