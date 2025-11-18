/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { RulerIcon } from './icons';

interface ModelInfoOverlayProps {
  onMeasurementsClick: () => void;
  onChangeModelClick: () => void;
}

const ModelInfoOverlay: React.FC<ModelInfoOverlayProps> = ({ onMeasurementsClick, onChangeModelClick }) => {
  return (
    <AnimatePresence>
        <motion.div
          className="absolute bottom-4 right-4 bg-black/60 text-white text-xs font-semibold px-2 py-1.5 rounded-lg backdrop-blur-sm pointer-events-auto z-20 flex items-center gap-2"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 10 }}
          transition={{ duration: 0.3 }}
        >
          <button onClick={onMeasurementsClick} className="flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-white/20">
            <RulerIcon className="w-4 h-4"/>
            Measurements
          </button>
          
          <div className="border-l border-white/30 h-4"></div>
          
          <button onClick={onChangeModelClick} className="font-semibold hover:underline px-2 py-1 rounded-md hover:bg-white/20">
            Change Model
          </button>
        </motion.div>
    </AnimatePresence>
  );
};

export default ModelInfoOverlay;
