import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/stores/authStore';
import { useProjectStore } from '@/stores/projectStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Plus, Folder, ArrowRight, Loader2 } from 'lucide-react';

export default function Projects() {
    const navigate = useNavigate();
    const { user, token, isAuthenticated } = useAuthStore();
    const { projects, fetchProjects, createProject, setCurrentProject, isLoading } = useProjectStore();
    const [newProjectName, setNewProjectName] = useState('');
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [isCreating, setIsCreating] = useState(false);

    useEffect(() => {
        if (!isAuthenticated) {
            navigate('/login');
            return;
        }
        if (token) {
            fetchProjects(token);
        }
    }, [isAuthenticated, token, fetchProjects, navigate]);

    const handleCreateProject = async () => {
        if (!newProjectName.trim() || !token) return;

        setIsCreating(true);
        const newProject = await createProject(newProjectName, token);
        setIsCreating(false);

        if (newProject) {
            setNewProjectName('');
            setIsDialogOpen(false);
            // Optional: Auto-select and navigate
            // setCurrentProject(newProject);
            // navigate('/app');
        }
    };

    const handleSelectProject = (project: any) => {
        setCurrentProject(project);
        navigate('/app');
    };

    return (
        <div className="min-h-screen bg-background p-8">
            <div className="max-w-6xl mx-auto">
                <div className="flex justify-between items-center mb-8">
                    <div>
                        <h1 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-primary to-blue-500">
                            Projects
                        </h1>
                        <p className="text-muted-foreground mt-1">
                            Select a project to start annotating
                        </p>
                    </div>

                    <div className="flex items-center gap-4">
                        <div className="flex items-center gap-2 mr-4">
                            <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold">
                                {user?.name?.charAt(0) || 'U'}
                            </div>
                            <span className="text-sm font-medium">{user?.name}</span>
                        </div>

                        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                            <DialogTrigger asChild>
                                <Button className="bg-primary hover:bg-primary/90 text-primary-foreground">
                                    <Plus className="w-4 h-4 mr-2" />
                                    New Project
                                </Button>
                            </DialogTrigger>
                            <DialogContent className="glass-panel text-foreground border-border">
                                <DialogHeader>
                                    <DialogTitle>Create New Project</DialogTitle>
                                    <DialogDescription>
                                        Create a new project to organize your image datasets and annotations.
                                    </DialogDescription>
                                </DialogHeader>
                                <div className="py-4">
                                    <Input
                                        placeholder="Project Name"
                                        value={newProjectName}
                                        onChange={(e) => setNewProjectName(e.target.value)}
                                        className="bg-secondary/50 border-input"
                                    />
                                </div>
                                <DialogFooter>
                                    <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
                                    <Button
                                        onClick={handleCreateProject}
                                        disabled={isCreating || !newProjectName.trim()}
                                        className="bg-primary text-primary-foreground"
                                    >
                                        {isCreating ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Create'}
                                    </Button>
                                </DialogFooter>
                            </DialogContent>
                        </Dialog>
                    </div>
                </div>

                {isLoading && projects.length === 0 ? (
                    <div className="flex justify-center py-20">
                        <Loader2 className="w-8 h-8 animate-spin text-primary" />
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {projects.map((project) => (
                            <Card
                                key={project.id}
                                className="glass-panel group hover:border-primary/50 transition-all duration-300 cursor-pointer overflow-hidden"
                                onClick={() => handleSelectProject(project)}
                            >
                                <CardHeader>
                                    <CardTitle className="flex justify-between items-center">
                                        <span className="truncate">{project.name}</span>
                                        <Folder className="w-5 h-5 text-muted-foreground group-hover:text-primary transition-colors" />
                                    </CardTitle>
                                    <CardDescription>
                                        Created {new Date(project.createdAt).toLocaleDateString()}
                                    </CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <div className="flex gap-2">
                                        <div className="px-2 py-1 rounded bg-secondary/50 text-xs text-muted-foreground">
                                            Images could be fetched if extended
                                            {/* Placeholder for stats */}
                                            Check Details
                                        </div>
                                    </div>
                                </CardContent>
                                <CardFooter className="bg-black/20 p-4 flex justify-between items-center">
                                    <span className="text-xs text-muted-foreground">ID: {project.id.slice(0, 8)}...</span>
                                    <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-primary_translate-x-1 transition-all" />
                                </CardFooter>
                            </Card>
                        ))}

                        {projects.length === 0 && (
                            <div className="col-span-full text-center py-20 text-muted-foreground">
                                <Folder className="w-16 h-16 mx-auto mb-4 opacity-20" />
                                <p className="text-xl font-medium">No projects found</p>
                                <p>Create your first project to get started</p>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
