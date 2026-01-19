export interface BBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  label: LabelType;
  text?: string;
  language?: 'vi' | 'en' | 'mix';
  confidence?: number;
  flags?: ('uncertain' | 'blur' | 'ignore')[];
  ocr_data?: {
    en?: string;
    en_conf?: number;
    vi?: string;
    vi_conf?: number;
    [key: string]: any;
  };
}

export type LabelType = string;

/* Presets for reference
  | 'printed_text'
  | 'handwritten'
  | 'id_number'
  | 'date'
  | 'name'
  | 'address'
  | 'signature'
  | 'stamp'
  | 'other';
*/

export interface ImageData {
  id: string;
  name: string;
  path: string;
  width: number;
  height: number;
  docType?: string;
  bboxes: BBox[];
  status: 'pending' | 'processing' | 'annotated' | 'reviewed' | 'failed';
}

export interface Project {
  id: string;
  name: string;
  images: ImageData[];
  labels: LabelType[];
  createdAt: Date;
  updatedAt: Date;
}

export type Tool = 'select' | 'bbox' | 'pan' | 'zoom';

export interface CanvasState {
  scale: number;
  offsetX: number;
  offsetY: number;
  selectedBBoxId: string | null;
  activeTool: Tool;
}

export const LABEL_COLORS: Record<string, string> = {
  printed_text: 'hsl(175 80% 50%)',
  handwritten: 'hsl(280 70% 60%)',
  id_number: 'hsl(45 90% 55%)',
  date: 'hsl(200 80% 55%)',
  name: 'hsl(145 70% 45%)',
  address: 'hsl(320 70% 55%)',
  signature: 'hsl(30 80% 55%)',
  stamp: 'hsl(0 70% 55%)',
  other: 'hsl(215 15% 55%)',
};

export const LABEL_NAMES: Record<string, string> = {
  printed_text: 'Printed Text',
  handwritten: 'Handwritten',
  id_number: 'ID Number',
  date: 'Date',
  name: 'Name',
  address: 'Address',
  signature: 'Signature',
  stamp: 'Stamp',
  other: 'Other',
};
