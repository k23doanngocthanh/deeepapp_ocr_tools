import { useState } from 'react';
import { useAnnotationStore } from '@/stores/annotationStore';
import { useProjectStore } from '@/stores/projectStore';
import { useAuthStore } from '@/stores/authStore';
import { LabelType, LABEL_COLORS, LABEL_NAMES } from '@/types/annotation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { Layers, Move, Type, Globe, Trash2, Copy, ChevronLeft, ChevronRight, Download, Plus, Settings } from 'lucide-react';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api';
import { toast } from 'sonner';

const DEFAULT_LABELS: LabelType[] = [
  'printed_text',
  'handwritten',
  'id_number',
  'date',
  'name',
  'address',
  'signature',
  'stamp',
  'other',
];

export function PropertiesPanel() {
  const {
    images,
    currentImageIndex,
    setCurrentImageIndex,
    getCurrentImage,
    getSelectedBBox,
    updateBBox,
    deleteBBox,
    selectedBBoxId,
    // Add bbox is handled by tools
  } = useAnnotationStore();

  const { currentProject, setCurrentProject } = useProjectStore();
  const { token } = useAuthStore();

  const currentImage = getCurrentImage();
  const selectedBBox = getSelectedBBox();

  // Use project labels if defined, else defaults
  // Note: projects.py labels is JSON list of strings.
  const projectLabels: string[] = currentProject?.labels && currentProject.labels.length > 0
    ? currentProject.labels
    : DEFAULT_LABELS;

  const handleNextImage = () => {
    if (currentImageIndex < images.length - 1) {
      setCurrentImageIndex(currentImageIndex + 1);
    }
  };

  const handlePrevImage = () => {
    if (currentImageIndex > 0) {
      setCurrentImageIndex(currentImageIndex - 1);
    }
  };

  const handleAddLabel = async () => {
    const newLabel = prompt("Enter new label name (e.g., 'title', 'price'):");
    if (!newLabel || !currentProject || !token) return;

    const normalizedLabel = newLabel.toLowerCase().replace(/\s+/g, '_');
    if (projectLabels.includes(normalizedLabel)) {
      toast.error("Label already exists");
      return;
    }

    const updatedLabels = [...projectLabels, normalizedLabel];

    try {
      const updatedProject = await api.put(`/projects/${currentProject.id}`, { labels: updatedLabels }, token);
      if (updatedProject) {
        setCurrentProject(updatedProject);
        toast.success("Label added");
      }
    } catch (error) {
      toast.error("Failed to add label");
    }
  };

  const handleExport = () => {
    if (!currentProject || !token) return;
    // Direct download link
    const url = `http://localhost:5000/api/projects/${currentProject.id}/export/dataset?lang=vi`;

    // We need to pass token. Since it's a GET link, we can't easily add header unless we fetch blob.
    // Ideally we use fetch then create object URL.

    const downloadPromise = fetch(url, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => {
        if (!res.ok) throw new Error("Export failed");
        return res.blob();
      })
      .then(blob => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `dataset_vi_${currentProject.id.slice(0, 8)}.zip`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      });

    toast.promise(downloadPromise, {
      loading: 'Exporting dataset...',
      success: 'Export complete!',
      error: 'Failed to export'
    });
  };

  if (!currentImage) {
    return (
      <div className="properties-panel p-4 text-center text-muted-foreground">
        <Layers className="w-12 h-12 mx-auto mb-3 opacity-30" />
        <p>No images available</p>
      </div>
    );
  }

  return (
    <div className="properties-panel scrollbar-thin h-full flex flex-col">
      {/* 1. Header: Navigation & Export */}
      <div className="p-3 border-b space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={handlePrevImage} disabled={currentImageIndex === 0}>
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <div className="text-xs text-center min-w-[3rem] font-mono">
              {currentImageIndex + 1} / {images.length}
            </div>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={handleNextImage} disabled={currentImageIndex === images.length - 1}>
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
          <Button variant="outline" size="sm" onClick={handleExport} className="h-8 text-xs gap-1">
            <Download className="w-3 h-3" /> Export
          </Button>
        </div>
        <div className="flex justify-between items-center text-xs text-muted-foreground px-1">
          <span className="truncate max-w-[150px]" title={currentImage.name}>{currentImage.name}</span>
          <span>{currentImage.width}x{currentImage.height}</span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {/* 2. Selected BBox Properties */}
        {selectedBBox ? (
          <div className="space-y-5 animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium flex items-center gap-2">
                <div className="w-3 h-3 rounded-full" style={{ backgroundColor: LABEL_COLORS[selectedBBox.label] || '#ccc' }} />
                Selection
              </h3>
              <span className="text-xs text-muted-foreground font-mono">{selectedBBoxId?.slice(0, 8)}</span>
            </div>

            {/* Label Section */}
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <Label className="text-xs text-muted-foreground">Label</Label>
                <Button variant="ghost" size="sm" className="h-5 text-[10px] px-1" onClick={handleAddLabel}>
                  <Plus className="w-3 h-3 mr-1" /> New
                </Button>
              </div>
              <Select
                value={selectedBBox.label}
                onValueChange={(value) => updateBBox(selectedBBox.id, { label: value as LabelType })}
              >
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {projectLabels.map((label) => (
                    <SelectItem key={label} value={label}>
                      <div className="flex items-center gap-2">
                        <div
                          className="w-3 h-3 rounded-sm"
                          style={{ backgroundColor: LABEL_COLORS[label] || '#999' }}
                        />
                        {label}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Text & Language Section */}
            <div className="space-y-3 bg-muted/30 p-2 rounded-md border">
              <div className="flex items-center justify-between">
                <Label className="text-xs text-muted-foreground flex items-center gap-1">
                  <Globe className="w-3 h-3" /> Language
                </Label>
                <div className="flex gap-1">
                  {(['vi', 'en', 'mix'] as const).map((lang) => (
                    <button
                      key={lang}
                      onClick={() => {
                        const updates: any = { language: lang };
                        // Auto-switch text content if available
                        if (lang !== 'mix' && selectedBBox.ocr_data && selectedBBox.ocr_data[lang] !== undefined) {
                          updates.text = selectedBBox.ocr_data[lang];
                        }
                        updateBBox(selectedBBox.id, updates);
                      }}
                      className={cn(
                        'text-[10px] uppercase px-2 py-0.5 rounded border transition-colors',
                        selectedBBox.language === lang
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-background hover:bg-muted border-transparent'
                      )}
                    >
                      {lang}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground flex items-center gap-1">
                  <Type className="w-3 h-3" /> Content
                </Label>
                <textarea
                  value={selectedBBox.text || ''}
                  onChange={(e) => updateBBox(selectedBBox.id, { text: e.target.value })}
                  className="w-full min-h-[80px] p-2 text-sm rounded-md border bg-background resize-none focus:outline-none focus:ring-1 focus:ring-primary"
                  placeholder="Recognized text..."
                />
              </div>
            </div>

            {/* Dimensions */}
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground flex items-center gap-1">
                <Move className="w-3 h-3" /> Geometry
              </Label>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-0.5">
                  <span className="text-[10px] text-muted-foreground">X</span>
                  <Input type="number" className="h-7 text-xs" value={Math.round(selectedBBox.x)} onChange={(e) => updateBBox(selectedBBox.id, { x: Number(e.target.value) })} />
                </div>
                <div className="space-y-0.5">
                  <span className="text-[10px] text-muted-foreground">Y</span>
                  <Input type="number" className="h-7 text-xs" value={Math.round(selectedBBox.y)} onChange={(e) => updateBBox(selectedBBox.id, { y: Number(e.target.value) })} />
                </div>
                <div className="space-y-0.5">
                  <span className="text-[10px] text-muted-foreground">W</span>
                  <Input type="number" className="h-7 text-xs" value={Math.round(selectedBBox.width)} onChange={(e) => updateBBox(selectedBBox.id, { width: Number(e.target.value) })} />
                </div>
                <div className="space-y-0.5">
                  <span className="text-[10px] text-muted-foreground">H</span>
                  <Input type="number" className="h-7 text-xs" value={Math.round(selectedBBox.height)} onChange={(e) => updateBBox(selectedBBox.id, { height: Number(e.target.value) })} />
                </div>
              </div>
            </div>

            <div className="pt-4 flex gap-2">
              <Button variant="secondary" size="sm" className="flex-1 text-xs" onClick={() => {/* copy logic */ }}>
                <Copy className="w-3 h-3 mr-1" /> Clone
              </Button>
              <Button variant="destructive" size="sm" className="flex-1 text-xs" onClick={() => deleteBBox(selectedBBox.id)}>
                <Trash2 className="w-3 h-3 mr-1" /> Delete
              </Button>
            </div>

          </div>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-muted-foreground opacity-50 space-y-4">
            <Move className="w-12 h-12 stroke-1" />
            <p className="text-sm text-center px-4">Select a bounding box to view properties and OCR results.</p>
          </div>
        )}
      </div>
    </div>
  );
}
