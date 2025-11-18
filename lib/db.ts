
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import { openDB, IDBPDatabase } from 'idb';
import type { DBSchema } from 'idb';
import { SavedModel, WardrobeItem, Collection, Product, UserDefinedProperty, FeatureSpotlight, MarketingCopy, PoseHistoryCacheItem, AIFitAnalysis, CampaignProject } from '../types';

const DB_NAME = 'virtual-try-on-db';
const DB_VERSION = 4; // Incremented version for campaignProjects
const STORES = ['savedModels', 'wardrobe', 'collections', 'products', 'userDefinedProperties', 'featureSpotlightLibrary', 'marketingCopyLibrary', 'poseHistoryCache', 'fitNotes', 'fitAnalyses', 'campaignProjects'] as const;

interface AppDBSchema extends DBSchema {
  savedModels: {
    key: string;
    value: SavedModel;
  };
  wardrobe: {
    key: string;
    value: WardrobeItem;
  };
  collections: {
    key: string;
    value: Collection;
  };
  products: {
    key: string;
    value: Product;
  };
  userDefinedProperties: {
    key: string;
    value: UserDefinedProperty;
  };
  featureSpotlightLibrary: {
    key: string; // Garment ID
    value: { garmentId: string, features: FeatureSpotlight[] };
  };
  marketingCopyLibrary: {
    key: string; // Garment ID
    value: { garmentId: string, data: MarketingCopy | null, isLoading: boolean, error: string | null };
  };
  poseHistoryCache: {
    key: string; // Signature string
    value: PoseHistoryCacheItem;
    indexes: { 'by-poseId': string };
  };
  fitNotes: {
    key: string;
    value: { key: string, customFitDescription: string };
  };
  fitAnalyses: {
    key: string; // `fit-analysis-${modelId}-${garmentId}-${sizeLabel}`
    value: AIFitAnalysis;
  };
  campaignProjects: {
    key: string;
    value: CampaignProject;
  }
}

// By calling openDB each time, we ensure we always get a fresh, valid connection handle.
// The idb library is optimized to handle this efficiently without opening multiple connections.
const getDb = (): Promise<IDBPDatabase<AppDBSchema>> => {
  return openDB<AppDBSchema>(DB_NAME, DB_VERSION, {
    upgrade(db, oldVersion) {
      // Handle initial creation
      if (oldVersion < 1) {
          if (!db.objectStoreNames.contains('savedModels')) db.createObjectStore('savedModels', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('wardrobe')) db.createObjectStore('wardrobe', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('collections')) db.createObjectStore('collections', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('products')) db.createObjectStore('products', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('userDefinedProperties')) db.createObjectStore('userDefinedProperties', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('featureSpotlightLibrary')) db.createObjectStore('featureSpotlightLibrary', { keyPath: 'garmentId' });
          if (!db.objectStoreNames.contains('marketingCopyLibrary')) db.createObjectStore('marketingCopyLibrary', { keyPath: 'garmentId' });
      }
      // Handle new stores in version 2
      if (oldVersion < 2) {
         if (!db.objectStoreNames.contains('poseHistoryCache')) {
            const store = db.createObjectStore('poseHistoryCache', { keyPath: 'signature' });
            store.createIndex('by-poseId', 'poseId');
         }
         if (!db.objectStoreNames.contains('fitNotes')) {
            db.createObjectStore('fitNotes', { keyPath: 'key' });
         }
      }
      // Handle new stores in version 3
      if (oldVersion < 3) {
          if (!db.objectStoreNames.contains('fitAnalyses')) {
              db.createObjectStore('fitAnalyses'); // Key is provided externally
          }
      }
      // Handle new stores in version 4
      if (oldVersion < 4) {
        if (!db.objectStoreNames.contains('campaignProjects')) {
            db.createObjectStore('campaignProjects', { keyPath: 'id' });
        }
      }
    },
  });
};

export async function saveAllData(data: {
  savedModels: SavedModel[];
  wardrobe: WardrobeItem[];
  collections: Collection[];
  products: Product[];
  userDefinedProperties: UserDefinedProperty[];
  featureSpotlightLibrary: { [garmentId: string]: FeatureSpotlight[] };
  marketingCopyLibrary: { [garmentId: string]: { data: MarketingCopy | null, isLoading: boolean, error: string | null } };
  poseHistoryCache: PoseHistoryCacheItem[];
  fitNotes: { [key: string]: { customFitDescription: string } };
  fitAnalyses: { [key: string]: AIFitAnalysis };
  campaignProjects?: CampaignProject[];
}) {
  try {
    const db = await getDb();
    const tx = db.transaction(STORES, 'readwrite');
    
    const promises = [
      (async () => {
        const store = tx.objectStore('savedModels');
        await store.clear();
        for (const item of data.savedModels) await store.put(item);
      })(),
      (async () => {
        const store = tx.objectStore('wardrobe');
        await store.clear();
        for (const item of data.wardrobe) await store.put(item);
      })(),
      (async () => {
        const store = tx.objectStore('collections');
        await store.clear();
        for (const item of data.collections) await store.put(item);
      })(),
      (async () => {
        const store = tx.objectStore('products');
        await store.clear();
        for (const item of data.products) await store.put(item);
      })(),
      (async () => {
        const store = tx.objectStore('userDefinedProperties');
        await store.clear();
        for (const item of data.userDefinedProperties) await store.put(item);
      })(),
      (async () => {
        const store = tx.objectStore('featureSpotlightLibrary');
        await store.clear();
        for (const [garmentId, features] of Object.entries(data.featureSpotlightLibrary)) {
          await store.put({ garmentId, features });
        }
      })(),
       (async () => {
        const store = tx.objectStore('marketingCopyLibrary');
        await store.clear();
        for (const [garmentId, copyData] of Object.entries(data.marketingCopyLibrary)) {
          await store.put({ garmentId, ...copyData });
        }
      })(),
       (async () => {
        const store = tx.objectStore('poseHistoryCache');
        await store.clear();
        for (const item of data.poseHistoryCache) await store.put(item);
      })(),
      (async () => {
        const store = tx.objectStore('fitNotes');
        await store.clear();
        for (const [key, value] of Object.entries(data.fitNotes)) {
          await store.put({ key, ...value });
        }
      })(),
      (async () => {
        const store = tx.objectStore('fitAnalyses');
        await store.clear();
        for (const [key, analysis] of Object.entries(data.fitAnalyses)) {
          await store.put(analysis, key);
        }
      })(),
    ];

    if (data.campaignProjects) {
        promises.push((async () => {
            const store = tx.objectStore('campaignProjects');
            await store.clear();
            for (const project of data.campaignProjects) {
                await store.put(project);
            }
        })());
    }

    await Promise.all([...promises, tx.done]);
  } catch (error) {
    console.error('Failed to save data to IndexedDB:', error);
    // Don't re-throw, as this could crash the app. The user will just lose their session on refresh.
  }
}

export async function getAllData(): Promise<{
  savedModels: SavedModel[];
  wardrobe: WardrobeItem[];
  collections: Collection[];
  products: Product[];
  userDefinedProperties: UserDefinedProperty[];
  featureSpotlightLibrary: { [garmentId: string]: FeatureSpotlight[] };
  marketingCopyLibrary: { [garmentId: string]: { data: MarketingCopy | null, isLoading: boolean, error: string | null } };
  poseHistoryCache: PoseHistoryCacheItem[];
  fitNotes: { [key: string]: { customFitDescription: string } };
  fitAnalyses: { [key: string]: AIFitAnalysis };
  campaignProjects: CampaignProject[];
} | null> {
  try {
    const db = await getDb();
    const [
        savedModels, 
        wardrobe, 
        collections, 
        products, 
        userDefinedProperties, 
        featureSpotlightLibraryArr, 
        marketingCopyLibraryArr, 
        poseHistoryCache, 
        fitNotesArr, 
        fitAnalysesArr, 
        fitAnalysesKeys,
        campaignProjects
    ] = await Promise.all([
      db.getAll('savedModels'),
      db.getAll('wardrobe'),
      db.getAll('collections'),
      db.getAll('products'),
      db.getAll('userDefinedProperties'),
      db.getAll('featureSpotlightLibrary'),
      db.getAll('marketingCopyLibrary'),
      db.getAll('poseHistoryCache'),
      db.getAll('fitNotes'),
      db.getAll('fitAnalyses'),
      db.getAllKeys('fitAnalyses'),
      db.getAll('campaignProjects'),
    ]);
    
    // If all stores are empty, it might be the first load or an empty database.
    if (savedModels.length === 0 && wardrobe.length === 0 && collections.length === 0 && products.length === 0 && userDefinedProperties.length === 0 && poseHistoryCache.length === 0) {
        return null;
    }

    const featureSpotlightLibrary = featureSpotlightLibraryArr.reduce((acc, { garmentId, features }) => {
        acc[garmentId] = features;
        return acc;
    }, {} as { [garmentId: string]: FeatureSpotlight[] });

    const marketingCopyLibrary = marketingCopyLibraryArr.reduce((acc, { garmentId, ...copyData }) => {
        acc[garmentId] = copyData;
        return acc;
    }, {} as { [garmentId: string]: { data: MarketingCopy | null, isLoading: boolean, error: string | null } });
    
    const fitNotes = fitNotesArr.reduce((acc, { key, customFitDescription }) => {
        acc[key] = { customFitDescription };
        return acc;
    }, {} as { [key: string]: { customFitDescription: string } });

    const fitAnalyses = fitAnalysesArr.reduce((acc, analysis, index) => {
        acc[fitAnalysesKeys[index]] = analysis;
        return acc;
    }, {} as { [key: string]: AIFitAnalysis });


    return { savedModels, wardrobe, collections, products, userDefinedProperties, featureSpotlightLibrary, marketingCopyLibrary, poseHistoryCache, fitNotes, fitAnalyses, campaignProjects };
  } catch (error) {
    console.error('Failed to load data from IndexedDB:', error);
    return null;
  }
}
