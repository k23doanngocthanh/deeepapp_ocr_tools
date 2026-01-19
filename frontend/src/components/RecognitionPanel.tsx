import { useState } from 'react';
import { useAnnotationStore } from '@/stores/annotationStore';
import { useAuthStore } from '@/stores/authStore';
import { api } from '@/lib/api';
import { LABEL_COLORS, LABEL_NAMES } from '@/types/annotation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Play, Check, AlertTriangle, Languages, Image as ImageIcon, Globe, CheckCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

export function RecognitionPanel() {
  const { getCurrentImage, updateBBox } = useAnnotationStore();
  const currentImage = getCurrentImage();
  const { token } = useAuthStore();
  const [isRunningOCR, setIsRunningOCR] = useState(false);

  const handleRunRecognition = async () => {
    if (!currentImage) return;

    setIsRunningOCR(true);
    try {
      if (token) {
        // Get pending bboxes (those without text)
        const pendingBBoxes = currentImage.bboxes.filter(b => !b.text);
        const bboxIds = pendingBBoxes.map(b => b.id);

        if (bboxIds.length === 0) return;

        const results: any[] = await api.post('/ocr/predict', {
          imageId: currentImage.id,
          bboxIds: bboxIds
        }, token);

        // Update store
        results.forEach(res => {
          updateBBox(res.id, {
            text: res.text,
            confidence: res.confidence,
            ocr_data: res.ocr_data
          });
        });
        toast.success(`Recognized ${results.length} regions`);
      }
    } catch (err) {
      console.error("OCR Error:", err);
      toast.error("OCR failed");
    } finally {
      setIsRunningOCR(false);
    }
  };

  const handleUpdateBBox = async (id: string, updates: Partial<any>, sync: boolean = false) => {
    // Always update local store immediately for UI responsiveness
    updateBBox(id, updates);

    if (sync) {
      try {
        if (token) {
          await api.put(`/projects/bboxes/${id}`, updates, token);
        }
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleBulkLanguage = async (lang: 'vi' | 'en' | 'mix') => {
    if (!currentImage) return;
    toast.info(`Switching all to ${lang.toUpperCase()}...`);

    const promises = currentImage.bboxes.map(async (bbox) => {
      const updates: any = { language: lang };
      if (lang !== 'mix' && bbox.ocr_data && bbox.ocr_data[lang]) {
        updates.text = bbox.ocr_data[lang];
      }
      // Update local
      updateBBox(bbox.id, updates);
      // Update server
      try {
        if (token) await api.put(`/projects/bboxes/${bbox.id}`, updates, token);
      } catch (e) { console.error(e); }
    });

    await Promise.all(promises);
    toast.success("Updated all regions.");
  };

  if (!currentImage) {
    return (
      <div className="flex-1 flex items-center justify-center text-muted-foreground">
        <div className="text-center">
          <ImageIcon className="w-16 h-16 mx-auto mb-4 opacity-30" />
          <p className="text-lg font-medium">No image selected</p>
          <p className="text-sm">Upload and annotate an image first</p>
        </div>
      </div>
    );
  }

  const bboxesWithText = currentImage.bboxes.filter((b) => b.text);
  const bboxesWithoutText = currentImage.bboxes.filter((b) => !b.text);

  return (
    <div className="flex-1 flex">
      {/* Main content */}
      <div className="flex-1 p-6 overflow-y-auto scrollbar-thin">
        <div className="h-full w-full max-w-5xl mx-auto">
          <div className="mb-6">
            <h2 className="text-2xl font-semibold mb-2">Text Recognition</h2>
            <p className="text-muted-foreground">
              Run VietOCR on bounding boxes and correct the recognized text
            </p>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-4 mb-6">
            <div className="bg-card rounded-xl p-4 border border-border">
              <p className="text-sm text-muted-foreground">Total BBoxes</p>
              <p className="text-2xl font-semibold">{currentImage.bboxes.length}</p>
            </div>
            <div className="bg-card rounded-xl p-4 border border-border">
              <p className="text-sm text-muted-foreground">Recognized</p>
              <p className="text-2xl font-semibold text-bbox-success">{bboxesWithText.length}</p>
            </div>
            <div className="bg-card rounded-xl p-4 border border-border">
              <p className="text-sm text-muted-foreground">Pending</p>
              <p className="text-2xl font-semibold text-bbox-warning">{bboxesWithoutText.length}</p>
            </div>
          </div>

          {/* Actions Bar */}
          <div className="flex flex-col md:flex-row gap-4 mb-6 items-stretch md:items-center">
            {/* Run OCR Block */}
            <div className="flex-1 bg-card rounded-xl p-3 border border-border flex items-center justify-between shadow-sm">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-primary/10 rounded-full text-primary">
                  <Play className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-medium text-sm">Run Auto Recognition</h3>
                  <p className="text-xs text-muted-foreground">
                    Process {bboxesWithoutText.length} pending items
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                disabled={bboxesWithoutText.length === 0 || isRunningOCR}
                onClick={() => handleRunRecognition()}
              >
                {isRunningOCR ? 'Running...' : 'Run OCR'}
              </Button>
            </div>

            {/* Bulk Language Block */}
            <div className="flex-1 bg-card rounded-xl p-3 border border-border flex items-center justify-between shadow-sm">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-secondary/80 rounded-full">
                  <Globe className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-medium text-sm">Bulk Language</h3>
                  <p className="text-xs text-muted-foreground">
                    Apply to all {currentImage.bboxes.length} items
                  </p>
                </div>
              </div>
              <div className="flex gap-1 bg-muted/30 p-1 rounded-lg">
                {['vi', 'en', 'mix'].map(lang => (
                  <Button
                    key={lang}
                    variant="ghost"
                    size="sm"
                    className="h-7 px-3 text-xs uppercase hover:bg-background shadow-none"
                    onClick={() => handleBulkLanguage(lang as any)}
                  >
                    {lang}
                  </Button>
                ))}
              </div>
            </div>
          </div>

          {/* BBox Text List - Split View */}
          <div className="space-y-4">
            {currentImage.bboxes.map((bbox, index) => (
              <div
                key={bbox.id}
                className="bg-card rounded-lg border border-border overflow-hidden shadow-sm flex flex-col md:flex-row min-h-[140px]"
              >
                {/* Left: Image Crop (50%) */}
                <div className="md:w-1/2 bg-muted/10 border-b md:border-b-0 md:border-r relative flex items-center justify-center p-4 overflow-hidden group">
                  <div className="relative max-w-full max-h-full overflow-auto scrollbar-thin">
                    {/* Crop image container */}
                    <div style={{ width: bbox.width, height: bbox.height, position: 'relative', overflow: 'hidden', transform: 'scale(1)', transformOrigin: 'top left' }}>
                      <img
                        src={currentImage.path}
                        alt={`Crop ${index}`}
                        style={{
                          position: 'absolute',
                          left: -bbox.x,
                          top: -bbox.y,
                          maxWidth: 'none'
                        }}
                      />
                    </div>
                  </div>
                  <div className="absolute top-2 left-2 bg-background/80 backdrop-blur px-2 py-0.5 rounded text-[10px] font-mono border">
                    ID: {index + 1}
                  </div>
                </div>

                {/* Right: Text Edit (50%) */}
                <div className="md:w-1/2 p-4 flex flex-col">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" style={{ borderColor: LABEL_COLORS[bbox.label], color: LABEL_COLORS[bbox.label] }}>
                        {LABEL_NAMES[bbox.label]}
                      </Badge>
                      {bbox.confidence && (
                        <span className={cn("text-xs font-medium", bbox.confidence > 0.8 ? "text-green-500" : "text-amber-500")}>
                          {Math.round(bbox.confidence * 100)}%
                        </span>
                      )}
                    </div>
                    <div className="flex gap-1">
                      {(['uncertain', 'blur'] as const).map((flag) => (
                        <button
                          key={flag}
                          onClick={() => {
                            const flags = bbox.flags || [];
                            const newFlags = flags.includes(flag) ? flags.filter(f => f !== flag) : [...flags, flag];
                            handleUpdateBBox(bbox.id, { flags: newFlags }, true);
                          }}
                          className={cn(
                            "p-1 rounded text-[10px] uppercase border transition-colors",
                            bbox.flags?.includes(flag) ? "bg-red-50 border-red-200 text-red-600" : "bg-transparent border-transparent text-muted-foreground hover:bg-muted"
                          )}
                          title={`Toggle ${flag}`}
                        >
                          {flag}
                        </button>
                      ))}
                    </div>
                  </div>

                  <textarea
                    className="flex-1 w-full min-h-[60px] resize-none text-sm p-3 rounded-md bg-muted/30 border-transparent focus:bg-background focus:border-input transition-all mb-3 font-medium leading-relaxed"
                    placeholder="Type text here..."
                    value={bbox.text || ''}
                    onChange={(e) => handleUpdateBBox(bbox.id, { text: e.target.value })}
                    onBlur={(e) => handleUpdateBBox(bbox.id, { text: e.target.value }, true)}
                  />

                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 bg-muted/20 p-1 rounded-md">
                      <Languages className="w-3 h-3 text-muted-foreground ml-1" />
                      <div className="flex gap-1">
                        {(['vi', 'en', 'mix'] as const).map((lang) => (
                          <button
                            key={lang}
                            onClick={() => {
                              const updates: any = { language: lang };
                              if (lang !== 'mix' && bbox.ocr_data?.[lang]) {
                                updates.text = bbox.ocr_data[lang];
                              }
                              handleUpdateBBox(bbox.id, updates, true);
                            }}
                            className={cn(
                              'px-2 py-0.5 text-[10px] rounded uppercase transition-colors',
                              bbox.language === lang
                                ? 'bg-primary text-primary-foreground shadow-sm'
                                : 'text-muted-foreground hover:bg-background hover:text-foreground'
                            )}
                          >
                            {lang}
                          </button>
                        ))}
                      </div>
                    </div>

                    {bbox.text && <CheckCheck className="w-4 h-4 text-green-500" />}
                  </div>
                </div>
              </div>
            ))}

            {currentImage.bboxes.length === 0 && (
              <div className="text-center py-12 text-muted-foreground">
                <p className="text-lg font-medium">No bounding boxes</p>
                <p className="text-sm">Annotate the image first to recognize text</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Export panel - Keep as is but maybe hidden on small screens */}
      <div className="hidden lg:block w-72 border-l border-border bg-card/30 p-4">
        <h3 className="font-medium mb-4 flex items-center gap-2">
          Export Dataset
        </h3>
        <div className="space-y-3">
          <Button variant="outline" className="w-full justify-start h-9">Export YOLO Format</Button>
          <Button variant="outline" className="w-full justify-start h-9">Export COCO Format</Button>
          <Button variant="outline" className="w-full justify-start h-9">Export OCR Text</Button>
        </div>
        <div className="mt-6 p-4 bg-muted/30 rounded-lg border">
          <p className="text-xs font-semibold text-muted-foreground mb-3 uppercase tracking-wider">Summary</p>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Images</span>
              <span className="font-mono">{useAnnotationStore.getState().images.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total Regions</span>
              <span className="font-mono">
                {useAnnotationStore.getState().images.reduce((sum, img) => sum + img.bboxes.length, 0)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Labeled</span>
              <span className="font-mono">
                {useAnnotationStore.getState().images.reduce(
                  (sum, img) => sum + img.bboxes.filter((b) => b.text).length, 0
                )}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
