import { useState, useEffect, useRef } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { useAuthStore } from '@/stores/authStore';
import { useProjectStore } from '@/stores/projectStore';
import { api } from '@/lib/api';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Cpu, Loader2, Play, Terminal, FileText, Database, Upload, CheckCircle2, AlertCircle, Clock, Download, RotateCw } from 'lucide-react';
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox"; // Assuming this exists or using input

interface TrainingJob {
    jobId: string;
    status: string;
    progress: number;
    started_at: string;
    train_samples?: number;
    val_samples?: number;
    metrics?: {
        accuracy: number;
        loss: number;
    };
}

export const FinetunePanel = () => {
    const { token } = useAuthStore();
    const { currentProject } = useProjectStore();

    const [isTraining, setIsTraining] = useState(false);
    const [logs, setLogs] = useState<string[]>([]);
    const [trainingJobs, setTrainingJobs] = useState<TrainingJob[]>([]);
    const [currentJobId, setCurrentJobId] = useState<string | null>(null);
    const [progress, setProgress] = useState(0);
    const [usePretrained, setUsePretrained] = useState(true);

    const [testImage, setTestImage] = useState<File | null>(null);
    const [isTesting, setIsTesting] = useState(false);
    const [testResult, setTestResult] = useState<any>(null);
    const logEndRef = useRef<HTMLDivElement>(null);

    // Auto-scroll logs
    useEffect(() => {
        if (logs.length > 0) {
            logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }
    }, [logs]);

    // 1. Initial Load
    useEffect(() => {
        if (!currentProject || !token) return;

        const loadJobs = async () => {
            try {
                const jobs = await api.get('/finetune/jobs', token);
                setTrainingJobs(jobs);

                // Auto select running job or newest
                const running = jobs.find((j: any) => j.status === 'running');
                if (running) {
                    setCurrentJobId(running.jobId);
                    setIsTraining(true);
                } else if (jobs.length > 0 && !currentJobId) {
                    setCurrentJobId(jobs[0].jobId);
                }
            } catch (error) {
                console.error("Failed to load jobs", error);
            }
        };
        loadJobs();

        // Refresh jobs list occasionally?
        const interval = setInterval(loadJobs, 10000);
        return () => clearInterval(interval);
    }, [currentProject, token]);

    // 2. Poll Status & Logs for Active Job
    useEffect(() => {
        if (!currentJobId || !token) return;

        const pollData = async () => {
            try {
                // Get Status
                const status = await api.get(`/finetune/jobs/${currentJobId}/status`, token);

                // Update local list
                setTrainingJobs(prev => prev.map(j =>
                    j.jobId === currentJobId ? { ...j, ...status } : j
                ));

                if (status.status === 'running') {
                    setIsTraining(true);
                    if (status.progress) setProgress(status.progress);
                } else {
                    setIsTraining(false);
                    if (status.status === 'completed') setProgress(100);
                }

                // Get Logs
                const logRes = await api.get(`/finetune/jobs/${currentJobId}/log`, token);
                if (logRes.log) {
                    setLogs(logRes.log);
                }

                // Scroll to bottom?
                // scrollRef...
            } catch (error) {
                console.error("Poll failed", error);
            }
        };

        pollData(); // Initial
        const interval = setInterval(pollData, 3000); // 3s
        return () => clearInterval(interval);
    }, [currentJobId, token]);

    const handleStartTraining = async () => {
        if (!currentProject || !token) return;
        setIsTraining(true);
        setLogs(["Initializing..."]);
        setProgress(0);

        try {
            const res = await api.post(`/finetune/train/${currentProject.id}`, { use_pretrained: usePretrained }, token);

            if (res.jobId) {
                toast.success("Training started");
                setCurrentJobId(res.jobId);
                setTrainingJobs(prev => [{
                    jobId: res.jobId,
                    status: 'running',
                    progress: 0,
                    started_at: new Date().toISOString(),
                    train_samples: res.train_samples,
                    val_samples: res.val_samples
                }, ...prev]);
            }
        } catch (error: any) {
            toast.error(error.message || "Training failed to start");
            setIsTraining(false);
        }
    };

    const handleKillJob = async (jobId: string, e: React.MouseEvent) => {
        e.stopPropagation();
        if (!confirm("Are you sure you want to stop this training?")) return;
        try {
            await api.post(`/finetune/kill/${jobId}`, {}, token);
            toast.success("Job killed");
            // Status update will be caught by poller
        } catch (e) {
            toast.error("Failed to kill job");
        }
    };

    const handleResumeJob = async (jobId: string, e: React.MouseEvent) => {
        e.stopPropagation();
        if (!currentProject || !token) return;
        setIsTraining(true);
        setCurrentJobId(jobId);
        setLogs(["Resuming training..."]);

        try {
            const res = await api.post(`/finetune/train/${currentProject.id}`, {
                resume_from_job_id: jobId,
                use_pretrained: usePretrained
            }, token);

            toast.success("Training resumed");
            // Update job status in list immediately
            setTrainingJobs(prev => prev.map(j =>
                j.jobId === jobId ? { ...j, status: 'running' } : j
            ));
        } catch (error: any) {
            toast.error(error.message || "Failed to resume");
            setIsTraining(false);
        }
    };

    const handleTestUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files?.[0]) setTestImage(e.target.files[0]);
    };

    const handleTestModel = async () => {
        if (!testImage || !token) return;
        setIsTesting(true);
        try {
            const formData = new FormData();
            formData.append('image', testImage);
            const res = await api.upload(`/finetune/predict/${currentProject?.id}`, formData, token);
            setTestResult(res);
        } catch (e) {
            toast.error("Prediction failed");
        } finally {
            setIsTesting(false);
        }
    };

    return (
        <div className="h-full w-full flex-1 bg-secondary/20 p-6 flex flex-col gap-6 overflow-hidden">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight">Fine-tune PaddleOCR</h1>
                    <p className="text-muted-foreground">Train a custom model using your Vietnamese dataset.</p>
                </div>
                <Badge variant={isTraining ? "secondary" : "default"} className="text-sm px-3 py-1">
                    {isTraining ? <Loader2 className="w-3 h-3 mr-2 animate-spin" /> : <Cpu className="w-3 h-3 mr-2" />}
                    {isTraining ? 'Training in Progress' : 'Ready to Train'}
                </Badge>
            </div>

            <div className={cn(
                "gap-6 flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-3"
            )}>
                {/* Column 1: Config & List */}
                <div className="flex flex-col gap-6 col-span-1 min-h-0">
                    <Card className="shrink-0">
                        <CardHeader className="pb-3">
                            <CardTitle className="text-lg flex items-center gap-2">
                                <Database className="w-5 h-5" /> Training Config
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="space-y-2">
                                <Label>Base Model</Label>
                                <div className="p-2 bg-muted rounded text-sm font-mono border">
                                    {usePretrained ? 'en_PP-OCRv4_rec_train' : 'Scratch (Not Recommended)'}
                                </div>
                            </div>

                            <div className="flex items-center gap-2 py-2">
                                <input
                                    type="checkbox"
                                    id="usePretrained"
                                    className="w-4 h-4 rounded border-gray-300 cursor-pointer accent-primary"
                                    checked={usePretrained}
                                    onChange={(e) => setUsePretrained(e.target.checked)}
                                />
                                <Label htmlFor="usePretrained" className="cursor-pointer">Use Pretrained Model</Label>
                            </div>

                            <Button className="w-full" size="lg" onClick={handleStartTraining} disabled={isTraining}>
                                {isTraining ? 'Training...' : 'Start Fine-tuning'}
                                {!isTraining && <Play className="w-4 h-4 ml-2 fill-current" />}
                            </Button>
                        </CardContent>
                    </Card>

                    <Card className="flex-1 flex flex-col min-h-0">
                        <CardHeader className="py-3">
                            <CardTitle className="text-lg flex items-center gap-2">
                                <FileText className="w-5 h-5" /> Job History
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="flex-1 min-h-0 relative p-0">
                            <ScrollArea className="h-full">
                                <div className="p-4 space-y-3">
                                    {trainingJobs.map(job => (
                                        <div
                                            key={job.jobId}
                                            onClick={() => setCurrentJobId(job.jobId)}
                                            className={cn(
                                                "p-3 rounded border text-card-foreground shadow-sm cursor-pointer transition-all relative group",
                                                currentJobId === job.jobId ? "border-primary bg-primary/5 ring-1 ring-primary" : "bg-card hover:bg-muted/50"
                                            )}
                                        >
                                            <div className="flex justify-between items-start mb-2">
                                                <div className="font-mono text-xs text-muted-foreground truncate w-2/3" title={job.jobId}>
                                                    {job.jobId.split('_').slice(1).join('_')}
                                                </div>
                                                <Badge variant={job.status === 'running' ? 'default' : job.status === 'completed' ? 'secondary' : 'destructive'} className="text-[10px] h-5 px-1.5">
                                                    {job.status}
                                                </Badge>
                                            </div>

                                            {job.status === 'running' && (
                                                <div className="space-y-1 mt-2">
                                                    <Progress value={job.progress || 0} className="h-1" />
                                                    <div className="flex justify-between text-[10px] text-muted-foreground">
                                                        <span>Running</span>
                                                        <span>{job.progress}%</span>
                                                    </div>
                                                </div>
                                            )}

                                            {job.metrics?.accuracy !== undefined && (
                                                <div className="text-xs text-green-600 font-semibold mt-1">
                                                    Acc: {(job.metrics.accuracy * 100).toFixed(2)}%
                                                </div>
                                            )}

                                            {job.status === 'running' && (
                                                <Button
                                                    variant="destructive" size="sm"
                                                    className="w-full mt-2 h-6 text-[10px] opacity-0 group-hover:opacity-100 transition-opacity"
                                                    onClick={(e) => handleKillJob(job.jobId, e)}
                                                >
                                                    Stop Training
                                                </Button>
                                            )}

                                            {job.status !== 'running' && (
                                                <Button
                                                    variant="outline" size="sm"
                                                    className="w-full mt-2 h-6 text-[10px] opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1"
                                                    onClick={(e) => handleResumeJob(job.jobId, e)}
                                                    disabled={isTraining}
                                                >
                                                    <RotateCw className="w-3 h-3" /> Resume
                                                </Button>
                                            )}
                                        </div>
                                    ))}
                                    {trainingJobs.length === 0 && <div className="text-sm text-center text-muted-foreground py-8">No jobs found</div>}
                                </div>
                            </ScrollArea>
                        </CardContent>
                    </Card>
                </div>

                {/* Column 2: Logs */}
                <div className={cn("col-span-1 lg:col-span-2 flex flex-col gap-6 min-h-0")}>
                    <Card className="flex-1 flex flex-col min-h-0 border-2 shadow-sm">
                        <CardHeader className="py-3 bg-muted/20 border-b">
                            <CardTitle className="text-sm font-mono flex items-center gap-2">
                                <Terminal className="w-4 h-4" />
                                {currentJobId ? `Console Output: ${currentJobId.split('_').slice(1).join('_')}` : 'Console Output'}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="flex-1 min-h-0 relative p-0 bg-black">
                            <ScrollArea className="h-full w-full">
                                <div className="p-4 font-mono text-xs text-green-400 whitespace-pre-wrap font-bold leading-relaxed">
                                    {logs.length > 0 ? logs.join('\n') : <span className="opacity-50 select-none">Waiting for logs... (Job ID: {currentJobId || 'None'})</span>}
                                    <div ref={logEndRef} />
                                </div>
                            </ScrollArea>
                        </CardContent>
                    </Card>

                    {/* Predict Section */}
                    <Card className="shrink-0">
                        <CardHeader className="py-3">
                            <CardTitle className="text-sm">Quick Test</CardTitle>
                        </CardHeader>
                        <CardContent className="flex items-center gap-4 py-4">
                            <Input type="file" onChange={handleTestUpload} className="flex-1" />
                            <Button disabled={!testImage || isTesting} onClick={handleTestModel}>
                                {isTesting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Run Prediction'}
                            </Button>
                        </CardContent>
                        {testResult && (
                            <div className="p-4 border-t bg-muted/10 max-h-40 overflow-auto text-xs font-mono">
                                <pre>{JSON.stringify(testResult, null, 2)}</pre>
                            </div>
                        )}
                    </Card>
                </div>
            </div>
        </div>
    );
};
