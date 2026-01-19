import { useRef, useEffect, useState, useCallback } from 'react';
import { useAnnotationStore } from '@/stores/annotationStore';
import { useAuthStore } from '@/stores/authStore';
import { api } from '@/lib/api';
import { BBox, LABEL_COLORS } from '@/types/annotation';
import { cn } from '@/lib/utils';

export function AnnotationCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [drawStart, setDrawStart] = useState<{ x: number; y: number } | null>(null);
  const [currentDraw, setCurrentDraw] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);

  const {
    getCurrentImage,
    scale,
    offsetX,
    offsetY,
    setOffset,
    showBBoxes,
    showLabels,
    activeTool,
    activeLabel,
    selectedBBoxId,
    setSelectedBBoxId,
    addBBox,
    updateBBox,
  } = useAnnotationStore();

  const currentImage = getCurrentImage();

  const getMousePos = useCallback((e: React.MouseEvent): { x: number; y: number } => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };

    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left - offsetX) / scale,
      y: (e.clientY - rect.top - offsetY) / scale,
    };
  }, [offsetX, offsetY, scale]);

  const findBBoxAtPosition = useCallback((x: number, y: number): BBox | null => {
    if (!currentImage) return null;

    for (let i = currentImage.bboxes.length - 1; i >= 0; i--) {
      const bbox = currentImage.bboxes[i];
      if (
        x >= bbox.x &&
        x <= bbox.x + bbox.width &&
        y >= bbox.y &&
        y <= bbox.y + bbox.height
      ) {
        return bbox;
      }
    }
    return null;
  }, [currentImage]);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    const pos = getMousePos(e);

    if (activeTool === 'pan') {
      setIsDragging(true);
      setDragStart({ x: e.clientX - offsetX, y: e.clientY - offsetY });
      return;
    }

    if (activeTool === 'select') {
      const bbox = findBBoxAtPosition(pos.x, pos.y);
      setSelectedBBoxId(bbox?.id || null);
      return;
    }

    if (activeTool === 'bbox') {
      setIsDrawing(true);
      setDrawStart(pos);
      setCurrentDraw(pos);
    }
  }, [activeTool, getMousePos, findBBoxAtPosition, setSelectedBBoxId, offsetX, offsetY]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (isDragging && dragStart) {
      setOffset(e.clientX - dragStart.x, e.clientY - dragStart.y);
      return;
    }

    if (isDrawing && drawStart) {
      setCurrentDraw(getMousePos(e));
    }
  }, [isDragging, dragStart, isDrawing, drawStart, getMousePos, setOffset]);

  const handleMouseUp = useCallback(() => {
    if (isDragging) {
      setIsDragging(false);
      setDragStart(null);
      return;
    }

    if (isDrawing && drawStart && currentDraw) {
      const x = Math.min(drawStart.x, currentDraw.x);
      const y = Math.min(drawStart.y, currentDraw.y);
      const width = Math.abs(currentDraw.x - drawStart.x);
      const height = Math.abs(currentDraw.y - drawStart.y);

      if (width > 10 && height > 10) {
        // Create BBox via API
        const token = useAuthStore.getState().token;
        if (token && currentImage) {
          const bboxData = {
            x,
            y,
            width,
            height,
            label: activeLabel,
          };

          api.post(`/projects/images/${currentImage.id}/bboxes`, bboxData, token)
            .then(newBBox => {
              addBBox(newBBox);
              setSelectedBBoxId(newBBox.id);
            })
            .catch(err => console.error("Failed to create bbox", err));
        }
      }

      setIsDrawing(false);
      setDrawStart(null);
      setCurrentDraw(null);
    }
  }, [isDragging, isDrawing, drawStart, currentDraw, activeLabel, addBBox, setSelectedBBoxId]);

  // Canvas rendering
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Set canvas size
    canvas.width = container.clientWidth;
    canvas.height = container.clientHeight;

    // Clear
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (!currentImage) {
      // Draw placeholder
      ctx.fillStyle = 'hsl(220, 15%, 15%)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = 'hsl(215, 15%, 45%)';
      ctx.font = '16px Inter';
      ctx.textAlign = 'center';
      ctx.fillText('Upload an image to start annotating', canvas.width / 2, canvas.height / 2);
      return;
    }

    // Draw image
    const img = new Image();
    img.src = currentImage.path;
    img.onload = () => {
      ctx.save();
      ctx.translate(offsetX, offsetY);
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0);

      // Draw bboxes
      if (showBBoxes) {
        currentImage.bboxes.forEach((bbox) => {
          const color = LABEL_COLORS[bbox.label];
          const isSelected = bbox.id === selectedBBoxId;

          // Draw bbox
          ctx.strokeStyle = color;
          ctx.lineWidth = isSelected ? 3 / scale : 2 / scale;
          ctx.setLineDash(isSelected ? [] : []);
          ctx.strokeRect(bbox.x, bbox.y, bbox.width, bbox.height);

          // Draw fill for selected
          if (isSelected) {
            ctx.fillStyle = color.replace(')', ', 0.1)').replace('hsl', 'hsla');
            ctx.fillRect(bbox.x, bbox.y, bbox.width, bbox.height);
          }

          // Draw label
          if (showLabels) {
            ctx.fillStyle = color;
            ctx.font = `${12 / scale}px Inter`;
            ctx.fillText(bbox.label.replace('_', ' '), bbox.x, bbox.y - 4 / scale);
          }

          // Draw handles for selected bbox
          if (isSelected) {
            const handleSize = 8 / scale;
            const handles = [
              { x: bbox.x, y: bbox.y },
              { x: bbox.x + bbox.width, y: bbox.y },
              { x: bbox.x, y: bbox.y + bbox.height },
              { x: bbox.x + bbox.width, y: bbox.y + bbox.height },
            ];

            handles.forEach((handle) => {
              ctx.fillStyle = color;
              ctx.fillRect(
                handle.x - handleSize / 2,
                handle.y - handleSize / 2,
                handleSize,
                handleSize
              );
              ctx.strokeStyle = 'hsl(220, 20%, 10%)';
              ctx.lineWidth = 1 / scale;
              ctx.strokeRect(
                handle.x - handleSize / 2,
                handle.y - handleSize / 2,
                handleSize,
                handleSize
              );
            });
          }
        });
      }

      // Draw current drawing bbox
      if (isDrawing && drawStart && currentDraw) {
        const color = LABEL_COLORS[activeLabel];
        const x = Math.min(drawStart.x, currentDraw.x);
        const y = Math.min(drawStart.y, currentDraw.y);
        const width = Math.abs(currentDraw.x - drawStart.x);
        const height = Math.abs(currentDraw.y - drawStart.y);

        ctx.strokeStyle = color;
        ctx.lineWidth = 2 / scale;
        ctx.setLineDash([5 / scale, 5 / scale]);
        ctx.strokeRect(x, y, width, height);
        ctx.fillStyle = color.replace(')', ', 0.15)').replace('hsl', 'hsla');
        ctx.fillRect(x, y, width, height);
      }

      ctx.restore();
    };
  }, [currentImage, scale, offsetX, offsetY, showBBoxes, showLabels, selectedBBoxId, isDrawing, drawStart, currentDraw, activeLabel]);

  return (
    <div
      ref={containerRef}
      className={cn(
        'flex-1 canvas-container',
        activeTool === 'pan' && 'cursor-grab',
        activeTool === 'pan' && isDragging && 'cursor-grabbing',
        activeTool === 'bbox' && 'cursor-crosshair',
        activeTool === 'select' && 'cursor-default'
      )}
    >
      <canvas
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      />

      {/* Zoom indicator */}
      <div className="absolute bottom-4 right-4 px-3 py-1.5 bg-card/90 backdrop-blur rounded-lg text-sm font-mono">
        {Math.round(scale * 100)}%
      </div>
    </div>
  );
}
