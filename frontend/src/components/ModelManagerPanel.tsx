import { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from '@/components/ui/button';
import { Download, Box, Layers } from 'lucide-react';
import { toast } from 'sonner';

export function ModelManagerPanel() {
    const { token } = useAuthStore();
    const [ocrJobs, setOcrJobs] = useState<any[]>([]);
    const [layoutJobs, setLayoutJobs] = useState<any[]>([]);

    useEffect(() => {
        if (!token) return;
        const fetchData = async () => {
            try {
                const [ocr, layout] = await Promise.all([
                    api.get('/finetune/jobs', token).catch(() => []),
                    api.get('/layout/jobs', token).catch(() => [])
                ]);
                setOcrJobs(Array.isArray(ocr) ? ocr.filter((j: any) => j.status === 'completed') : []);
                setLayoutJobs(Array.isArray(layout) ? layout.filter((j: any) => j.status === 'completed') : []);
            } catch (e) {
                console.error(e);
            }
        };
        fetchData();
    }, [token]);

    const handleExport = async (type: 'ocr' | 'layout', jobId: string) => {
        const endpoint = type === 'ocr' ? 'finetune' : 'layout';
        try {
            toast.info("Requesting export & download...");
            const res = await api.post(`/${endpoint}/export/onnx/${jobId}`, {}, token);
            if (res.success) {
                toast.success("Download started");
                const url = `http://localhost:5000/api/${endpoint}/download/${jobId}/onnx`;
                window.open(url, '_blank');
            }
        } catch (e: any) {
            toast.error(e.message || "Export failed");
        }
    };

    const handleDownloadDefault = async (type: 'ocr' | 'layout', format: 'onnx' | 'weights') => {
        if (type === 'ocr') {
            toast.info("OCR Default model ONNX download is not yet automated. Please use official PaddleOCR links.");
            return;
        }

        if (type === 'layout') {
            try {
                toast.info(`Preparing ${format.toUpperCase()}...`);
                // Trigger export first to ensure ONNX exists
                if (format === 'onnx') {
                    const res = await api.post('/layout/export/default-onnx', {}, token);
                    if (!res.success) throw new Error(res.msg);
                }

                // Download
                const url = `http://localhost:5000/api/layout/download/default/${format}`;
                window.open(url, '_blank');
                toast.success("Download started");
            } catch (e: any) {
                toast.error("Download failed: " + e.message);
            }
        }
    };

    const ModelTable = ({ jobs, type }: { jobs: any[], type: 'ocr' | 'layout' }) => (
        <div className="rounded-md border">
            <table className="w-full text-sm text-left">
                <thead className="bg-muted/50 text-muted-foreground">
                    <tr>
                        <th className="p-4 font-medium">Model ID</th>
                        <th className="p-4 font-medium">Date</th>
                        <th className="p-4 font-medium text-right">Actions</th>
                    </tr>
                </thead>
                <tbody>
                    {jobs.map(job => (
                        <tr key={job.jobId || job.job_id} className="border-t hover:bg-muted/10">
                            <td className="p-4 font-mono">{job.jobId || job.job_id}</td>
                            <td className="p-4 text-muted-foreground">
                                {new Date(job.created_at || job.updated_at || Date.now()).toLocaleString()}
                            </td>
                            <td className="p-4 text-right">
                                <Button size="sm" variant="outline" onClick={() => handleExport(type, job.jobId || job.job_id)}>
                                    <Download className="w-4 h-4 mr-2" /> Download ONNX
                                </Button>
                            </td>
                        </tr>
                    ))}
                    {jobs.length === 0 && (
                        <tr><td colSpan={3} className="p-8 text-center text-muted-foreground">No completed models found</td></tr>
                    )}
                </tbody>
            </table>
        </div>
    );

    return (
        <div className="h-full w-full flex-1 bg-background p-6 overflow-hidden flex flex-col gap-6">
            <div>
                <h1 className="text-2xl font-bold tracking-tight">Model Library</h1>
                <p className="text-muted-foreground">Manage and download your fine-tuned models ready for deployment.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-6 border-b">
                <div className="p-4 border rounded-lg bg-card shadow-sm">
                    <div className="flex items-center gap-2 mb-3">
                        <Layers className="w-5 h-5 text-blue-500" />
                        <h3 className="font-semibold">Default Layout Model (YOLOv8n)</h3>
                    </div>
                    <p className="text-sm text-muted-foreground mb-4">
                        The base nano model used for detection. Fast and lightweight.
                    </p>
                    <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={() => handleDownloadDefault('layout', 'weights')}>
                            <Download className="w-4 h-4 mr-2" /> .pt
                        </Button>
                        <Button size="sm" onClick={() => handleDownloadDefault('layout', 'onnx')}>
                            <Download className="w-4 h-4 mr-2" /> .onnx
                        </Button>
                    </div>
                </div>

                <div className="p-4 border rounded-lg bg-card shadow-sm opacity-75">
                    <div className="flex items-center gap-2 mb-3">
                        <Box className="w-5 h-5 text-green-500" />
                        <h3 className="font-semibold">Default OCR Model (PP-OCRv4)</h3>
                    </div>
                    <p className="text-sm text-muted-foreground mb-4">
                        State-of-the-art multilingual text recognition model.
                    </p>
                    <div className="flex gap-2">
                        <Button variant="outline" size="sm" disabled>
                            <Download className="w-4 h-4 mr-2" /> .onnx
                        </Button>
                        <a href="https://paddleocr.bj.bcebos.com/PP-OCRv4/english/en_PP-OCRv4_rec_infer.tar" target="_blank" rel="noreferrer">
                            <Button variant="ghost" size="sm" className="text-xs">
                                Source Link
                            </Button>
                        </a>
                    </div>
                </div>
            </div>

            <Tabs defaultValue="ocr" className="w-full">
                <TabsList>
                    <TabsTrigger value="ocr" className="flex items-center gap-2">
                        <Box className="w-4 h-4" /> OCR Models
                    </TabsTrigger>
                    <TabsTrigger value="layout" className="flex items-center gap-2">
                        <Layers className="w-4 h-4" /> Layout Models
                    </TabsTrigger>
                </TabsList>
                <TabsContent value="ocr" className="pt-4">
                    <ModelTable jobs={ocrJobs} type="ocr" />
                </TabsContent>
                <TabsContent value="layout" className="pt-4">
                    <ModelTable jobs={layoutJobs} type="layout" />
                </TabsContent>
            </Tabs>
        </div>
    );
}
