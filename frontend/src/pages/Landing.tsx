import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { 
  Zap, 
  Scan, 
  FileText, 
  Upload, 
  ArrowRight,
  CheckCircle2,
  Github,
  Globe,
} from 'lucide-react';

export default function Landing() {
  const features = [
    {
      icon: Upload,
      title: 'Smart Upload',
      description: 'Drag & drop documents, auto-detect text regions with PaddleOCR',
    },
    {
      icon: Scan,
      title: 'Precise Annotation',
      description: 'Draw, resize, label bounding boxes with intuitive canvas tools',
    },
    {
      icon: FileText,
      title: 'Text Recognition',
      description: 'Run VietOCR, correct text, tag language (VI/EN) per bbox',
    },
    {
      icon: Zap,
      title: 'Export Ready',
      description: 'Export YOLO, COCO, or OCR text format for training',
    },
  ];

  const benefits = [
    'PaddleOCR + VietOCR integration',
    '9 customizable label types',
    'Bilingual support (Vietnamese & English)',
    'Real-time canvas annotation',
    'YOLO & COCO export formats',
    'Dataset version management',
  ];

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border">
        <div className="container mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center">
              <Zap className="w-5 h-5 text-primary-foreground" />
            </div>
            <span className="font-bold text-xl">OCR Studio</span>
          </Link>

          <nav className="hidden md:flex items-center gap-8">
            <a href="#features" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
              Features
            </a>
            <a href="#workflow" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
              Workflow
            </a>
            <a href="https://github.com" target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1">
              <Github className="w-4 h-4" />
              GitHub
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <Button variant="ghost" asChild>
              <Link to="/login">Sign In</Link>
            </Button>
            <Button asChild>
              <Link to="/register">Get Started</Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="pt-32 pb-20 px-6">
        <div className="container mx-auto text-center max-w-4xl">
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-primary/10 rounded-full text-primary text-sm font-medium mb-8 animate-fade-in">
            <Zap className="w-4 h-4" />
            Document OCR Annotation Platform
          </div>
          
          <h1 className="text-5xl md:text-6xl lg:text-7xl font-bold mb-6 leading-tight animate-fade-in">
            Build OCR datasets
            <br />
            <span className="text-gradient">faster than ever</span>
          </h1>
          
          <p className="text-xl text-muted-foreground mb-10 max-w-2xl mx-auto animate-fade-in">
            Professional annotation tool for creating high-quality Vietnamese & English OCR training data. 
            From document upload to YOLO export in minutes.
          </p>
          
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 animate-fade-in">
            <Button size="lg" className="text-lg px-8 h-14" asChild>
              <Link to="/register">
                Start Annotating
                <ArrowRight className="w-5 h-5 ml-2" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" className="text-lg px-8 h-14" asChild>
              <Link to="/app">
                <Globe className="w-5 h-5 mr-2" />
                Try Demo
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-20 px-6 bg-card/50">
        <div className="container mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold mb-4">Everything you need</h2>
            <p className="text-muted-foreground text-lg">
              A complete pipeline from document to dataset
            </p>
          </div>
          
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature, index) => (
              <div
                key={feature.title}
                className="p-6 bg-card rounded-2xl border border-border hover:border-primary/50 transition-all duration-300 group animate-fade-in"
                style={{ animationDelay: `${index * 100}ms` }}
              >
                <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mb-4 group-hover:bg-primary/20 transition-colors">
                  <feature.icon className="w-6 h-6 text-primary" />
                </div>
                <h3 className="text-lg font-semibold mb-2">{feature.title}</h3>
                <p className="text-muted-foreground text-sm">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Workflow */}
      <section id="workflow" className="py-20 px-6">
        <div className="container mx-auto">
          <div className="grid lg:grid-cols-2 gap-16 items-center">
            <div>
              <h2 className="text-3xl md:text-4xl font-bold mb-6">
                Streamlined annotation workflow
              </h2>
              <p className="text-muted-foreground text-lg mb-8">
                Our 3-step workflow is designed for efficiency. Upload, annotate, and export 
                your datasets with minimal friction.
              </p>
              
              <ul className="space-y-4">
                {benefits.map((benefit, index) => (
                  <li key={index} className="flex items-center gap-3 animate-fade-in" style={{ animationDelay: `${index * 50}ms` }}>
                    <CheckCircle2 className="w-5 h-5 text-primary flex-shrink-0" />
                    <span>{benefit}</span>
                  </li>
                ))}
              </ul>
              
              <Button size="lg" className="mt-8" asChild>
                <Link to="/register">
                  Get Started Free
                  <ArrowRight className="w-5 h-5 ml-2" />
                </Link>
              </Button>
            </div>
            
            <div className="relative">
              <div className="aspect-video bg-card rounded-2xl border border-border overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-primary/10" />
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="text-center">
                    <div className="w-20 h-20 rounded-2xl bg-primary/20 flex items-center justify-center mx-auto mb-4">
                      <Scan className="w-10 h-10 text-primary" />
                    </div>
                    <p className="text-muted-foreground">Annotation Preview</p>
                  </div>
                </div>
              </div>
              
              {/* Floating elements */}
              <div className="absolute -top-4 -right-4 px-4 py-2 bg-bbox-primary text-primary-foreground rounded-lg text-sm font-medium shadow-lg animate-pulse-slow">
                printed_text
              </div>
              <div className="absolute -bottom-4 -left-4 px-4 py-2 bg-bbox-secondary text-white rounded-lg text-sm font-medium shadow-lg animate-pulse-slow">
                handwritten
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 px-6 bg-card/50">
        <div className="container mx-auto text-center max-w-2xl">
          <h2 className="text-3xl md:text-4xl font-bold mb-4">
            Ready to build your dataset?
          </h2>
          <p className="text-muted-foreground text-lg mb-8">
            Start annotating documents today. No credit card required.
          </p>
          <Button size="lg" className="text-lg px-8 h-14" asChild>
            <Link to="/register">
              Create Free Account
              <ArrowRight className="w-5 h-5 ml-2" />
            </Link>
          </Button>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-8 px-6 border-t border-border">
        <div className="container mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center">
              <Zap className="w-4 h-4 text-primary-foreground" />
            </div>
            <span className="font-semibold">OCR Studio</span>
          </div>
          <p className="text-sm text-muted-foreground">
            © 2024 OCR Studio. Built for document AI teams.
          </p>
        </div>
      </footer>
    </div>
  );
}
