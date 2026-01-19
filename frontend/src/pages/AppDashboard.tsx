import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { UploadPanel } from '@/components/UploadPanel';
import { ToolsSidebar } from '@/components/ToolsSidebar';
import { AnnotationCanvas } from '@/components/AnnotationCanvas';
import { PropertiesPanel } from '@/components/PropertiesPanel';
import { RecognitionPanel } from '@/components/RecognitionPanel';
import { FinetunePanel } from '@/components/FinetunePanel';
import { LayoutTrainPanel } from '@/components/LayoutTrainPanel';
import { ModelManagerPanel } from '@/components/ModelManagerPanel';
import { useAuthStore } from '@/stores/authStore';
import { useProjectStore } from '@/stores/projectStore';
import { useAnnotationStore } from '@/stores/annotationStore';
import { api } from '@/lib/api';
import { MainNav } from '@/components/MainNav';
import { PanelLeft, PanelLeftClose, PanelLeftOpen, FileImage, Box, Layers, List } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

type TabType = 'upload' | 'annotate' | 'recognize' | 'finetune' | 'layout_train' | 'models';

export default function AppDashboard() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<TabType>('upload');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  const { currentProject, setCurrentProject } = useProjectStore();
  const { token } = useAuthStore();
  const { setImages } = useAnnotationStore();

  useEffect(() => {
    if (!token) {
      navigate('/login');
      return;
    }

    if (!currentProject) {
      const storedProjectId = localStorage.getItem('currentProjectId');
      if (storedProjectId) {
        api.get(`/projects/${storedProjectId}`, token)
          .then(project => {
            setCurrentProject(project);
          })
          .catch(() => navigate('/projects'));
      } else {
        navigate('/projects');
      }
    }
  }, [currentProject, token, navigate, setCurrentProject]);

  useEffect(() => {
    if (currentProject?.id && token) {
      api.get(`/projects/${currentProject.id}/images`, token)
        .then(imgs => {
          setImages(imgs);
          if (currentProject) {
            (currentProject as any).images = imgs;
          }
        })
        .catch(console.error);
    }
  }, [currentProject?.id, token, setImages]);

  const renderSidebarContent = () => {
    const imageCount = (currentProject as any)?.images?.length || 0;

    switch (activeTab) {
      case 'upload':
        return (
          <div className="space-y-4">
            <div className="flex items-center gap-2 mb-2 pb-2 border-b">
              <FileImage className="w-4 h-4 text-muted-foreground" />
              <h3 className="font-semibold text-sm">Project Images</h3>
            </div>
            <div className="text-sm text-muted-foreground">
              Total: <span className="font-mono font-medium text-foreground">{imageCount}</span>
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              Upload new images here to start the pipeline. Images are automatically optimized.
            </p>
          </div>
        );
      case 'annotate':
        return (
          <div className="space-y-4">
            <div className="flex items-center gap-2 mb-2 pb-2 border-b">
              <Box className="w-4 h-4 text-muted-foreground" />
              <h3 className="font-semibold text-sm">Annotation Layers</h3>
            </div>
            <p className="text-xs text-muted-foreground">
              Manage labels and bounding boxes.
            </p>
            <div className="p-2 bg-muted/40 rounded border text-xs">
              Tools are available in the floating toolbar.
            </div>
          </div>
        );
      case 'layout_train':
        return (
          <div className="space-y-4">
            <div className="flex items-center gap-2 mb-2 pb-2 border-b">
              <Layers className="w-4 h-4 text-muted-foreground" />
              <h3 className="font-semibold text-sm">Training Session</h3>
            </div>
            <p className="text-xs text-muted-foreground">
              Configure YOLOv8 training parameters and view job history.
            </p>
          </div>
        );
      case 'models':
        return (
          <div className="space-y-4">
            <div className="flex items-center gap-2 mb-2 pb-2 border-b">
              <Box className="w-4 h-4 text-muted-foreground" />
              <h3 className="font-semibold text-sm">Models Library</h3>
            </div>
            <p className="text-xs text-muted-foreground">
              Central repository for all your trained models. Export and download ONNX files here.
            </p>
          </div>
        );
      default:
        return (
          <div className="space-y-4">
            <div className="flex items-center gap-2 mb-2 pb-2 border-b">
              <List className="w-4 h-4 text-muted-foreground" />
              <h3 className="font-semibold text-sm">{activeTab.charAt(0).toUpperCase() + activeTab.slice(1)} Menu</h3>
            </div>
          </div>
        );
    }
  };

  return (
    <div className="h-screen flex flex-col bg-background">
      <MainNav activeTab={activeTab} onTabChange={setActiveTab} />

      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar */}
        <aside
          className={cn(
            "bg-card/30 border-r transition-all duration-300 ease-in-out overflow-hidden flex flex-col",
            isSidebarOpen ? "w-64 opacity-100" : "w-0 opacity-0 border-r-0"
          )}
        >
          <ScrollArea className="flex-1">
            <div className="p-4">
              {renderSidebarContent()}
            </div>
          </ScrollArea>
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 flex flex-col overflow-hidden relative transition-all duration-300 bg-background/50">
          {/* Toggle Button */}
          <div className="absolute top-3 left-3 z-40">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 hover:bg-secondary/80 bg-background/50 backdrop-blur-sm border shadow-sm"
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              title={isSidebarOpen ? "Close Sidebar" : "Open Sidebar"}
            >
              {isSidebarOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
            </Button>
          </div>

          <div className="flex-1 flex overflow-hidden relative pt-0">
            {activeTab === 'upload' && <UploadPanel />}

            {activeTab === 'annotate' && (
              <div className="flex-1 flex overflow-hidden relative">
                <ToolsSidebar />
                <AnnotationCanvas />
                <PropertiesPanel />
              </div>
            )}

            {activeTab === 'recognize' && <RecognitionPanel />}
            {activeTab === 'finetune' && <FinetunePanel />}
            {activeTab === 'layout_train' && <LayoutTrainPanel />}
            {activeTab === 'models' && <ModelManagerPanel />}
          </div>
        </main>
      </div>
    </div>
  );
}
