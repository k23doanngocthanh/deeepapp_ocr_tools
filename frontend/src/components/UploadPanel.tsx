import { useCallback, useRef, useState, useEffect } from 'react';
import { Upload, Image, Folder, X, Play, RefreshCw, Trash2, FileImage, Info, Loader2, ArrowUpDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAnnotationStore } from '@/stores/annotationStore';
import { useAuthStore } from '@/stores/authStore';
import { useProjectStore } from '@/stores/projectStore';
import { api } from '@/lib/api';
import { ImageData } from '@/types/annotation';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

export function UploadPanel() {
  const { images, addImage, removeImage, currentImageIndex, setCurrentImageIndex } = useAnnotationStore();
  const { token } = useAuthStore();
  const { currentProject } = useProjectStore();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadProgress, setUploadProgress] = useState({ current: 0, total: 0 });
  const [selectedImages, setSelectedImages] = useState<Set<string>>(new Set());
  const [sortType, setSortType] = useState<string>('default');

  // Polling for background processing status
  useEffect(() => {
    if (!currentProject || !token) return;

    const hasPending = images.some(img => img.status === 'pending' || img.status === 'processing');
    if (!hasPending) return;

    const interval = setInterval(async () => {
      try {
        const updatedImages = await api.get(`/projects/${currentProject.id}/images`, token);
        useAnnotationStore.getState().setImages(updatedImages);
      } catch (error) {
        console.error("Status polling failed:", error);
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [images, currentProject, token]);

  const currentImage = images[currentImageIndex];

  const handleFileUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || !currentProject || !token) return;

    const fileArray = Array.from(files);
    const total = fileArray.length;
    let completed = 0;
    let successful = 0;
    let failed = 0;

    setUploadProgress({ current: 0, total });

    const toastId = toast.loading(`Uploading ${total} images...`);

    const BATCH_SIZE = 5;

    for (let i = 0; i < fileArray.length; i += BATCH_SIZE) {
      const batch = fileArray.slice(i, i + BATCH_SIZE);

      await Promise.allSettled(batch.map(async (file) => {
        const formData = new FormData();
        formData.append('file', file);
        try {
          const newImage = await api.upload(`/projects/${currentProject.id}/images`, formData, token);
          addImage(newImage);
          successful++;
          completed++;
          setUploadProgress({ current: completed, total });
        } catch (error) {
          console.error(`Upload failed for ${file.name}:`, error);
          failed++;
          completed++;
          setUploadProgress({ current: completed, total });
        }
      }));
    }

    toast.dismiss(toastId);
    if (failed === 0) {
      toast.success(`✅ Successfully uploaded ${successful} images with auto-detection!`);
    } else {
      toast.warning(`Uploaded ${successful} images. ${failed} failed.`);
    }

    setUploadProgress({ current: 0, total: 0 });

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [addImage, currentProject, token]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const files = e.dataTransfer.files;
    if (!files) return;

    const input = document.createElement('input');
    input.type = 'file';
    const dt = new DataTransfer();
    Array.from(files).forEach((f) => dt.items.add(f));

    Object.defineProperty(input, 'files', { value: dt.files });
    handleFileUpload({ target: input } as React.ChangeEvent<HTMLInputElement>);
  }, [handleFileUpload]);

  const handleDeleteImage = async (imageId: string) => {
    if (!token || !currentProject) return;

    try {
      await api.delete(`/projects/${currentProject.id}/images/${imageId}`, token);
      removeImage(imageId);
      toast.success('Image deleted');
    } catch (error) {
      console.error('Delete failed:', error);
      toast.error('Failed to delete image');
    }
  };

  const handleBulkDelete = async () => {
    if (selectedImages.size === 0 || !token || !currentProject) return;

    const count = selectedImages.size;
    const toastId = toast.loading(`Deleting ${count} images...`);

    try {
      // Delete in parallel
      await Promise.all(
        Array.from(selectedImages).map(id =>
          api.delete(`/projects/${currentProject.id}/images/${id}`, token)
        )
      );

      // Remove from store
      selectedImages.forEach(id => removeImage(id));
      setSelectedImages(new Set());

      toast.dismiss(toastId);
      toast.success(`Deleted ${count} images`);
    } catch (error) {
      toast.dismiss(toastId);
      toast.error('Failed to delete some images');
    }
  };

  const toggleImageSelection = (imageId: string) => {
    const newSelection = new Set(selectedImages);
    if (newSelection.has(imageId)) {
      newSelection.delete(imageId);
    } else {
      newSelection.add(imageId);
    }
    setSelectedImages(newSelection);
  };

  const selectAll = () => {
    setSelectedImages(new Set(images.map(img => img.id)));
  };

  const deselectAll = () => {
    setSelectedImages(new Set());
  };

  const pendingCount = images.filter(img => img.status === 'pending').length;

  const handleDetectAll = async () => {
    const pendingImages = images.filter(img => img.status === 'pending');
    if (pendingImages.length === 0) {
      toast.info("No pending images to detect.");
      return;
    }

    const ids = pendingImages.map(img => img.id);
    try {
      toast.info(`Starting detection for ${ids.length} images...`);
      if (currentProject && token) {
        const res = await api.post(`/projects/${currentProject.id}/detect`, { image_ids: ids }, token);
        toast.success(`Triggered detection for ${res.count} images`);

        const newImages = images.map(img => ids.includes(img.id) ? { ...img, status: 'processing' as const } : img);
        useAnnotationStore.getState().setImages(newImages);
      }
    } catch (e) {
      toast.error("Failed to trigger detection");
    }
  };

  const handleRedetect = async () => {
    if (selectedImages.size === 0) return;

    const ids = Array.from(selectedImages);
    try {
      toast.info(`Re-detecting ${ids.length} images...`);
      if (currentProject && token) {
        const res = await api.post(`/projects/${currentProject.id}/detect`, { image_ids: ids }, token);
        toast.success(`Triggered re-detection for ${res.count} images`);

        const newImages = images.map(img => ids.includes(img.id) ? { ...img, status: 'processing' as const } : img);
        useAnnotationStore.getState().setImages(newImages);
      }
    } catch (e) {
      toast.error("Failed to trigger detection");
    }
  };

  const handleSingleRedetect = async () => {
    if (!currentImage || !currentProject || !token) return;
    try {
      toast.info(`Re-detecting current image...`);
      const res = await api.post(`/projects/${currentProject.id}/detect`, { image_ids: [currentImage.id] }, token);
      toast.success(`Triggered re-detection`);

      const newImages = images.map(img => img.id === currentImage.id ? { ...img, status: 'processing' as const } : img);
      useAnnotationStore.getState().setImages(newImages);
    } catch (e) { toast.error("Failed"); }
  };

  const getSortedImages = () => {
    let sorted = [...images];
    if (sortType === 'status') {
      const score = (status: string) => {
        if (status === 'pending') return 0;
        if (status === 'processing') return 1;
        if (status === 'annotated') return 2;
        return 3;
      };
      sorted.sort((a, b) => score(a.status) - score(b.status));
    } else if (sortType === 'name') {
      sorted.sort((a, b) => a.name.localeCompare(b.name));
    }
    return sorted;
  };

  return (
    <div className="h-full bg-secondary/20 p-6 flex flex-col gap-6 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Upload & Detect</h1>
          <p className="text-muted-foreground">Upload images and detect text regions using PaddleOCR</p>
        </div>
        <Badge variant="secondary" className="text-sm px-3 py-1">
          <FileImage className="w-3 h-3 mr-2" />
          {images.length} Images
        </Badge>
      </div>

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*, .pdf, .tiff, .tif"
        multiple
        onChange={handleFileUpload}
        className="hidden"
      />

      <div className={cn(
        "gap-6 flex-1 overflow-hidden",
        images.length > 0 ? "grid grid-cols-3" : "flex"
      )}>
        {/* Left: Upload Area */}
        <div className={cn(
          "flex flex-col gap-4",
          images.length > 0 ? "col-span-1" : "flex-1"
        )}>
          {/* Dropzone */}
          <Card className="flex-1 flex flex-col">
            <CardHeader>
              <CardTitle className="text-lg">Upload Images</CardTitle>
              <CardDescription>Drag & drop or click to browse</CardDescription>
            </CardHeader>
            <CardContent className="flex-1 flex flex-col">
              <div
                onClick={() => fileInputRef.current?.click()}
                onDrop={handleDrop}
                onDragOver={(e) => e.preventDefault()}
                className="flex-1 border-2 border-dashed border-border rounded-xl flex flex-col items-center justify-center gap-4 hover:border-primary/50 hover:bg-primary/5 transition-all duration-300 cursor-pointer group"
              >
                <div className="w-16 h-16 rounded-2xl bg-secondary flex items-center justify-center group-hover:bg-primary/10 transition-colors">
                  <Upload className="w-8 h-8 text-muted-foreground group-hover:text-primary transition-colors" />
                </div>
                <div className="text-center pointer-events-none">
                  <p className="text-lg font-medium mb-1">Drop files here</p>
                  <p className="text-sm text-muted-foreground">or click to browse</p>
                </div>
                <div className="flex gap-2 mt-2 pointer-events-none">
                  <span className="px-2 py-1 bg-secondary rounded text-xs text-muted-foreground">PNG</span>
                  <span className="px-2 py-1 bg-secondary rounded text-xs text-muted-foreground">JPG</span>
                  <span className="px-2 py-1 bg-secondary rounded text-xs text-muted-foreground">TIFF</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Bulk Actions */}
          {images.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Batch Actions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {/* Quick Selection */}
                <div className="flex gap-2">
                  <Button
                    className="flex-1"
                    variant="outline"
                    size="sm"
                    onClick={selectAll}
                  >
                    Select All
                  </Button>
                  <Button
                    className="flex-1"
                    variant="outline"
                    size="sm"
                    onClick={deselectAll}
                  >
                    Deselect All
                  </Button>
                </div>

                <Separator />

                <Button
                  className="w-full"
                  variant="default"
                  onClick={handleDetectAll}
                  disabled={pendingCount === 0}
                >
                  <Play className="w-4 h-4 mr-2" />
                  Detect Pending ({pendingCount})
                </Button>
                <Button
                  className="w-full"
                  variant="outline"
                  onClick={handleRedetect}
                  disabled={selectedImages.size === 0}
                >
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Re-detect Selected ({selectedImages.size})
                </Button>
                <Button
                  className="w-full"
                  variant="destructive"
                  onClick={handleBulkDelete}
                  disabled={selectedImages.size === 0}
                >
                  <Trash2 className="w-4 h-4 mr-2" />
                  Delete Selected ({selectedImages.size})
                </Button>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Middle: Image List */}
        {images.length > 0 && (
          <div className="col-span-1 flex flex-col min-h-0">
            <Card className="flex-1 flex flex-col min-h-0">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-lg flex items-center gap-2">
                  <Folder className="w-5 h-5" />
                  Images ({images.length})
                </CardTitle>
                <div className="flex items-center gap-2">
                  <Select value={sortType} onValueChange={setSortType}>
                    <SelectTrigger className="w-[120px] h-8 text-xs">
                      <div className="flex items-center gap-2">
                        <ArrowUpDown className="w-3 h-3" />
                        <SelectValue placeholder="Sort" />
                      </div>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="default">Default</SelectItem>
                      <SelectItem value="status">Status</SelectItem>
                      <SelectItem value="name">Name</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardHeader>
              <CardContent className="flex-1 min-h-0 overflow-y-auto mt-2">
                <div className="space-y-2">
                  {getSortedImages().map((image, index) => (
                    <div
                      key={image.id}
                      onClick={() => {
                        const originalIndex = images.findIndex(img => img.id === image.id);
                        setCurrentImageIndex(originalIndex);
                      }}
                      className={cn(
                        'group relative rounded-lg overflow-hidden cursor-pointer border-2 transition-all duration-200',
                        index === currentImageIndex
                          ? 'border-primary ring-2 ring-primary/20'
                          : 'border-transparent hover:border-border'
                      )}
                    >
                      <div className="flex gap-3 p-2">
                        {/* Checkbox */}
                        <input
                          type="checkbox"
                          checked={selectedImages.has(image.id)}
                          onChange={(e) => {
                            e.stopPropagation();
                            toggleImageSelection(image.id);
                          }}
                          className="mt-1"
                        />

                        {/* Thumbnail */}
                        <img
                          src={image.path}
                          alt={image.name}
                          className="w-20 h-20 object-cover rounded"
                        />

                        {/* Info */}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{image.name}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <Badge variant={
                              image.status === 'pending' ? 'secondary' :
                                image.status === 'annotated' ? 'default' :
                                  image.status === 'processing' ? 'secondary' : 'outline'
                            } className={cn("text-xs", image.status === 'processing' && "bg-blue-100 text-blue-700 hover:bg-blue-200 border-blue-200")}>
                              {image.status === 'processing' && <Loader2 className="w-3 h-3 mr-1 animate-spin" />}
                              {image.status}
                            </Badge>
                            {image.bboxes.length > 0 && (
                              <span className="text-xs text-muted-foreground">
                                {image.bboxes.length} boxes
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Delete button */}
                        <button
                          className="p-1.5 rounded hover:bg-destructive/10 transition-colors"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteImage(image.id);
                          }}
                        >
                          <X className="w-4 h-4 text-destructive" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Right: Image Details */}
        {images.length > 0 && (
          <div className="col-span-1 flex flex-col gap-4 min-h-0">
            <Card className="flex-1 flex flex-col min-h-0">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Info className="w-5 h-5" />
                  Image Details
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1 overflow-y-auto">
                {currentImage ? (
                  <div className="space-y-4">
                    {/* Preview */}
                    <div className="aspect-video bg-muted rounded-lg overflow-hidden">
                      <img
                        src={currentImage.path}
                        alt={currentImage.name}
                        className="w-full h-full object-contain"
                      />
                    </div>

                    <Separator />

                    {/* Metadata */}
                    <div className="space-y-3">
                      <div>
                        <label className="text-xs text-muted-foreground">Filename</label>
                        <p className="text-sm font-mono break-all">{currentImage.name}</p>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-xs text-muted-foreground">Width</label>
                          <p className="text-sm font-medium">{currentImage.width || 'N/A'} px</p>
                        </div>
                        <div>
                          <label className="text-xs text-muted-foreground">Height</label>
                          <p className="text-sm font-medium">{currentImage.height || 'N/A'} px</p>
                        </div>
                      </div>

                      <div>
                        <label className="text-xs text-muted-foreground">Status</label>
                        <div className="mt-1">
                          <Badge variant={
                            currentImage.status === 'pending' ? 'secondary' :
                              currentImage.status === 'processing' ? 'secondary' :
                                currentImage.status === 'annotated' ? 'default' : 'outline'
                          } className={cn(currentImage.status === 'processing' && "bg-blue-100 text-blue-700 border-blue-200")}>
                            {currentImage.status === 'processing' && <Loader2 className="w-3 h-3 mr-1 animate-spin inline" />}
                            {currentImage.status}
                          </Badge>
                        </div>
                      </div>

                      <div>
                        <label className="text-xs text-muted-foreground">Detected Regions</label>
                        <p className="text-sm font-medium">{currentImage.bboxes.length} bounding boxes</p>
                      </div>

                      {currentImage.bboxes.length > 0 && (
                        <div>
                          <label className="text-xs text-muted-foreground">Recognized Text</label>
                          <div className="mt-2 space-y-2 max-h-40 overflow-y-auto">
                            {currentImage.bboxes.map((bbox, idx) => (
                              <div key={idx} className="p-2 bg-muted rounded text-xs">
                                <span className="font-medium text-primary">#{idx + 1}:</span>{' '}
                                {bbox.text || '(empty)'}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <Separator />

                    {/* Actions */}
                    <div className="space-y-2">
                      <Button
                        className="w-full"
                        variant="outline"
                        onClick={handleSingleRedetect}
                      >
                        <RefreshCw className="w-4 h-4 mr-2" />
                        Re-detect This Image
                      </Button>
                      <Button
                        className="w-full"
                        variant="destructive"
                        onClick={() => handleDeleteImage(currentImage.id)}
                      >
                        <Trash2 className="w-4 h-4 mr-2" />
                        Delete Image
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-12 text-muted-foreground">
                    <Info className="w-16 h-16 mx-auto mb-4 opacity-30" />
                    <p className="text-sm">Select an image to view details</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
