import { create } from 'zustand';
import { api } from '@/lib/api';

export interface Project {
    id: string;
    name: string;
    labels: any[];
    createdAt: string;
    updatedAt: string;
}

interface ProjectState {
    projects: Project[];
    currentProject: Project | null;
    isLoading: boolean;

    fetchProjects: (token: string) => Promise<void>;
    createProject: (name: string, token: string) => Promise<Project | null>;
    setCurrentProject: (project: Project) => void;
}

export const useProjectStore = create<ProjectState>((set, get) => ({
    projects: [],
    currentProject: null,
    isLoading: false,

    fetchProjects: async (token) => {
        set({ isLoading: true });
        try {
            const projects = await api.get('/projects/', token);
            set({ projects, isLoading: false });
        } catch (error) {
            console.error('Failed to fetch projects', error);
            set({ isLoading: false });
        }
    },

    createProject: async (name, token) => {
        set({ isLoading: true });
        try {
            const project = await api.post('/projects/', { name }, token);
            set((state) => ({
                projects: [...state.projects, project],
                currentProject: project,
                isLoading: false
            }));
            return project;
        } catch (error) {
            console.error('Failed to create project', error);
            set({ isLoading: false });
            return null;
        }
    },

    setCurrentProject: (project) => set({ currentProject: project }),
}));
