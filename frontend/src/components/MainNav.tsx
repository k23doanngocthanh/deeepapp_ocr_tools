import { Upload, Scan, FileText, Settings, FolderOpen, Zap, Cpu, Layers, Box } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/stores/projectStore';

interface MainNavProps {
  activeTab: 'upload' | 'annotate' | 'recognize' | 'finetune' | 'layout_train' | 'models';
  onTabChange: (tab: 'upload' | 'annotate' | 'recognize' | 'finetune' | 'layout_train' | 'models') => void;
}

export function MainNav({ activeTab, onTabChange }: MainNavProps) {
  const { currentProject } = useProjectStore();

  const tabs = [
    { id: 'upload' as const, label: 'Upload & Detect', icon: Upload },
    { id: 'annotate' as const, label: 'Annotation', icon: Scan },
    { id: 'layout_train' as const, label: 'Train Layout', icon: Layers },
    { id: 'recognize' as const, label: 'Text Recognition', icon: FileText },
    { id: 'finetune' as const, label: 'Fine-tune OCR', icon: Cpu },
    { id: 'models' as const, label: 'Models Library', icon: Box },
  ];

  return (
    <header className="h-14 bg-card border-b border-border flex items-center justify-between px-4">
      <div className="flex items-center gap-6">
        {/* Logo */}
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center">
            <Zap className="w-4 h-4 text-primary-foreground" />
          </div>
          <span className="font-semibold text-lg">OCR Studio</span>
        </div>

        {/* Tabs */}
        <nav className="flex items-center gap-1">
          {/* Projects Button */}
          <button
            onClick={() => window.location.href = '/projects'}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition-all duration-200"
          >
            <FolderOpen className="w-4 h-4" />
            Projects
          </button>

          {/* Divider */}
          <div className="h-6 w-px bg-border mx-1" />

          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => onTabChange(tab.id)}
              className={cn(
                'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200',
                activeTab === tab.id
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
              )}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      <div className="flex items-center gap-3">
        {/* Current Project */}
        {currentProject && (
          <div className="text-sm text-muted-foreground hidden md:block">
            Project: <span className="font-medium text-foreground">{currentProject.name}</span>
          </div>
        )}

        <button className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors">
          <Settings className="w-5 h-5" />
        </button>
      </div>
    </header>
  );
}
