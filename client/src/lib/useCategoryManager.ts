import { useState, useCallback } from 'react';
import { api } from './api';

/**
 * Category manager configuration
 */
export interface CategoryConfig {
  /** localStorage key, e.g. 'lifeos_skill_categories' */
  storageKey: string;
  /** Default category list (used when localStorage is empty) */
  defaults: readonly string[];
  /** Category name to assign when a category is deleted */
  fallbackCategory: string;
  /** Emoji icon pool for category cards */
  icons: readonly string[];
  /** Emoji for the "All" card */
  allIcon: string;
  /** Module English name for API calls (e.g. 'learning', 'travel') */
  moduleName: string;
  /** Dialog title, e.g. '管理技能树分类' */
  dialogTitle: string;
  /** Section title, e.g. '技能树分类' */
  sectionTitle: string;
}

function loadFromStorage(key: string, defaults: string[]): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);
  } catch {}
  return [...defaults];
}

function saveToStorage(key: string, cats: string[]) {
  localStorage.setItem(key, JSON.stringify(cats));
}

/**
 * Reusable hook for category/tree management.
 * Used by LearningPage, TravelPage, GoalsPage, FinancePage, HealthPage, etc.
 *
 * IMPORTANT: 为遵守 React Hooks 规则（hook 不能在条件/循环中调用），
 * 本 hook 总是被调用，通过 `config` 是否为 `null/undefined` 来禁用功能。
 * 这样 GenericListPage 在 /social（无分类）与 /insights（有分类）之间切换时，
 * hook 数量保持一致，避免 React error #300。
 */
function useCategoryManagerImpl(config: CategoryConfig | null | undefined) {
  const enabled = !!config;
  const storageKey = config?.storageKey ?? '';
  const defaults = config?.defaults ?? [];
  const fallbackCategory = config?.fallbackCategory ?? '未分类';
  const moduleName = config?.moduleName ?? '';
  const icons = config?.icons ?? ['📦'];

  const [categories, setCategories] = useState<string[]>(() => enabled ? loadFromStorage(storageKey, [...defaults]) : []);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [manageOpen, setManageOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<{ index: number; value: string } | null>(null);

  const refreshCategories = useCallback(() => {
    if (!enabled) return;
    setCategories(loadFromStorage(storageKey, [...defaults]));
  }, [enabled, storageKey, defaults]);

  const selectCategory = useCallback((cat: string | null) => {
    if (!enabled) return;
    setSelectedCategory(cat);
  }, [enabled]);

  /** Toggle: if already selected, deselect; otherwise select */
  const toggleCategory = useCallback((cat: string) => {
    if (!enabled) return;
    setSelectedCategory(prev => prev === cat ? null : cat);
  }, [enabled]);

  const addCategory = useCallback(() => {
    if (!enabled) return;
    const newCats = [...categories, '新分类'];
    setCategories(newCats);
    saveToStorage(storageKey, newCats);
    setEditingIndex({ index: newCats.length - 1, value: '新分类' });
  }, [enabled, categories, storageKey]);

  const renameCategory = useCallback(async (idx: number, newName: string) => {
    if (!enabled) return;
    const oldName = categories[idx];
    const newCats = [...categories];
    newCats[idx] = newName;
    setCategories(newCats);
    saveToStorage(storageKey, newCats);
    try {
      const items = await api.list<{ id: number; category: string }>(moduleName);
      for (const item of items) {
        if (item.category === oldName) {
          await api.update(moduleName, item.id, { ...item, category: newName });
        }
      }
    } catch (err) {
      console.error(`Failed to migrate items for category rename:`, err);
    }
    setEditingIndex(null);
  }, [enabled, categories, storageKey, moduleName]);

  const deleteCategory = useCallback(async (idx: number) => {
    if (!enabled) return;
    const cat = categories[idx];
    if (!confirm(`确定删除分类"${cat}"？该分类下的记录将移至"${fallbackCategory}"。`)) return;
    const newCats = categories.filter((_, i) => i !== idx);
    setCategories(newCats);
    saveToStorage(storageKey, newCats);
    try {
      const items = await api.list<{ id: number; category: string }>(moduleName);
      for (const item of items) {
        if (item.category === cat) {
          await api.update(moduleName, item.id, { ...item, category: fallbackCategory });
        }
      }
    } catch (err) {
      console.error(`Failed to migrate items for category deletion:`, err);
    }
    if (selectedCategory === cat) setSelectedCategory(null);
  }, [enabled, categories, storageKey, moduleName, fallbackCategory, selectedCategory]);

  const startEdit = useCallback((idx: number) => {
    if (!enabled) return;
    setEditingIndex({ index: idx, value: categories[idx] });
  }, [enabled, categories]);

  const confirmEdit = useCallback((newName: string) => {
    if (!enabled) return;
    if (editingIndex && newName.trim()) {
      renameCategory(editingIndex.index, newName.trim());
    } else {
      setEditingIndex(null);
    }
  }, [enabled, editingIndex, renameCategory]);

  const cancelEdit = useCallback(() => {
    setEditingIndex(null);
  }, []);

  /**
   * Compute per-category item counts.
   * Pass the full data array.
   */
  const getCategoryCounts = useCallback((data: any[]): Record<string, number> => {
    if (!enabled) return {};
    const counts: Record<string, number> = {};
    data.forEach(item => {
      const c = item.category || fallbackCategory;
      counts[c] = (counts[c] || 0) + 1;
    });
    return counts;
  }, [enabled, fallbackCategory]);

  /**
   * Filter data by selected category.
   */
  const getFilteredData = useCallback((data: any[]): any[] => {
    if (!selectedCategory) return data;
    return data.filter(item => item.category === selectedCategory);
  }, [selectedCategory]);

  /**
   * Get the icon for a category at given index.
   */
  const getCategoryIcon = useCallback((idx: number): string => {
    return icons[idx % icons.length];
  }, [icons]);

  return {
    categories,
    selectedCategory,
    manageOpen,
    setManageOpen,
    editingIndex,
    setEditingIndex,
    refreshCategories,
    selectCategory,
    toggleCategory,
    addCategory,
    renameCategory,
    deleteCategory,
    startEdit,
    confirmEdit,
    cancelEdit,
    getCategoryCounts,
    getFilteredData,
    getCategoryIcon,
    config: config ?? null,
  };
}

// 重载签名：传入完整 config 时返回类型 config 为非空 CategoryConfig
type CategoryManagerReturn<C extends CategoryConfig | null | undefined> =
  Omit<ReturnType<typeof useCategoryManagerImpl>, 'config'> & {
    config: C extends CategoryConfig ? CategoryConfig : null;
  };

export function useCategoryManager(config: CategoryConfig): CategoryManagerReturn<CategoryConfig>;
export function useCategoryManager(config: null | undefined): CategoryManagerReturn<null>;
export function useCategoryManager(config: CategoryConfig | null | undefined): CategoryManagerReturn<CategoryConfig | null>;
export function useCategoryManager(config: CategoryConfig | null | undefined): CategoryManagerReturn<CategoryConfig | null> {
  return useCategoryManagerImpl(config) as CategoryManagerReturn<CategoryConfig | null>;
}
