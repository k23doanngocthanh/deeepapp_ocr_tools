"""
PaddleOCR Fine-tuning Service
Handles actual model training using PaddleOCR framework
"""
import os
import json
import yaml
import subprocess
from pathlib import Path
from datetime import datetime
import shutil

class PaddleOCRTrainer:
    def __init__(self, project_id, base_dir=None, job_id=None):
        self.project_id = project_id
        if job_id:
            self.job_id = job_id
        else:
            self.job_id = f"train_{project_id}_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
        
        # Use absolute path for training jobs
        if base_dir is None:
            # Get backend directory
            # __file__ = backend/app/services/paddle_trainer.py
            # Need 3x .parent to get to backend/
            backend_dir = Path(__file__).parent.parent.parent
            base_dir = backend_dir / 'training_jobs'
        else:
            base_dir = Path(base_dir)
        
        self.base_dir = base_dir
        self.job_dir = self.base_dir / self.job_id
        
        # Create directories
        try:
            self.job_dir.mkdir(parents=True, exist_ok=True)
        except Exception as e:
            raise RuntimeError(f"Failed to create job directory {self.job_dir}: {e}")
        
        # Subdirectories
        self.data_dir = self.job_dir / 'data'
        self.output_dir = self.job_dir / 'output'
        self.config_dir = self.job_dir / 'config'
        
        for d in [self.data_dir, self.output_dir, self.config_dir]:
            d.mkdir(exist_ok=True)
    
    # ... (prepare_dataset and create_config omitted, implied unchanged) ...

    def start_training(self, config_path, resume_checkpoint=None):
        """Start PaddleOCR training process"""
        
        # Find PaddleOCR directory
        # __file__ = backend/app/services/paddle_trainer.py
        # .parent.parent.parent = backend/
        backend_dir = Path(__file__).parent.parent.parent
        
        # Prioritize full PaddleOCR (complete), fallback to minimal
        paddle_dir = backend_dir / 'PaddleOCR'
        if not paddle_dir.exists():
            paddle_dir = backend_dir / 'paddle_training'
        
        if not paddle_dir.exists():
            raise FileNotFoundError(
                f"PaddleOCR not found.\n"
                f"Expected at: {backend_dir / 'PaddleOCR'}\n"
                f"Or minimal at: {backend_dir / 'paddle_training'}\n\n"
                f"Setup: git clone https://github.com/PaddlePaddle/PaddleOCR.git"
            )
        
        # Check if training script exists
        train_script = paddle_dir / 'tools' / 'train.py'
        if not train_script.exists():
            raise FileNotFoundError(
                f"Training script not found: {train_script}\n"
                f"Please run: python extract_paddle_minimal.py"
            )
        
        # Training command (CPU mode - no distributed launch)
        cmd = [
            'python',
            str(train_script),
            '-c', str(config_path.absolute()),
        ]

        if resume_checkpoint:
            cmd.extend(['-o', f'Global.checkpoints={resume_checkpoint}'])
        
        # Log file
        log_file = self.job_dir / 'training.log'
        
        # Start training process
        try:
            with open(log_file, 'w', encoding='utf-8') as f:
                process = subprocess.Popen(
                    cmd,
                    stdout=f,
                    stderr=subprocess.STDOUT,
                    cwd=str(paddle_dir),  # Run from paddle_training directory
                    shell=False,
                )
            
            # Save process info
            job_info = {
                'job_id': self.job_id,
                'project_id': self.project_id,
                'pid': process.pid,
                'status': 'running',
                'started_at': datetime.now().isoformat(),
                'config_path': str(config_path),
                'log_file': str(log_file),
                'paddle_dir': str(paddle_dir),
            }
            
            with open(self.job_dir / 'job_info.json', 'w') as f:
                json.dump(job_info, f, indent=2)
            
            return self.job_id, process.pid
            
        except Exception as e:
            raise RuntimeError(f"Failed to start training: {e}")
    
    def get_status(self):
        """Get training job status"""
        job_info_path = self.job_dir / 'job_info.json'
        
        if not job_info_path.exists():
            return {'status': 'not_found'}
        
        with open(job_info_path, 'r') as f:
            job_info = json.load(f)
        
        # Check if process is still running
        import psutil
        try:
            process = psutil.Process(job_info['pid'])
            if process.is_running():
                job_info['status'] = 'running'
            else:
                job_info['status'] = 'completed'
        except psutil.NoSuchProcess:
            job_info['status'] = 'completed'
        
        # Parse log for metrics
        log_file = Path(job_info['log_file'])
        if log_file.exists():
            # Extract last accuracy from log
            with open(log_file, 'r') as f:
                lines = f.readlines()
                # Simple parsing - look for "acc:" in recent lines
                for line in reversed(lines[-50:]):
                    if 'acc:' in line:
                        try:
                            acc = float(line.split('acc:')[1].split()[0])
                            job_info['accuracy'] = acc
                            break
                        except:
                            pass
        
        return job_info
    
    def export_inference_model(self):
        """Export trained model for inference"""
        # Find best checkpoint, fallback to latest
        checkpoints = list(self.output_dir.glob('best_accuracy.pdparams'))
        
        if not checkpoints:
            checkpoints = list(self.output_dir.glob('latest.pdparams'))
            
        if not checkpoints:
            raise FileNotFoundError("No trained model found (neither best_accuracy nor latest)")
        
        best_model = checkpoints[0]
        
        # Export command
        cmd = [
            'python', 'tools/export_model.py',
            '-c', str(self.config_dir / 'rec_vi_train.yml'),
            '-o', f'Global.pretrained_model={best_model.parent / best_model.stem}',
            f'Global.save_inference_dir={self.output_dir / "inference"}',
            'Global.export_with_pir=False',
        ]
        
        subprocess.run(cmd, cwd='PaddleOCR', check=True)
        
        return str(self.output_dir / 'inference')
