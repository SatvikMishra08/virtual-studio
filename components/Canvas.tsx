/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React from 'react';
import { RotateCcwIcon, ShareIcon, BookmarkIcon, PencilIcon, ImageIcon, PersonStandingIcon, SunIcon, SparklesIcon, ShirtIcon, ChevronLeftIcon, ChevronRightIcon, VideoIcon, FilmIcon, DownloadIcon } from './icons';
import Spinner from './Spinner';
import { AnimatePresence, motion } from 'framer-motion';
import { VideoGenerationState } from '../types';

interface CanvasProps {
  displayMedia: { type: 'image' | 'video', url: string } | null;
  onGoToStartScreen: () => void;
  onShareClick: () => void;
  onSaveModelClick: () => void;
  onToggleBrushEditMode: () => void;
  onDownload: () => void;
  isLoading: boolean;
  loadingMessage: string;
  loadingSubMessage?: string;
  videoGenerationState: VideoGenerationState;
  onCancelOperation: () => void;
  isMobile: boolean;
  isBatchGenerating: boolean;
  batchProgress: { current: number; total: number; message: string };
  mode?: 'fittingRoom' | 'productStudio' | 'assistant' | 'campaignStudio';
  hasNext?: boolean;
  hasPrevious?: boolean;
  onNext?: () => void;
  onPrevious?: () => void;
}

const Canvas: React.FC<CanvasProps> = ({ 
  displayMedia, 
  onGoToStartScreen, 
  onShareClick, 
  onSaveModelClick, 
  onToggleBrushEditMode,
  onDownload,
  isLoading, 
  loadingMessage, 
  loadingSubMessage, 
  videoGenerationState,
  onCancelOperation, 
  isMobile, 
  isBatchGenerating, 
  batchProgress,
  mode = 'fittingRoom',
  hasNext = false,
  hasPrevious = false,
  onNext = () => {},
  onPrevious = () => {},
}) => {
  const isGeneratingVideo = videoGenerationState.status !== 'IDLE' && videoGenerationState.status !== 'ERROR';

  const getLoadingIcon = () => {
    if (isGeneratingVideo) {
        if (videoGenerationState.status === 'FETCHING') {
            return <DownloadIcon className="w-12 h-12 text-accent animate-pulse" />;
        }
        return <FilmIcon className="w-12 h-12 text-accent animate-pulse" />;
    }
    const msg = loadingMessage.toLowerCase();
    if (msg.includes('pose')) {
        return <PersonStandingIcon className="w-12 h-12 text-accent animate-pulse" />;
    }
    if (msg.includes('background') || msg.includes('flat lay') || msg.includes('feature')) {
        return <ImageIcon className="w-12 h-12 text-accent animate-pulse" />;
    }
     if (msg.includes('campaign')) {
        return <VideoIcon className="w-12 h-12 text-accent animate-pulse" />;
    }
    if (msg.includes('lighting')) {
        return <SunIcon className="w-12 h-12 text-accent animate-pulse" />;
    }
    if (msg.includes('edit') || msg.includes('realism')) {
        return <SparklesIcon className="w-12 h-12 text-accent animate-pulse" />;
    }
    if (msg.includes('layer') || msg.includes('styling') || msg.includes('adding')) {
        return <ShirtIcon className="w-12 h-12 text-accent animate-pulse" />;
    }
    return <Spinner />; // Default
  };
  
  const MediaComponent = () => {
    if (!displayMedia) return null;

    if (displayMedia.type === 'video') {
        return (
            <motion.video
                layout
                key={displayMedia.url}
                src={displayMedia.url}
                autoPlay
                loop
                muted
                playsInline
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.5, ease: 'easeInOut' }}
                className="max-w-full max-h-full object-contain rounded-lg shadow-lg"
            />
        );
    }

    return (
        <motion.img
            layout
            key={displayMedia.url}
            src={displayMedia.url}
            alt="Virtual try-on model"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5, ease: 'easeInOut' }}
            className="max-w-full max-h-full object-contain rounded-lg shadow-lg"
        />
    );
  };

  return (
    <div className={`w-full h-full flex items-center justify-center relative animate-zoom-in group ${isMobile ? 'px-4 pt-8 pb-36' : 'p-4'}`}>
      {/* Action Buttons */}
      <div className="absolute top-0 left-0 right-0 z-30 p-4 flex justify-between items-center gap-2" style={{paddingTop: 'calc(1rem + env(safe-area-inset-top, 0))'}}>
        <div className="flex items-center gap-2">
          {mode === 'fittingRoom' && (
            <>
              <button 
                  onClick={onGoToStartScreen}
                  className="flex items-center justify-center text-center bg-white/60 border border-borderLight text-textPrimary font-semibold py-2 px-4 rounded-full transition-all duration-200 ease-in-out hover:bg-white hover:border-gray-400 active:scale-95 text-sm backdrop-blur-sm"
              >
                  <ChevronLeftIcon className="w-4 h-4 mr-2" />
                  {isMobile ? 'Exit' : 'Start Screen'}
              </button>
              <button 
                  onClick={onSaveModelClick}
                  className="flex items-center justify-center text-center bg-white/60 border border-borderLight text-textPrimary font-semibold py-2 px-4 rounded-full transition-all duration-200 ease-in-out hover:bg-white hover:border-gray-400 active:scale-95 text-sm backdrop-blur-sm"
              >
                  <BookmarkIcon className="w-4 h-4 mr-2" />
                  {isMobile ? 'Save' : 'Save Model'}
              </button>
            </>
          )}
        </div>
        <div className="flex items-center gap-2 justify-end">
          {(mode === 'fittingRoom' || (mode === 'productStudio' && displayMedia) || (mode === 'campaignStudio' && displayMedia)) && (
            <button 
                onClick={onToggleBrushEditMode}
                className="flex items-center justify-center text-center bg-white/60 border border-borderLight text-textPrimary font-semibold py-2 px-4 rounded-full transition-all duration-200 ease-in-out hover:bg-white hover:border-gray-400 active:scale-95 text-sm backdrop-blur-sm"
            >
                <PencilIcon className="w-4 h-4 mr-2" />
                {isMobile ? 'Edit' : 'Edit with Brush'}
            </button>
          )}
          <div className="flex items-center bg-white/60 border border-borderLight rounded-full backdrop-blur-sm shadow-sm">
              <button 
                  onClick={onShareClick}
                  className="flex items-center justify-center text-center text-textPrimary font-semibold py-2 pl-4 pr-3 transition-colors duration-200 ease-in-out hover:bg-gray-100/50 rounded-l-full active:scale-95 text-sm"
              >
                  <ShareIcon className="w-4 h-4 mr-2" />
                  Share & Export
              </button>
               {displayMedia?.url && (
                    <button 
                        onClick={onDownload}
                        className="flex items-center justify-center text-center border-l border-borderLight text-textPrimary p-2.5 transition-colors duration-200 ease-in-out hover:bg-gray-100/50 rounded-r-full active:scale-95"
                        title="Download 4K"
                    >
                        <DownloadIcon className="w-4 h-4" />
                    </button>
                )}
          </div>
        </div>
      </div>


      {/* Image Display or Placeholder */}
      <div className="relative w-full h-full flex items-center justify-center">
        <AnimatePresence mode="wait">
          {displayMedia?.url ? (
            <MediaComponent />
          ) : (
            <motion.div
              key="placeholder"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.5, ease: 'easeInOut' }}
              className="w-[400px] h-[600px] bg-gray-100 border border-borderLight rounded-lg flex flex-col items-center justify-center p-4 text-center"
            >
              {mode === 'productStudio' ? (
                <>
                  <ImageIcon className="w-16 h-16 text-gray-300 mb-4" />
                  <p className="text-md font-serif text-textSecondary">Select a garment to start creating</p>
                </>
              ) : (
                <>
                  <Spinner />
                  <p className="text-md font-serif text-textSecondary mt-4">Loading Model...</p>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
        
        {/* --- Navigation Arrows --- */}
        {(mode === 'fittingRoom' || mode === 'productStudio' || mode === 'campaignStudio') && (
            <>
                <AnimatePresence>
                    {hasPrevious && (
                        <motion.button
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -20 }}
                            onClick={onPrevious}
                            className="absolute left-4 md:left-8 top-1/2 -translate-y-1/2 z-30 bg-white/60 p-2 rounded-full backdrop-blur-sm shadow-md hover:bg-white transition-all opacity-0 group-hover:opacity-100"
                            aria-label="Previous image"
                        >
                            <ChevronLeftIcon className="w-6 h-6 text-textPrimary" />
                        </motion.button>
                    )}
                </AnimatePresence>
                <AnimatePresence>
                    {hasNext && (
                        <motion.button
                            initial={{ opacity: 0, x: 20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 20 }}
                            onClick={onNext}
                            className="absolute right-4 md:right-8 top-1/2 -translate-y-1/2 z-30 bg-white/60 p-2 rounded-full backdrop-blur-sm shadow-md hover:bg-white transition-all opacity-0 group-hover:opacity-100"
                            aria-label="Next image"
                        >
                            <ChevronRightIcon className="w-6 h-6 text-textPrimary" />
                        </motion.button>
                    )}
                </AnimatePresence>
            </>
        )}
        
        <AnimatePresence>
          {(isLoading || isGeneratingVideo) && (
              <motion.div
                  className="absolute inset-0 bg-white/80 backdrop-blur-md flex flex-col items-center justify-center z-20 rounded-lg p-4"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
              >
                {isBatchGenerating ? (
                    <div className="w-full max-w-sm text-center">
                        <Spinner />
                        <p className="text-lg font-serif text-textPrimary mt-4">{batchProgress.message}</p>
                        <p className="text-sm text-textSecondary mt-1">({batchProgress.current} / {batchProgress.total})</p>
                        <div className="w-full bg-gray-200 rounded-full h-2 mt-4 overflow-hidden">
                          <div className="bg-accent h-2 rounded-full transition-all duration-500" style={{ width: `${(batchProgress.current / batchProgress.total) * 100}%` }}></div>
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center text-center">
                        {getLoadingIcon()}
                        {isGeneratingVideo ? (
                            <>
                                <p className="text-lg font-serif text-textPrimary mt-4">{videoGenerationState.message}</p>
                                {videoGenerationState.subMessage && (
                                     <p className="text-sm text-textSecondary mt-1 max-w-xs">{videoGenerationState.subMessage}</p>
                                )}
                            </>
                        ) : (
                            <>
                                {loadingMessage && (
                                    <p className="text-lg font-serif text-textPrimary mt-4">{loadingMessage}</p>
                                )}
                                {loadingSubMessage && (
                                    <p className="text-sm text-textSecondary mt-1 max-w-xs truncate">{loadingSubMessage}</p>
                                )}
                            </>
                        )}
                    </div>
                )}
                  <button onClick={onCancelOperation} className="mt-6 px-5 py-2 bg-white border border-borderLight rounded-full text-sm font-semibold hover:bg-gray-100 active:scale-95">
                      Cancel
                  </button>
              </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default Canvas;