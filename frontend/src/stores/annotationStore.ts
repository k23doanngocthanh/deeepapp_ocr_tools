import { create } from 'zustand';
import { BBox, ImageData, Tool, LabelType } from '@/types/annotation';

interface AnnotationState {
  // Images
  images: ImageData[];
  currentImageIndex: number;

  // Canvas state
  scale: number;
  offsetX: number;
  offsetY: number;

  // Selection & tools
  selectedBBoxId: string | null;
  activeTool: Tool;
  activeLabel: LabelType;

  // UI state
  showBBoxes: boolean;
  showLabels: boolean;

  // Actions
  setImages: (images: ImageData[]) => void;
  addImage: (image: ImageData) => void;
  removeImage: (imageId: string) => void;
  setCurrentImageIndex: (index: number) => void;

  addBBox: (bbox: BBox) => void;
  updateBBox: (id: string, updates: Partial<BBox>) => void;
  deleteBBox: (id: string) => void;

  setSelectedBBoxId: (id: string | null) => void;
  setActiveTool: (tool: Tool) => void;
  setActiveLabel: (label: LabelType) => void;

  setScale: (scale: number) => void;
  setOffset: (x: number, y: number) => void;

  toggleBBoxes: () => void;
  toggleLabels: () => void;

  getCurrentImage: () => ImageData | null;
  getSelectedBBox: () => BBox | null;
}

export const useAnnotationStore = create<AnnotationState>((set, get) => ({
  images: [],
  currentImageIndex: 0,

  scale: 1,
  offsetX: 0,
  offsetY: 0,

  selectedBBoxId: null,
  activeTool: 'select',
  activeLabel: 'printed_text',

  showBBoxes: true,
  showLabels: true,

  setImages: (images) => set({ images }),

  addImage: (image) => set((state) => ({
    images: [...state.images, image]
  })),

  removeImage: (imageId) => set((state) => {
    const newImages = state.images.filter(img => img.id !== imageId);
    const newIndex = Math.min(state.currentImageIndex, newImages.length - 1);
    return {
      images: newImages,
      currentImageIndex: Math.max(0, newIndex),
      selectedBBoxId: null,
    };
  }),

  setCurrentImageIndex: (index) => set({
    currentImageIndex: index,
    selectedBBoxId: null,
  }),

  addBBox: (bbox) => set((state) => {
    const images = [...state.images];
    const currentImage = images[state.currentImageIndex];
    if (currentImage) {
      currentImage.bboxes = [...currentImage.bboxes, bbox];
      currentImage.status = 'annotated';
    }
    return { images };
  }),

  updateBBox: (id, updates) => set((state) => {
    const images = [...state.images];
    const currentImage = images[state.currentImageIndex];
    if (currentImage) {
      currentImage.bboxes = currentImage.bboxes.map((bbox) =>
        bbox.id === id ? { ...bbox, ...updates } : bbox
      );
    }
    return { images };
  }),

  deleteBBox: (id) => set((state) => {
    const images = [...state.images];
    const currentImage = images[state.currentImageIndex];
    if (currentImage) {
      currentImage.bboxes = currentImage.bboxes.filter((bbox) => bbox.id !== id);
    }
    return { images, selectedBBoxId: null };
  }),

  setSelectedBBoxId: (id) => set({ selectedBBoxId: id }),
  setActiveTool: (tool) => set({ activeTool: tool }),
  setActiveLabel: (label) => set({ activeLabel: label }),

  setScale: (scale) => set({ scale: Math.max(0.1, Math.min(5, scale)) }),
  setOffset: (offsetX, offsetY) => set({ offsetX, offsetY }),

  toggleBBoxes: () => set((state) => ({ showBBoxes: !state.showBBoxes })),
  toggleLabels: () => set((state) => ({ showLabels: !state.showLabels })),

  getCurrentImage: () => {
    const state = get();
    return state.images[state.currentImageIndex] || null;
  },

  getSelectedBBox: () => {
    const state = get();
    const currentImage = state.getCurrentImage();
    if (!currentImage || !state.selectedBBoxId) return null;
    return currentImage.bboxes.find((b) => b.id === state.selectedBBoxId) || null;
  },
}));
