import { useState, useEffect } from 'react';
import { useProjectStore } from '@/stores/projectStore';
import { useAuthStore } from '@/stores/authStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { X, Plus, Save } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';

export function LabelManager() {
    const { currentProject, setCurrentProject } = useProjectStore();
    const { token } = useAuthStore();
    const [newLabel, setNewLabel] = useState('');
    const [labels, setLabels] = useState<string[]>([]);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (currentProject?.labels) {
            setLabels(currentProject.labels);
        } else {
            setLabels([]);
        }
    }, [currentProject]);

    const handleAdd = () => {
        if (!newLabel.trim()) return;
        if (labels.includes(newLabel.trim())) return;
        setLabels([...labels, newLabel.trim()]);
        setNewLabel('');
    };

    const handleRemove = (label: string) => {
        setLabels(labels.filter(l => l !== label));
    };

    const handleSave = async () => {
        if (!currentProject || !token) return;
        setIsSaving(true);
        try {
            const updatedProject = await api.put(`/projects/${currentProject.id}`, { labels }, token);
            setCurrentProject(updatedProject);
            toast.success("Labels updated successfully");
        } catch (error) {
            toast.error("Failed to save labels");
            console.error(error);
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="space-y-4 border p-4 rounded bg-background">
            <h3 className="font-semibold text-sm">YOLO Labels (Schema)</h3>
            <p className="text-xs text-muted-foreground">Define labels for object detection training (e.g. id_card, name_field).</p>

            <div className="flex gap-2">
                <Input
                    value={newLabel}
                    onChange={e => setNewLabel(e.target.value)}
                    placeholder="Add label..."
                    onKeyDown={e => e.key === 'Enter' && handleAdd()}
                    className="h-8"
                />
                <Button size="sm" onClick={handleAdd} type="button" variant="outline"><Plus className="w-4 h-4" /></Button>
            </div>

            <div className="flex flex-wrap gap-2 min-h-[40px] border rounded p-2 bg-muted/20">
                {labels.map(label => (
                    <Badge key={label} variant="outline" className="gap-1 pr-1 bg-background text-foreground hover:bg-background">
                        {label}
                        <button onClick={() => handleRemove(label)} className="text-muted-foreground hover:text-destructive transition-colors ml-1">
                            <X className="w-3 h-3" />
                        </button>
                    </Badge>
                ))}
                {labels.length === 0 && <span className="text-muted-foreground text-xs italic p-1">No labels defined. Training will auto-detect from annotations.</span>}
            </div>

            <Button className="w-full" size="sm" onClick={handleSave} disabled={isSaving}>
                {isSaving ? <Loader2 className="w-3 h-3 animate-spin mr-2" /> : <Save className="w-3 h-3 mr-2" />}
                Save Schema
            </Button>
        </div>
    )
}

import { Loader2 } from 'lucide-react';
