/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useRef, useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { XIcon, Trash2Icon, RotateCcwIcon, ArrowRightIcon, EyeIcon, PencilIcon } from './icons';
import Spinner from './Spinner';

interface BrushEditorProps {
  imageUrl: string;
  onCancel: () => void;
  onApply: (maskDataUrl: string, prompt: string) => void;
}

const BrushEditor: React.FC<BrushEditorProps> = ({ imageUrl, onCancel, onApply }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement>(null);
  const tempPreviewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageRef = useRef<HTMLImageElement>(null);


  const [brushSize, setBrushSize] = useState(40);
  const [isErasing, setIsErasing] = useState(false);
  const [brushPreset, setBrushPreset] = useState<'hard' | 'soft'>('hard');
  const [isPreviewingMask, setIsPreviewingMask] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [imageSize, setImageSize] = useState({ width: 0, height: 0, top: 0, left: 0 });

  const isDrawing = useRef(false);
  const lastPoint = useRef<{ x: number; y: number } | null>(null);
  const history = useRef<ImageData[]>([]);

  const getCanvasContext = (canvas: HTMLCanvasElement | null) => {
    return canvas?.getContext('2d', { willReadFrequently: true });
  };
  
  const renderMaskPreview = useCallback(() => {
    const displayCtx = getCanvasContext(displayCanvasRef.current);
    const maskCanvas = maskCanvasRef.current;
    if (!displayCtx || !maskCanvas) return;
  
    displayCtx.clearRect(0, 0, displayCtx.canvas.width, displayCtx.canvas.height);
  
    if (isPreviewingMask) {
      if (!tempPreviewCanvasRef.current) {
        tempPreviewCanvasRef.current = document.createElement('canvas');
      }
      const tempCanvas = tempPreviewCanvasRef.current;
      tempCanvas.width = maskCanvas.width;
      tempCanvas.height = maskCanvas.height;
      const tempCtx = tempCanvas.getContext('2d');
  
      if (tempCtx) {
        // Draw mask
        tempCtx.drawImage(maskCanvas, 0, 0);
        // Overlay with red color
        tempCtx.globalCompositeOperation = 'source-in';
        tempCtx.fillStyle = 'rgba(239, 68, 68, 0.7)'; // red-500 with transparency
        tempCtx.fillRect(0, 0, tempCanvas.width, tempCanvas.height);
        // Draw back to display canvas
        displayCtx.globalCompositeOperation = 'source-over';
        displayCtx.drawImage(tempCanvas, 0, 0, displayCtx.canvas.width, displayCtx.canvas.height);
      }
    }
  }, [isPreviewingMask]);

  const setupCanvases = useCallback(() => {
    const imageElement = imageRef.current;
    const container = containerRef.current;
    if (!imageElement || !container || !displayCanvasRef.current || !maskCanvasRef.current) return;

    const containerRect = container.getBoundingClientRect();
    const imgAspectRatio = imageElement.naturalWidth / imageElement.naturalHeight;
    const containerAspectRatio = containerRect.width / containerRect.height;

    let clientWidth, clientHeight, offsetTop, offsetLeft;

    if (imgAspectRatio > containerAspectRatio) {
        clientWidth = containerRect.width;
        clientHeight = clientWidth / imgAspectRatio;
    } else {
        clientHeight = containerRect.height;
        clientWidth = clientHeight * imgAspectRatio;
    }

    offsetLeft = (containerRect.width - clientWidth) / 2;
    offsetTop = (containerRect.height - clientHeight) / 2;
    
    setImageSize({ width: clientWidth, height: clientHeight, top: offsetTop, left: offsetLeft });

    displayCanvasRef.current.width = clientWidth;
    displayCanvasRef.current.height = clientHeight;
    maskCanvasRef.current.width = imageElement.naturalWidth;
    maskCanvasRef.current.height = imageElement.naturalHeight;

    const maskCtx = getCanvasContext(maskCanvasRef.current);
    if(maskCtx) {
        maskCtx.fillStyle = 'black';
        maskCtx.fillRect(0, 0, maskCtx.canvas.width, maskCtx.canvas.height);
        if (history.current.length === 0) {
            history.current = [maskCtx.getImageData(0, 0, maskCtx.canvas.width, maskCtx.canvas.height)];
        } else {
            maskCtx.putImageData(history.current[history.current.length - 1], 0, 0);
        }
    }
    renderMaskPreview();
  }, [renderMaskPreview]);
  
  useEffect(() => {
    window.addEventListener('resize', setupCanvases);
    return () => window.removeEventListener('resize', setupCanvases);
  }, [setupCanvases]);

  useEffect(() => {
    renderMaskPreview();
  }, [isPreviewingMask, renderMaskPreview]);

  const getCoords = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return { x: 0, y: 0, pressure: 0.5 };
    const rect = canvas.getBoundingClientRect();
    const touch = 'touches' in e ? e.touches[0] : null;
    let pressure = 0.5;
    if (touch && 'force' in touch && (touch as any).force > 0) {
        pressure = (touch as any).force;
    } else if ('pressure' in e && (e.pressure as number) > 0) {
        pressure = e.pressure as number;
    }

    return {
      x: (touch ? touch.clientX : (e as React.MouseEvent).clientX) - rect.left,
      y: (touch ? touch.clientY : (e as React.MouseEvent).clientY) - rect.top,
      pressure,
    };
  };

  const drawOnCanvas = (x: number, y: number, pressure: number) => {
    const displayCtx = getCanvasContext(displayCanvasRef.current);
    const maskCtx = getCanvasContext(maskCanvasRef.current);
    if (!displayCtx || !maskCtx || !lastPoint.current) return;

    const scaleX = maskCtx.canvas.width / displayCtx.canvas.width;
    const scaleY = maskCtx.canvas.height / displayCtx.canvas.height;
    const currentBrushSize = brushSize * (pressure > 0.1 ? pressure : 0.5);

    const draw = (ctx: CanvasRenderingContext2D, isMask: boolean) => {
        const size = isMask ? currentBrushSize * scaleX : currentBrushSize;
        ctx.lineWidth = size;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if(isMask) {
            ctx.strokeStyle = isErasing ? 'black' : 'white';
            ctx.globalCompositeOperation = 'source-over';
        } else {
            ctx.strokeStyle = 'rgba(239, 68, 68, 0.7)';
            ctx.globalCompositeOperation = isErasing ? 'destination-out' : 'source-over';
        }

        if (brushPreset === 'soft') {
            ctx.shadowBlur = size / 2;
            ctx.shadowColor = isMask ? (isErasing ? 'black' : 'white') : 'rgba(239, 68, 68, 0.7)';
        } else {
            ctx.shadowBlur = 0;
        }

        ctx.beginPath();
        ctx.moveTo(
            isMask ? lastPoint.current.x * scaleX : lastPoint.current.x,
            isMask ? lastPoint.current.y * scaleY : lastPoint.current.y
        );
        ctx.lineTo(
            isMask ? x * scaleX : x,
            isMask ? y * scaleY : y
        );
        ctx.stroke();
        ctx.shadowBlur = 0; // Reset for performance
    };
    
    if (!isPreviewingMask) draw(displayCtx, false);
    draw(maskCtx, true);
    
    lastPoint.current = { x, y };
  };

  const handleStartDrawing = (e: React.MouseEvent | React.TouchEvent) => {
    isDrawing.current = true;
    const { x, y } = getCoords(e);
    lastPoint.current = { x, y };

    const maskCtx = getCanvasContext(maskCanvasRef.current);
    if(maskCtx) {
        history.current.push(maskCtx.getImageData(0, 0, maskCtx.canvas.width, maskCtx.canvas.height));
        if (history.current.length > 20) history.current.shift(); // Limit undo history
    }
  };

  const handleDrawing = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawing.current) return;
    e.preventDefault();
    const { x, y, pressure } = getCoords(e);
    drawOnCanvas(x, y, pressure);
    if(isPreviewingMask) renderMaskPreview();
  };
  
  const handleEndDrawing = () => { isDrawing.current = false; lastPoint.current = null; };
  
  const handleUndo = () => {
    if (history.current.length <= 1) return;
    history.current.pop();
    const lastState = history.current[history.current.length - 1];
    
    const maskCtx = getCanvasContext(maskCanvasRef.current);
    if (maskCtx) {
        maskCtx.putImageData(lastState, 0, 0);
        renderMaskPreview();
    }
  };

  const handleClear = () => {
    const maskCtx = getCanvasContext(maskCanvasRef.current);
    if (maskCtx) {
      maskCtx.fillStyle = 'black';
      maskCtx.fillRect(0, 0, maskCtx.canvas.width, maskCtx.canvas.height);
      history.current = [maskCtx.getImageData(0, 0, maskCtx.canvas.width, maskCtx.canvas.height)];
      renderMaskPreview();
    }
  };

  const handleApply = async () => {
    const maskCanvas = maskCanvasRef.current;
    if (!maskCanvas || !prompt.trim()) return;
    setIsLoading(true);
    const maskDataUrl = maskCanvas.toDataURL('image/png');
    await onApply(maskDataUrl, prompt);
  };

  return (
    <AnimatePresence>
      <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40 flex items-center justify-center p-4"
          onClick={onCancel}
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
              {/* Left: Canvas */}
              <div ref={containerRef} className="flex-grow w-2/3 bg-gray-100 flex items-center justify-center p-4 relative">
                  <img 
                      ref={imageRef}
                      src={imageUrl} 
                      alt="Model to edit" 
                      className="max-w-full max-h-full object-contain pointer-events-none" 
                      onLoad={setupCanvases}
                  />
                  <canvas
                      ref={displayCanvasRef}
                      className="absolute"
                      style={{
                          width: `${imageSize.width}px`,
                          height: `${imageSize.height}px`,
                          top: `${imageSize.top}px`,
                          left: `${imageSize.left}px`,
                          touchAction: 'none',
                          cursor: 'crosshair',
                      }}
                      onMouseDown={handleStartDrawing}
                      onMouseMove={handleDrawing}
                      onMouseUp={handleEndDrawing}
                      onMouseLeave={handleEndDrawing}
                      onTouchStart={handleStartDrawing}
                      onTouchMove={handleDrawing}
                      onTouchEnd={handleEndDrawing}
                  />
                  <canvas ref={maskCanvasRef} className="hidden" />
              </div>

              {/* Right: Controls Panel */}
              <div className="w-1/3 flex-shrink-0 flex flex-col bg-white border-l border-borderLight">
                  <div className="p-4 border-b border-borderLight flex items-center justify-between">
                      <h2 className="text-2xl font-serif tracking-wider text-textPrimary flex items-center gap-2">
                          <PencilIcon className="w-5 h-5 text-accent"/>
                          Edit with Brush
                      </h2>
                      <button onClick={onCancel} className="p-1 rounded-full text-textSecondary hover:bg-gray-100" aria-label="Close">
                          <XIcon className="w-6 h-6" />
                      </button>
                  </div>
                  
                  <div className="p-6 space-y-6 overflow-y-auto flex-grow">
                      <div>
                          <label htmlFor="brush-size" className="block text-sm font-semibold text-textPrimary mb-1">Brush Size</label>
                          <input id="brush-size" type="range" min="5" max="150" value={brushSize} onChange={(e) => setBrushSize(Number(e.target.value))} className="w-full" />
                      </div>
                      
                      <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-textPrimary mr-2">Brush Type:</p>
                          <div className="p-0.5 bg-gray-200 rounded-lg flex">
                              <button onClick={() => setBrushPreset('hard')} className={`py-1.5 px-3 rounded-md text-xs font-semibold ${brushPreset === 'hard' ? 'bg-white shadow-sm' : ''}`}>Hard</button>
                              <button onClick={() => setBrushPreset('soft')} className={`py-1.5 px-3 rounded-md text-xs font-semibold ${brushPreset === 'soft' ? 'bg-white shadow-sm' : ''}`}>Soft</button>
                          </div>
                      </div>

                      <div className="flex items-center flex-wrap gap-2">
                           <button onClick={() => setIsErasing(!isErasing)} className={`py-2 px-3 rounded-md border text-sm font-semibold whitespace-nowrap ${isErasing ? 'bg-accent/10 border-accent text-accent' : 'border-gray-300 bg-white hover:bg-gray-100'}`}>Erase</button>
                           <button onClick={handleUndo} title="Undo" className="p-2 rounded-md border border-gray-300 bg-white hover:bg-gray-100"><RotateCcwIcon className="w-5 h-5"/></button>
                           <button onClick={handleClear} title="Clear Mask" className="p-2 rounded-md border border-gray-300 bg-white hover:bg-gray-100"><Trash2Icon className="w-5 h-5"/></button>
                           <button onClick={() => setIsPreviewingMask(!isPreviewingMask)} title="Preview Mask" className={`p-2 rounded-md border ${isPreviewingMask ? 'bg-accent/10 border-accent text-accent' : 'border-gray-300 bg-white hover:bg-gray-100'}`}><EyeIcon className="w-5 h-5"/></button>
                      </div>

                      <div>
                          <label htmlFor="edit-prompt" className="block text-sm font-semibold text-textPrimary mb-1">Describe your edit</label>
                          <input
                              id="edit-prompt"
                              type="text"
                              value={prompt}
                              onChange={(e) => setPrompt(e.target.value)}
                              placeholder="e.g., add a gold necklace"
                              className="w-full px-4 py-3 bg-white text-textPrimary border border-borderLight rounded-md focus:outline-none focus:ring-2 focus:ring-accent"
                          />
                      </div>
                  </div>
                  
                  <div className="p-4 border-t border-borderLight flex-shrink-0 bg-slate-50/50">
                      <div className="flex items-center gap-3 w-full">
                          <button onClick={onCancel} className="flex-1 text-sm font-semibold py-3 px-4 rounded-lg bg-gray-200 hover:bg-gray-300">Cancel</button>
                          <button onClick={handleApply} disabled={!prompt.trim() || isLoading} className="flex-1 flex items-center justify-center gap-2 text-sm font-semibold p-3 bg-accent text-white rounded-lg hover:bg-accentHover disabled:bg-gray-400">
                              {isLoading ? <Spinner /> : <ArrowRightIcon className="w-5 h-5" />} Apply Edit
                          </button>
                      </div>
                  </div>
              </div>
          </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};

export default BrushEditor;