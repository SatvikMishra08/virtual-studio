/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { XIcon, ShareIcon, DownloadIcon, CopyIcon, MailIcon, LinkIcon, CheckCircle2Icon, DatabaseIcon, FileDownIcon, FileUpIcon, ChevronLeftIcon } from './icons';
import { RenderStyle, AppDataExport, ImportReport, SavedModel, WardrobeItem, Collection, Product, Gender, GarmentCategory, UserDefinedProperty, FeatureSpotlight, MarketingCopy, PoseHistoryCacheItem, AIFitAnalysis } from '../types';
import Spinner from './Spinner';
// FIX: Import getFriendlyErrorMessage to handle error message formatting.
import { downloadImage, getFriendlyErrorMessage } from '../lib/utils';
import JSZip from 'jszip';
import saveAs from 'file-saver';

type ImportStrategy = 'merge' | 'overwrite' | 'replaceAll';
type ModalView = 'main' | 'importPreview' | 'importReport' | 'migration';

const GENDERS: Gender[] = ['Unisex', 'Male', 'Female'];
const CATEGORIES: GarmentCategory[] = ['Top', 'Bottom', 'Outerwear', 'Full-Body', 'Accessory', 'Footwear'];

interface ShareExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDownload: (quality: 'standard' | '4k', renderStyle: RenderStyle, setProgress: (p: { percent: number; message: string; }) => void) => Promise<string | void>;
  previewImageUrl: string | null;
  onImportData: (data: AppDataExport, strategy: ImportStrategy) => void;
  appData: {
      savedModels: SavedModel[];
      wardrobe: WardrobeItem[];
      collections: Collection[];
      products: Product[];
      userDefinedProperties: UserDefinedProperty[];
      featureSpotlightLibrary: { [garmentId: string]: FeatureSpotlight[] };
      marketingCopyLibrary: { [garmentId: string]: { data: MarketingCopy | null, isLoading: boolean, error: string | null } };
      fitNotes: { [key: string]: { customFitDescription: string } };
      poseHistoryCache: PoseHistoryCacheItem[];
      fitAnalyses: { [key: string]: AIFitAnalysis };
  };
  importReport: ImportReport | null;
  onClearImportReport: () => void;
  initialTab?: 'share' | 'data';
}

const RENDER_STYLES: { name: RenderStyle, preview: string }[] = [
    { name: 'Digital Clean', preview: 'https://storage.googleapis.com/gemini-95-icons/digital-clean.jpg' },
    { name: 'Studio Portrait', preview: 'https://storage.googleapis.com/gemini-95-icons/studio-portrait.jpg' },
    { name: 'Editorial Film', preview: 'https://storage.googleapis.com/gemini-95-icons/editorial-film.jpg' },
];

const estimateAppDataSize = (data: AppDataExport['content']): number => {
    const largeArrayKeys: (keyof AppDataExport['content'])[] = [
        'savedModels', 'wardrobe', 'collections', 'products', 'poseHistoryCache', 'fitAnalyses'
    ];
    let totalSize = 0;

    for (const key in data) {
        const typedKey = key as keyof typeof data;
        const value = data[typedKey];
        
        if (largeArrayKeys.includes(typedKey) && Array.isArray(value) && value.length > 0) {
            const sampleSize = Math.min(value.length, 10);
            let sampleJsonSize = 0;
            for (let i = 0; i < sampleSize; i++) {
                 try {
                    sampleJsonSize += JSON.stringify(value[i]).length;
                 } catch (e) {
                    return Infinity; // A single item is too big
                 }
            }
            const avgItemSize = sampleJsonSize / sampleSize;
            totalSize += avgItemSize * value.length;
        } else {
             try {
                totalSize += JSON.stringify(value).length;
            } catch (e) {
                return Infinity; // This part is too big on its own
            }
        }
    }
    return totalSize;
};


const ShareExportModal: React.FC<ShareExportModalProps> = ({
    isOpen,
    onClose,
    onDownload,
    previewImageUrl,
    onImportData,
    appData,
    importReport,
    onClearImportReport,
    initialTab,
}) => {
    // Share Image State
    const [quality, setQuality] = useState<'standard' | '4k'>('standard');
    const [renderStyle, setRenderStyle] = useState<RenderStyle>('Digital Clean');
    const [isProcessing, setIsProcessing] = useState(false);
    const [progress, setProgress] = useState({ percent: 0, message: '' });
    const [error, setError] = useState<string | null>(null);
    const [copyStatus, setCopyStatus] = useState<'idle' | 'copied'>('idle');
    
    // Data Management State
    const [activeTab, setActiveTab] = useState<'share' | 'data'>('share');
    const [modalView, setModalView] = useState<ModalView>('main');
    const [exportType, setExportType] = useState<keyof AppDataExport['content'] | 'everything'>('everything');
    const [importFile, setImportFile] = useState<File | null>(null);
    const [importData, setImportData] = useState<AppDataExport | null>(null);
    const [importStrategy, setImportStrategy] = useState<ImportStrategy>('merge');
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Migration State
    const [migrationState, setMigrationState] = useState<{
        garmentsToMigrate: WardrobeItem[];
        migratedGarments: WardrobeItem[];
        currentIndex: number;
    }>({ garmentsToMigrate: [], migratedGarments: [], currentIndex: 0 });
    const [currentMigrationSelections, setCurrentMigrationSelections] = useState<{ gender: Gender; category: GarmentCategory }>({ gender: 'Unisex', category: 'Top' });

    const resetShareState = () => {
        setQuality('standard');
        setRenderStyle('Digital Clean');
        setIsProcessing(false);
        setError(null);
        setProgress({ percent: 0, message: '' });
        setCopyStatus('idle');
    };

    const resetDataState = () => {
        setModalView('main');
        setExportType('everything');
        setImportFile(null);
        setImportData(null);
        setImportStrategy('merge');
        setMigrationState({ garmentsToMigrate: [], migratedGarments: [], currentIndex: 0 });
        onClearImportReport();
    };

    useEffect(() => {
        if (isOpen) {
            setActiveTab(initialTab || 'share');
        } else {
            setTimeout(() => {
                resetShareState();
                resetDataState();
                setActiveTab('share');
            }, 300);
        }
    }, [isOpen, initialTab]);
    
    useEffect(() => {
        if (importReport) {
            setModalView('importReport');
        }
    }, [importReport]);

    const handleDownloadClick = async () => {
        setError(null);
        setIsProcessing(true);
        setProgress({ percent: 0, message: 'Initializing download...' });
        try {
            const resultUrl = await onDownload(quality, renderStyle, setProgress);
            if (resultUrl) {
                const filename = `virtual-try-on-${quality}-${renderStyle.toLowerCase().replace(' ', '-')}-${Date.now()}.png`;
                downloadImage(resultUrl, filename);
            }
            onClose();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to process and download image.');
            setProgress({ percent: progress.percent, message: 'Download Failed' });
        }
    };
    
    const handleExportClick = async () => {
        setIsProcessing(true);
        setError(null);
        const CHUNK_SIZE_MB = 400;
        const CHUNK_SIZE_BYTES = CHUNK_SIZE_MB * 1024 * 1024;
    
        try {
            setProgress({ percent: 5, message: 'Gathering data...' });
            
            const content: AppDataExport['content'] = exportType === 'everything'
                ? appData
                : { [exportType]: appData[exportType as keyof typeof appData] };
    
            setProgress({ percent: 10, message: 'Estimating data size...' });

            const estimatedSize = estimateAppDataSize(content);
    
            if (estimatedSize < CHUNK_SIZE_BYTES) {
                // Standard single file export
                setProgress({ percent: 70, message: 'Compiling JSON...' });
                 const dataToExport: AppDataExport = {
                    appName: "virtual-try-on",
                    fileVersion: "1.1.0",
                    exportedAt: new Date().toISOString(),
                    content,
                };
                const blob = new Blob([JSON.stringify(dataToExport, null, 2)], { type: 'application/json' });
                saveAs(blob, `vto-backup-${exportType}-${new Date().toLocaleDateString('sv')}.json`);
                setProgress({ percent: 100, message: 'Done!' });
            } else {
                // Chunked ZIP export
                const zip = new JSZip();
                const largeKeys: (keyof AppDataExport['content'])[] = ['products', 'wardrobe', 'poseHistoryCache', 'savedModels'];
                const ITEMS_PER_CHUNK = 5000;
                const progressIncrement = 80 / Object.keys(content).length;

                setProgress({ percent: 10, message: 'Preparing ZIP archive...' });

                for (const key in content) {
                    const dataArray = content[key as keyof typeof content];
                    if (largeKeys.includes(key as any) && Array.isArray(dataArray) && dataArray.length > ITEMS_PER_CHUNK) {
                        for (let i = 0; i < dataArray.length; i += ITEMS_PER_CHUNK) {
                            const chunk = dataArray.slice(i, i + ITEMS_PER_CHUNK);
                            zip.file(`${key}_part_${Math.floor(i / ITEMS_PER_CHUNK) + 1}.json`, JSON.stringify(chunk));
                        }
                    } else {
                        zip.file(`${key}.json`, JSON.stringify(dataArray));
                    }
                     setProgress(p => ({ percent: Math.min(90, p.percent + progressIncrement), message: `Archiving ${key}...` }));
                }

                const blob = await zip.generateAsync({
                    type: 'blob',
                    compression: 'DEFLATE',
                    compressionOptions: { level: 6 }
                }, (metadata) => {
                    setProgress({ percent: 90 + (metadata.percent * 0.1), message: `Compressing...` });
                });

                saveAs(blob, `vto-backup-chunked-${exportType}-${new Date().toLocaleDateString('sv')}.zip`);
            }
    
            await new Promise(resolve => setTimeout(resolve, 1500));
            onClose();
    
        } catch (err) {
            setError(getFriendlyErrorMessage(err, "Failed to export data."));
        } finally {
            setIsProcessing(false);
        }
    };
    
    const handleCopyToClipboard = async () => {
        if (!previewImageUrl || copyStatus === 'copied') return;
        try {
            const response = await fetch(previewImageUrl);
            const blob = await response.blob();
            await navigator.clipboard.write([ new ClipboardItem({ [blob.type]: blob }) ]);
            setCopyStatus('copied');
            setTimeout(() => setCopyStatus('idle'), 2000);
        } catch (err) {
            alert("Failed to copy image to clipboard. Your browser might not support this feature.");
        }
    };
    
    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) handleFileDrop(file);
    };
    
    const handleFileDrop = async (file: File) => {
        setImportFile(file);
        setIsProcessing(true);
        setError(null);
    
        try {
            let parsedData: AppDataExport;
    
            if (file.name.endsWith('.zip')) {
                setProgress({ percent: 10, message: 'Unzipping archive...' });
                const zip = await JSZip.loadAsync(file);
                const content: AppDataExport['content'] = {} as any;
                const chunkedData: { [key: string]: any[][] } = {};
    
                // FIX: Use zip.filter to correctly iterate and get typed ZipObject, avoiding errors.
                const files = zip.filter((relativePath, file) => !file.dir);
                for (let i = 0; i < files.length; i++) {
                    const zipEntry = files[i];
                    setProgress({ percent: 10 + (i / files.length * 70), message: `Reading ${zipEntry.name}...` });
                    const fileName = zipEntry.name;
                    const fileContent = await zipEntry.async('string');
                    
                    const partMatch = fileName.match(/(.+)_part_(\d+)\.json$/);
                    if (partMatch) {
                        const key = partMatch[1] as keyof typeof chunkedData;
                        const partIndex = parseInt(partMatch[2], 10) - 1;
                        if (!chunkedData[key]) chunkedData[key] = [];
                        chunkedData[key][partIndex] = JSON.parse(fileContent);
                    } else if (fileName.endsWith('.json')) {
                        const key = fileName.replace('.json', '') as keyof AppDataExport['content'];
                        (content as any)[key] = JSON.parse(fileContent);
                    }
                }
    
                for (const key in chunkedData) {
                    (content as any)[key] = chunkedData[key].flat();
                }
                
                parsedData = { appName: 'virtual-try-on', fileVersion: '1.1.0', exportedAt: new Date().toISOString(), content };
    
            } else if (file.name.endsWith('.json')) {
                setProgress({ percent: 50, message: 'Parsing JSON file...' });
                const fileContent = await file.text();
                parsedData = JSON.parse(fileContent);
            } else {
                throw new Error("Unsupported file type. Please provide a .json or .zip backup file.");
            }
    
            if (parsedData.content) {
                const garmentsToMigrate = (parsedData.content.wardrobe || []).filter(g => !g.gender || !g.category);

                if (garmentsToMigrate.length > 0) {
                    setImportData(parsedData);
                    setMigrationState({ garmentsToMigrate, migratedGarments: [], currentIndex: 0 });
                    setCurrentMigrationSelections({ gender: 'Unisex', category: 'Top' });
                    setModalView('migration');
                } else {
                    setImportData(parsedData);
                    setModalView('importPreview');
                }
            } else {
                throw new Error("Invalid or incompatible data file.");
            }
        } catch (e) {
            setError(getFriendlyErrorMessage(e, "Failed to read file."));
        } finally {
            setIsProcessing(false);
        }
    };

    const handleConfirmImport = () => {
        if (importData) onImportData(importData, importStrategy);
    };

    const handleMigrationNext = () => {
        const currentGarment = migrationState.garmentsToMigrate[migrationState.currentIndex];
        const updatedGarment = { ...currentGarment, ...currentMigrationSelections };
        const newMigratedGarments = [...migrationState.migratedGarments, updatedGarment];
    
        if (migrationState.currentIndex + 1 >= migrationState.garmentsToMigrate.length) {
            const migratedIds = new Set(newMigratedGarments.map(g => g.id));
            const originalUntouchedGarments = (importData?.content.wardrobe || []).filter(g => !migratedIds.has(g.id));
            
            if (importData) {
                setImportData({ ...importData, content: { ...importData.content, wardrobe: [...originalUntouchedGarments, ...newMigratedGarments] } });
            }
            setModalView('importPreview');
            setMigrationState({ garmentsToMigrate: [], migratedGarments: [], currentIndex: 0 });
        } else {
            setMigrationState(prev => ({ ...prev, migratedGarments: newMigratedGarments, currentIndex: prev.currentIndex + 1 }));
            setCurrentMigrationSelections({ gender: 'Unisex', category: 'Top' });
        }
    };

    const shareContent = (
      <div className="space-y-6">
        <div>
          <h3 className="text-lg font-serif tracking-wider text-textPrimary mb-3">Download Quality</h3>
          <div className="grid grid-cols-2 gap-3">
            <button onClick={() => setQuality('standard')} className={`p-4 border rounded-lg text-left ${quality === 'standard' ? 'bg-accent/10 border-accent' : 'hover:bg-gray-100'}`}>
              <p className="font-semibold text-sm">Standard</p>
              <p className="text-xs text-textSecondary">Good for quick sharing.</p>
            </button>
            <button onClick={() => setQuality('4k')} className={`p-4 border rounded-lg text-left ${quality === '4k' ? 'bg-accent/10 border-accent' : 'hover:bg-gray-100'}`}>
              <p className="font-semibold text-sm">4K Upscaled</p>
              <p className="text-xs text-textSecondary">Best for high-res displays.</p>
            </button>
          </div>
        </div>
        <div>
          <h3 className="text-lg font-serif tracking-wider text-textPrimary mb-3">Render Style</h3>
          <div className="grid grid-cols-3 gap-3">
            {RENDER_STYLES.map(style => (
              <button key={style.name} onClick={() => setRenderStyle(style.name)} className={`relative aspect-square border-2 rounded-lg overflow-hidden group ${renderStyle === style.name ? 'border-accent' : 'hover:border-gray-400'}`}>
                <img src={style.preview} alt={style.name} className="w-full h-full object-cover"/>
                <div className="absolute inset-0 bg-black/40 group-hover:bg-black/20 transition-colors"/>
                <p className="absolute bottom-1.5 left-1.5 text-white text-xs font-semibold">{style.name}</p>
                {renderStyle === style.name && <div className="absolute top-1.5 right-1.5 bg-accent text-white p-0.5 rounded-full"><CheckCircle2Icon className="w-4 h-4"/></div>}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <button onClick={handleDownloadClick} className="flex-1 flex items-center justify-center text-center bg-accent text-white font-semibold py-3 px-6 rounded-lg transition-colors hover:bg-accentHover">
            <DownloadIcon className="w-5 h-5 mr-2"/> Download
          </button>
          <button onClick={handleCopyToClipboard} className="flex-1 flex items-center justify-center text-center bg-gray-200 text-textPrimary font-semibold py-3 px-6 rounded-lg hover:bg-gray-300">
            {copyStatus === 'copied' ? <><CheckCircle2Icon className="w-5 h-5 mr-2 text-green-600"/> Copied!</> : <><CopyIcon className="w-5 h-5 mr-2"/> Copy Image</>}
          </button>
        </div>
      </div>
    );

    const migrationContent = () => {
        const currentGarment = migrationState.garmentsToMigrate[migrationState.currentIndex];
        if (!currentGarment) return null;
        
        const isLastItem = migrationState.currentIndex === migrationState.garmentsToMigrate.length - 1;

        return (
            <motion.div key="data-migration" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <div className="space-y-4">
                    <button onClick={() => setModalView('main')} className="flex items-center gap-1 text-sm font-semibold text-textSecondary hover:text-textPrimary"><ChevronLeftIcon className="w-4 h-4" /> Cancel Import</button>
                    <div>
                        <h3 className="text-lg font-serif tracking-wider text-textPrimary">Update Garment Info</h3>
                        <p className="text-sm text-textSecondary">Categorize old items to continue ({migrationState.currentIndex + 1} of {migrationState.garmentsToMigrate.length})</p>
                    </div>
                    <div className="flex gap-4 items-start p-4 bg-gray-50 rounded-lg border border-borderLight">
                        <img src={currentGarment.variants[0].views.front} alt={currentGarment.name} className="w-24 h-24 object-contain rounded-md border bg-white" />
                        <div className="space-y-3 flex-grow">
                            <p className="font-semibold">{currentGarment.name}</p>
                            <div>
                                <label className="text-xs font-semibold text-textSecondary mb-1 block">Gender</label>
                                <select value={currentMigrationSelections.gender} onChange={(e) => setCurrentMigrationSelections(s => ({...s, gender: e.target.value as Gender}))} className="w-full px-3 py-1.5 bg-white border border-borderLight rounded-md focus:outline-none focus:ring-2 focus:ring-accent text-sm">
                                    {GENDERS.map(g => <option key={g} value={g}>{g}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="text-xs font-semibold text-textSecondary mb-1 block">Category</label>
                                <select value={currentMigrationSelections.category} onChange={(e) => setCurrentMigrationSelections(s => ({...s, category: e.target.value as GarmentCategory}))} className="w-full px-3 py-1.5 bg-white border border-borderLight rounded-md focus:outline-none focus:ring-2 focus:ring-accent text-sm">
                                    {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                                </select>
                            </div>
                        </div>
                    </div>
                    <button onClick={handleMigrationNext} className="w-full mt-3 flex items-center justify-center text-center bg-accent text-white font-semibold py-2.5 px-6 rounded-lg transition-colors duration-200 ease-in-out hover:bg-accentHover">
                        {isLastItem ? 'Finish & Continue' : 'Next Item'}
                    </button>
                </div>
            </motion.div>
        );
    };
    
    const dataContent = (
      <AnimatePresence mode="wait">
        {modalView === 'main' && (
            <motion.div key="data-main" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <div className="space-y-6">
                    <div>
                        <h3 className="text-lg font-serif tracking-wider text-textPrimary mb-3 flex items-center gap-2"><FileDownIcon className="w-5 h-5" /> Export Data</h3>
                        <div className="space-y-2">
                            {(['everything', 'savedModels', 'wardrobe'] as const).map(type => (
                                <label key={type} className="flex items-center gap-3 p-3 border rounded-lg cursor-pointer hover:bg-gray-100 has-[:checked]:bg-accent/10 has-[:checked]:border-accent">
                                    <input type="radio" name="export-type" value={type} checked={exportType === type} onChange={() => setExportType(type)} className="w-4 h-4 text-accent focus:ring-accent" />
                                    <span className="font-semibold text-sm capitalize">{type}</span>
                                </label>
                            ))}
                        </div>
                        <button onClick={handleExportClick} className="w-full mt-3 flex items-center justify-center text-center bg-accent text-white font-semibold py-2.5 px-6 rounded-lg transition-colors duration-200 ease-in-out hover:bg-accentHover">
                            <DownloadIcon className="w-5 h-5 mr-2"/> Export Selected Data
                        </button>
                    </div>
                     <div>
                        <h3 className="text-lg font-serif tracking-wider text-textPrimary mb-3 flex items-center gap-2"><FileUpIcon className="w-5 h-5" /> Import Data</h3>
                        <div 
                            onDragOver={e => e.preventDefault()}
                            onDrop={e => { e.preventDefault(); e.dataTransfer.files[0] && handleFileDrop(e.dataTransfer.files[0]); }}
                            onClick={() => fileInputRef.current?.click()}
                            className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center cursor-pointer hover:border-accent hover:bg-accent/5"
                        >
                            <FileUpIcon className="w-10 h-10 mx-auto text-gray-400"/>
                            <p className="mt-2 text-sm font-semibold text-textPrimary">Click to browse or drag & drop</p>
                            <p className="text-xs text-textSecondary">a .json or .zip backup file</p>
                            <input type="file" ref={fileInputRef} onChange={handleFileChange} accept=".json,.zip" className="hidden"/>
                        </div>
                        {error && <p className="text-red-500 text-sm mt-2">{error}</p>}
                    </div>
                </div>
            </motion.div>
        )}
        {modalView === 'migration' && migrationContent()}
        {modalView === 'importPreview' && importData && (
             <motion.div key="data-preview" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <div className="space-y-4">
                    <button onClick={() => setModalView('main')} className="flex items-center gap-1 text-sm font-semibold text-textSecondary hover:text-textPrimary"><ChevronLeftIcon className="w-4 h-4" /> Back</button>
                    <div>
                        <h3 className="text-lg font-serif tracking-wider text-textPrimary">Import Preview</h3>
                        <p className="text-sm text-textSecondary">File: <span className="font-medium">{importFile?.name}</span></p>
                    </div>
                    <div className="p-4 bg-gray-100 rounded-lg space-y-2 text-sm">
                        <p>This file contains:</p>
                        <ul className="list-disc list-inside font-semibold">
                            {importData.content.savedModels && <li>{importData.content.savedModels.length} Saved Models</li>}
                            {importData.content.wardrobe && <li>{importData.content.wardrobe.length} Wardrobe Items</li>}
                            {importData.content.collections && <li>{importData.content.collections.length} Collections</li>}
                            {importData.content.products && <li>{importData.content.products.length} Products</li>}
                            {importData.content.userDefinedProperties && <li>{importData.content.userDefinedProperties.length} Learned AI Properties</li>}
                        </ul>
                    </div>
                     <div>
                        <h4 className="text-sm font-semibold text-textPrimary mb-2">Import Strategy</h4>
                        <div className="space-y-2">
                            <label className="block p-3 border rounded-lg cursor-pointer hover:bg-gray-100 has-[:checked]:bg-accent/10 has-[:checked]:border-accent">
                                <input type="radio" name="import-strategy" value="merge" checked={importStrategy === 'merge'} onChange={() => setImportStrategy('merge')} className="w-4 h-4 mr-3 text-accent focus:ring-accent" />
                                <span className="font-semibold text-sm">Merge</span>
                                <p className="text-xs text-textSecondary ml-7">Add new items. Skip items that already exist.</p>
                            </label>
                            <label className="block p-3 border rounded-lg cursor-pointer hover:bg-gray-100 has-[:checked]:bg-accent/10 has-[:checked]:border-accent">
                                <input type="radio" name="import-strategy" value="overwrite" checked={importStrategy === 'overwrite'} onChange={() => setImportStrategy('overwrite')} className="w-4 h-4 mr-3 text-accent focus:ring-accent" />
                                <span className="font-semibold text-sm">Overwrite</span>
                                <p className="text-xs text-textSecondary ml-7">Add new items. Replace existing items with the same ID.</p>
                            </label>
                            <label className="block p-3 border rounded-lg cursor-pointer hover:bg-gray-100 has-[:checked]:bg-red-50 has-[:checked]:border-red-400">
                                <input type="radio" name="import-strategy" value="replaceAll" checked={importStrategy === 'replaceAll'} onChange={() => setImportStrategy('replaceAll')} className="w-4 h-4 mr-3 text-accent focus:ring-accent" />
                                <span className="font-semibold text-sm text-red-700">Replace All (Destructive)</span>
                                <p className="text-xs text-red-600 ml-7">Deletes all your current data and replaces it with the file's content.</p>
                            </label>
                        </div>
                    </div>
                    <button onClick={handleConfirmImport} className="w-full mt-3 flex items-center justify-center text-center bg-accent text-white font-semibold py-2.5 px-6 rounded-lg transition-colors duration-200 ease-in-out hover:bg-accentHover">
                        Confirm & Import
                    </button>
                </div>
            </motion.div>
        )}
        {modalView === 'importReport' && importReport && (
             <motion.div key="data-report" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <div className="space-y-4 text-center">
                    <CheckCircle2Icon className="w-16 h-16 text-green-500 mx-auto"/>
                    <h3 className="text-xl font-serif tracking-wider text-textPrimary">Import Complete</h3>
                    <div className="p-4 bg-gray-100 rounded-lg space-y-2 text-sm text-left">
                        {importReport.models && <p><strong>Models:</strong> {importReport.models.added} added, {importReport.models.replaced} replaced, {importReport.models.skipped} skipped.</p>}
                        {importReport.wardrobe && <p><strong>Wardrobe:</strong> {importReport.wardrobe.added} added, {importReport.wardrobe.replaced} replaced, {importReport.wardrobe.skipped} skipped.</p>}
                        {importReport.collections && <p><strong>Collections:</strong> {importReport.collections.added} added, {importReport.collections.replaced} replaced, {importReport.collections.skipped} skipped.</p>}
                        {importReport.products && <p><strong>Products:</strong> {importReport.products.added} added, {importReport.products.replaced} replaced, {importReport.products.skipped} skipped.</p>}
                        {importReport.userDefinedProperties && <p><strong>AI Properties:</strong> {importReport.userDefinedProperties.added} added, {importReport.userDefinedProperties.replaced} replaced, {importReport.userDefinedProperties.skipped} skipped.</p>}
                        {importReport.featureSpotlightLibrary && <p><strong>Feature Spotlights:</strong> {importReport.featureSpotlightLibrary.added} added.</p>}
                        {importReport.marketingCopyLibrary && <p><strong>Marketing Kits:</strong> {importReport.marketingCopyLibrary.added} added/replaced.</p>}
                        {importReport.fitNotes && <p><strong>Fit Notes:</strong> {importReport.fitNotes.added} added/replaced.</p>}
                        {importReport.poseHistoryCache && <p><strong>Pose Previews:</strong> {importReport.poseHistoryCache.added} added.</p>}
                    </div>
                    <button onClick={onClose} className="w-full mt-3 flex items-center justify-center text-center bg-accent text-white font-semibold py-2.5 px-6 rounded-lg transition-colors duration-200 ease-in-out hover:bg-accentHover">
                       Done
                    </button>
                </div>
            </motion.div>
        )}
    </AnimatePresence>
    );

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
                        className="relative bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-xl text-textPrimary"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="share-export-title"
                    >
                         <AnimatePresence>
                            {isProcessing && (
                                <motion.div
                                    className="absolute inset-0 bg-white/80 backdrop-blur-sm flex flex-col items-center justify-center p-4 z-20 rounded-2xl"
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    exit={{ opacity: 0 }}
                                >
                                    <Spinner />
                                    <p className="mt-4 font-serif text-lg">{progress.message}</p>
                                    <div className="w-full max-w-xs text-center">
                                        <div className="w-full bg-gray-200 rounded-full h-2.5 mt-4 overflow-hidden">
                                            <div className="bg-accent h-2.5 rounded-full transition-all duration-500" style={{ width: `${progress.percent}%` }}></div>
                                        </div>
                                        <p className="text-sm font-semibold text-textSecondary mt-2">{progress.percent}%</p>
                                    </div>
                                    {error && (
                                        <div className="mt-4 text-center">
                                            <p className="text-red-500 text-sm">{error}</p>
                                            <button onClick={() => setIsProcessing(false)} className="mt-2 text-sm font-semibold text-textSecondary hover:underline">
                                                Close
                                            </button>
                                        </div>
                                    )}
                                </motion.div>
                            )}
                        </AnimatePresence>
                        <div className="flex-shrink-0 flex items-center justify-between p-4 border-b border-borderLight">
                           <div className="flex items-center gap-2">
                                <button onClick={() => setActiveTab('share')} className={`px-4 py-2 text-sm font-semibold rounded-md ${activeTab==='share' ? 'bg-gray-100' : 'text-textSecondary hover:bg-gray-50'}`}>Share Image</button>
                                <button onClick={() => setActiveTab('data')} className={`px-4 py-2 text-sm font-semibold rounded-md ${activeTab==='data' ? 'bg-gray-100' : 'text-textSecondary hover:bg-gray-50'}`}>Manage Data</button>
                           </div>
                            <button onClick={onClose} className="p-1 rounded-full text-textSecondary hover:bg-gray-100 hover:text-textPrimary" aria-label="Close dialog">
                                <XIcon className="w-6 h-6" />
                            </button>
                        </div>

                        <div className="flex flex-col md:flex-row flex-grow min-h-0">
                            {/* Left Column: Image Preview / Data View */}
                            <div className="md:w-1/2 lg:w-3/5 flex-shrink-0 p-6 flex items-center justify-center bg-gray-50/70 border-b md:border-b-0 md:border-r border-borderLight">
                                <AnimatePresence mode="wait">
                                    <motion.div
                                        key={activeTab}
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 1 }}
                                        exit={{ opacity: 0 }}
                                        className="w-full h-full flex items-center justify-center"
                                    >
                                    {activeTab === 'share' && (
                                        previewImageUrl ? (
                                            <img src={previewImageUrl} alt="Export preview" className="max-w-full max-h-full h-auto w-auto object-contain rounded-lg shadow-md" />
                                        ) : (
                                            <div className="w-full aspect-[2/3] bg-gray-200 rounded-lg flex items-center justify-center text-textSecondary">
                                                No image available
                                            </div>
                                        )
                                    )}
                                    {activeTab === 'data' && (
                                        <div className="text-center">
                                            <DatabaseIcon className="w-24 h-24 text-gray-300 mx-auto" />
                                            <h3 className="text-2xl font-serif mt-4 text-textPrimary">Data Management</h3>
                                            <p className="text-textSecondary mt-1">Export, import, and back up your project data.</p>
                                        </div>
                                    )}
                                    </motion.div>
                                </AnimatePresence>
                            </div>

                            {/* Right Column: Controls */}
                            <div className="md:w-1/2 lg:w-2/5 flex-grow p-6 flex flex-col overflow-y-auto">
                                <AnimatePresence mode="wait">
                                    {activeTab === 'share' ? (
                                        <motion.div key="share" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                                            {shareContent}
                                        </motion.div>
                                    ) : (
                                        <motion.div key="data" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                                            {dataContent}
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export default ShareExportModal;