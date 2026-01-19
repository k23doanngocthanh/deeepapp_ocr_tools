import {
  MousePointer2,
  Square,
  Hand,
  ZoomIn,
  ZoomOut,
  Eye,
  EyeOff,
  Tag,
  Trash2,
  RotateCcw,
  Download,
} from 'lucide-react';
import { useAnnotationStore } from '@/stores/annotationStore';
import { useProjectStore } from '@/stores/projectStore';
import { Tool, LabelType, LABEL_COLORS, LABEL_NAMES } from '@/types/annotation';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Separator } from '@/components/ui/separator';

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

function getLabelColor(label: string) {
  if (LABEL_COLORS[label]) return LABEL_COLORS[label];
  let hash = 0;
  for (let i = 0; i < label.length; i++) {
    hash = label.charCodeAt(i) + ((hash << 5) - hash);
  }
  return `hsl(${Math.abs(hash) % 360}, 70%, 60%)`;
}

export function ToolsSidebar() {
  const {
    activeTool,
    setActiveTool,
    activeLabel,
    setActiveLabel,
    showBBoxes,
    toggleBBoxes,
    showLabels,
    toggleLabels,
    scale,
    setScale,
    selectedBBoxId,
    deleteBBox,
  } = useAnnotationStore();

  const { currentProject } = useProjectStore();

  const tools: { id: Tool; icon: typeof MousePointer2; label: string; shortcut: string }[] = [
    { id: 'select', icon: MousePointer2, label: 'Select', shortcut: 'V' },
    { id: 'bbox', icon: Square, label: 'Draw BBox', shortcut: 'B' },
    { id: 'pan', icon: Hand, label: 'Pan', shortcut: 'H' },
  ];

  const labels = currentProject?.labels && currentProject.labels.length > 0
    ? currentProject.labels
    : DEFAULT_LABELS;

  return (
    <div className="annotation-sidebar">
      {/* Tools */}
      <div className="flex flex-col gap-1">
        {tools.map((tool) => (
          <Tooltip key={tool.id}>
            <TooltipTrigger asChild>
              <button
                onClick={() => setActiveTool(tool.id)}
                className={cn(
                  'tool-button',
                  activeTool === tool.id && 'active'
                )}
              >
                <tool.icon className="w-5 h-5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">
              <p>{tool.label} <span className="text-muted-foreground">({tool.shortcut})</span></p>
            </TooltipContent>
          </Tooltip>
        ))}
      </div>

      <Separator className="my-2 w-8" />

      {/* Zoom */}
      <div className="flex flex-col gap-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              onClick={() => setScale(scale * 1.2)}
              className="tool-button"
            >
              <ZoomIn className="w-5 h-5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">Zoom In</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              onClick={() => setScale(scale / 1.2)}
              className="tool-button"
            >
              <ZoomOut className="w-5 h-5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">Zoom Out</TooltipContent>
        </Tooltip>
      </div>

      <Separator className="my-2 w-8" />

      {/* Visibility */}
      <div className="flex flex-col gap-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              onClick={toggleBBoxes}
              className={cn('tool-button', showBBoxes && 'text-primary')}
            >
              {showBBoxes ? <Eye className="w-5 h-5" /> : <EyeOff className="w-5 h-5" />}
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">
            {showBBoxes ? 'Hide BBoxes' : 'Show BBoxes'}
          </TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              onClick={toggleLabels}
              className={cn('tool-button', showLabels && 'text-primary')}
            >
              <Tag className="w-5 h-5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">
            {showLabels ? 'Hide Labels' : 'Show Labels'}
          </TooltipContent>
        </Tooltip>
      </div>

      <Separator className="my-2 w-8" />

      {/* Labels */}
      <div className="flex flex-col gap-1 overflow-y-auto max-h-[300px] scrollbar-thin px-1">
        {labels.map((label) => (
          <Tooltip key={label}>
            <TooltipTrigger asChild>
              <button
                onClick={() => setActiveLabel(label)}
                className={cn(
                  'w-8 h-8 rounded-lg border-2 transition-all duration-200 shrink-0',
                  activeLabel === label
                    ? 'border-white scale-110'
                    : 'border-transparent hover:border-white/30'
                )}
                style={{ backgroundColor: getLabelColor(label) }}
              />
            </TooltipTrigger>
            <TooltipContent side="right">{LABEL_NAMES[label] || label}</TooltipContent>
          </Tooltip>
        ))}
      </div>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Actions */}
      <div className="flex flex-col gap-1">
        {selectedBBoxId && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={() => deleteBBox(selectedBBoxId)}
                className="tool-button text-destructive hover:bg-destructive/10"
              >
                <Trash2 className="w-5 h-5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">Delete Selected</TooltipContent>
          </Tooltip>
        )}
        <Tooltip>
          <TooltipTrigger asChild>
            <button className="tool-button">
              <RotateCcw className="w-5 h-5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">Reset View</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <button className="tool-button text-primary">
              <Download className="w-5 h-5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">Export YOLO</TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}
