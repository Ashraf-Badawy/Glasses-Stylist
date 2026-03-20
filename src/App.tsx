/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useRef, useEffect } from "react";
import { GoogleGenAI } from "@google/genai";
import Markdown from "react-markdown";
import { 
  Camera, 
  Upload, 
  Sparkles, 
  Check, 
  ChevronRight, 
  Loader2, 
  Glasses,
  Trash2,
  Info
} from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const STYLE_MODES = [
  { id: "Luxury", label: "Luxury", desc: "Elegant, premium, gold/silver finishes", icon: "💎" },
  { id: "Streetwear", label: "Streetwear", desc: "Bold, oversized, trendy frames", icon: "🔥" },
  { id: "Minimal", label: "Minimal", desc: "Clean, simple, neutral tones", icon: "⚪" },
  { id: "Sporty", label: "Sporty", desc: "Lightweight, performance-focused", icon: "🏃" },
];

export default function App() {
  const [image, setImage] = useState<string | null>(null);
  const [styleMode, setStyleMode] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);

  useEffect(() => {
    return () => {
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
    };
  }, [stream]);

  useEffect(() => {
    if (isCameraOpen && stream && videoRef.current) {
      videoRef.current.srcObject = stream;
    }
  }, [isCameraOpen, stream]);

  const startCamera = async () => {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          facingMode: "user",
          width: { ideal: 1280 },
          height: { ideal: 720 }
        } 
      });
      setStream(mediaStream);
      setIsCameraOpen(true);
      setError(null);
    } catch (err) {
      console.error("Camera error:", err);
      setError("Unable to access camera. Please check permissions and ensure you are using HTTPS.");
    }
  };

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
    setIsCameraOpen(false);
  };

  const capturePhoto = () => {
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      
      // Use video dimensions, fallback to 1280x720 if not loaded
      const width = video.videoWidth || 1280;
      const height = video.videoHeight || 720;
      
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        // Flip the image horizontally to match the preview
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        
        const dataUrl = canvas.toDataURL("image/png");
        setImage(dataUrl);
        setResult(null);
        setGeneratedImage(null);
        stopCamera();
      }
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setImage(reader.result as string);
        setResult(null);
        setError(null);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setImage(reader.result as string);
        setResult(null);
        setError(null);
      };
      reader.readAsDataURL(file);
    }
  };

  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);

  const analyzeFace = async () => {
    if (!image) return;
    setIsAnalyzing(true);
    setIsGeneratingImage(true);
    setResult(null);
    setGeneratedImage(null);
    setError(null);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
      const textModel = "gemini-3-flash-preview";
      const imageModel = "gemini-2.5-flash-image";
      
      const base64Data = image.split(",")[1];
      const mimeType = image.split(";")[0].split(":")[1];

      // Step 1: Generate Stylist Report and Image Prompt
      const textPrompt = `
        You are an expert AI eyewear stylist and image generation specialist.
        Analyze the user's face from the uploaded image and generate a realistic image editing prompt to add perfectly fitting eyeglasses.

        Style Choice: ${styleMode || "Infer best style based on face and vibe"}

        STEPS:
        1. Analyze the face: Face shape, proportions, skin tone, and overall vibe.
        2. Choose the BEST frame based on the style:
           - Luxury: thin metal, gold/silver, elegant, premium
           - Streetwear: bold, oversized, unique shapes
           - Minimal: clean, simple, neutral colors
           - Sporty: lightweight, curved, performance style
        3. Define: Frame type, size, material, and color.
        4. Generate a PROFESSIONAL IMAGE PROMPT for an image generator to add these glasses to this specific person.
           The prompt must be concise and focused on the glasses themselves.

        OUTPUT FORMAT (Use Markdown):
        # Face Analysis
        [Detailed analysis]

        # Selected Style
        [The chosen style mode]

        # Best Frame Recommendation
        **[Frame Type]** | **[Size]** | **[Material]** | **[Color]**
        *Why it works:* [Explanation]

        # Image Generation Prompt
        [The prompt for the image model]

        # Styling Tip
        [One bonus tip]
      `;

      const textResponse = await ai.models.generateContent({
        model: textModel,
        contents: [
          {
            parts: [
              { text: textPrompt },
              { inlineData: { data: base64Data, mimeType } }
            ]
          }
        ]
      });

      const report = textResponse.text || "";
      setResult(report);

      // Step 2: Extract the prompt and generate the image
      const promptMatch = report.match(/# Image Generation Prompt\n([\s\S]*?)\n\n#/);
      const extractedPrompt = promptMatch ? promptMatch[1].trim() : "Add realistic eyeglasses to this person matching their face shape and style.";

      const imageResponse = await ai.models.generateContent({
        model: imageModel,
        contents: {
          parts: [
            {
              inlineData: {
                data: base64Data,
                mimeType: mimeType,
              },
            },
            {
              text: `Edit this image to add the following eyeglasses: ${extractedPrompt}. Ensure the glasses are perfectly aligned with the eyes and ears, have realistic shadows, reflections, and match the lighting of the original photo. The person's identity must remain exactly the same. High-end fashion photography style, ultra-realistic.`,
            },
          ],
        },
      });

      for (const part of imageResponse.candidates[0].content.parts) {
        if (part.inlineData) {
          setGeneratedImage(`data:image/png;base64,${part.inlineData.data}`);
          break;
        }
      }

    } catch (err) {
      console.error("Analysis error:", err);
      setError("Failed to analyze image or generate preview. Please try again.");
    } finally {
      setIsAnalyzing(false);
      setIsGeneratingImage(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    // Could add a toast here
  };

  return (
    <div className="min-h-screen bg-warm-gray-50 text-coffee-900 font-sans selection:bg-coffee-700 selection:text-white">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-coffee-900/5 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-coffee-700 rounded-lg flex items-center justify-center">
            <Glasses className="text-white w-5 h-5" />
          </div>
          <h1 className="text-lg font-semibold tracking-tight">Glasses Stylist</h1>
        </div>
        <div className="text-xs font-mono text-coffee-900/40 uppercase tracking-widest">
          AI Face Analysis v1.0
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-12 grid grid-cols-1 lg:grid-cols-12 gap-12">
        {/* Left Column: Input */}
        <div className="lg:col-span-5 space-y-8">
          <section className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-coffee-900/40">
              <span className="w-4 h-[1px] bg-coffee-900/20"></span>
              Step 01: Upload Face
            </div>
            
            <div 
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              className={cn(
                "relative aspect-[4/5] rounded-2xl border-2 border-dashed transition-all duration-300 flex flex-col items-center justify-center overflow-hidden group",
                (image || isCameraOpen) ? "border-coffee-900/10 bg-white" : "border-coffee-900/20 hover:border-coffee-900/40 bg-coffee-900/[0.02]"
              )}
            >
              {isCameraOpen ? (
                <div className="relative w-full h-full">
                  <video 
                    ref={videoRef} 
                    autoPlay 
                    playsInline 
                    muted
                    className="w-full h-full object-cover scale-x-[-1]"
                  />
                  <div className="absolute bottom-6 left-0 right-0 flex justify-center gap-4 px-6">
                    <button 
                      onClick={capturePhoto}
                      className="flex-1 py-3 bg-white text-coffee-900 rounded-xl font-bold text-sm shadow-xl hover:bg-coffee-900 hover:text-white transition-all flex items-center justify-center gap-2"
                    >
                      <Camera className="w-4 h-4" />
                      Capture
                    </button>
                    <button 
                      onClick={stopCamera}
                      className="px-6 py-3 bg-red-500 text-white rounded-xl font-bold text-sm shadow-xl hover:bg-red-600 transition-all"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : image ? (
                <>
                  <img 
                    src={image} 
                    alt="Uploaded face" 
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute inset-0 bg-coffee-900/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
                    <button 
                      onClick={() => fileInputRef.current?.click()}
                      className="p-3 bg-white rounded-full hover:scale-110 transition-transform"
                      title="Upload New"
                    >
                      <Upload className="w-5 h-5" />
                    </button>
                    <button 
                      onClick={startCamera}
                      className="p-3 bg-white rounded-full hover:scale-110 transition-transform"
                      title="Take Photo"
                    >
                      <Camera className="w-5 h-5" />
                    </button>
                    <button 
                      onClick={() => setImage(null)}
                      className="p-3 bg-white text-red-500 rounded-full hover:scale-110 transition-transform"
                      title="Delete"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex flex-col items-center gap-6 p-8 text-center">
                  <div className="w-16 h-16 rounded-full bg-coffee-900/5 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Camera className="w-8 h-8 text-coffee-900/40" />
                  </div>
                  <div>
                    <p className="font-bold text-lg">Add your photo</p>
                    <p className="text-sm text-coffee-900/40 mt-1 text-balance max-w-[200px] mx-auto">Upload a file or use your camera for instant analysis</p>
                  </div>
                  <div className="flex flex-col w-full gap-2">
                    <button 
                      onClick={startCamera}
                      className="w-full py-3 bg-coffee-700 text-white rounded-xl text-sm font-bold hover:opacity-80 transition-opacity flex items-center justify-center gap-2"
                    >
                      <Camera className="w-4 h-4" />
                      Use Camera
                    </button>
                    <button 
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full py-3 bg-white border border-coffee-900/10 rounded-xl text-sm font-bold hover:bg-coffee-900/5 transition-colors flex items-center justify-center gap-2"
                    >
                      <Upload className="w-4 h-4" />
                      Upload File
                    </button>
                  </div>
                </div>
              )}
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleImageUpload} 
                accept="image/*" 
                className="hidden" 
              />
              <canvas ref={canvasRef} className="hidden" />
            </div>
          </section>

          <section className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-coffee-900/40">
              <span className="w-4 h-[1px] bg-coffee-900/20"></span>
              Step 02: Style Mode
            </div>
            
            <div className="grid grid-cols-2 gap-3">
              {STYLE_MODES.map((mode) => (
                <button
                  key={mode.id}
                  onClick={() => setStyleMode(mode.id === styleMode ? null : mode.id)}
                  className={cn(
                    "p-4 rounded-xl border text-left transition-all duration-200 group",
                    styleMode === mode.id 
                      ? "bg-coffee-700 border-coffee-700 text-white shadow-lg shadow-coffee-900/10" 
                      : "bg-white border-coffee-900/5 hover:border-coffee-900/20"
                  )}
                >
                  <div className="text-xl mb-2">{mode.icon}</div>
                  <div className="font-semibold text-sm">{mode.label}</div>
                  <div className={cn(
                    "text-[10px] mt-1 leading-tight",
                    styleMode === mode.id ? "text-white/60" : "text-coffee-900/40"
                  )}>
                    {mode.desc}
                  </div>
                </button>
              ))}
            </div>
          </section>

          <button
            onClick={analyzeFace}
            disabled={!image || isAnalyzing}
            className={cn(
              "w-full py-4 rounded-2xl font-bold text-lg flex items-center justify-center gap-3 transition-all",
              !image || isAnalyzing
                ? "bg-coffee-900/10 text-coffee-900/20 cursor-not-allowed"
                : "bg-coffee-700 text-white hover:scale-[1.02] active:scale-[0.98] shadow-xl shadow-coffee-900/10"
            )}
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="w-6 h-6 animate-spin" />
                Generating Style...
              </>
            ) : (
              <>
                <Sparkles className="w-5 h-5" />
                Show Glasses Style
              </>
            )}
          </button>

          {error && (
            <div className="p-4 bg-red-50 border border-red-100 rounded-xl text-red-600 text-sm flex items-start gap-3">
              <Info className="w-5 h-5 shrink-0" />
              {error}
            </div>
          )}
        </div>

        {/* Right Column: Output */}
        <div className="lg:col-span-7">
          <div className={cn(
            "min-h-[600px] rounded-3xl bg-white border border-coffee-900/5 p-8 lg:p-12 transition-all duration-500",
            !result && "flex items-center justify-center text-center border-dashed border-2"
          )}>
            {!result && !isAnalyzing && (
              <div className="max-w-sm space-y-4">
                <div className="w-16 h-16 bg-coffee-50 rounded-full flex items-center justify-center mx-auto">
                  <Sparkles className="w-8 h-8 text-coffee-900/20" />
                </div>
                <div>
                  <h3 className="text-xl font-bold">Your Stylist Awaits</h3>
                  <p className="text-coffee-900/40 text-sm mt-2">
                    Upload a photo and select a style to get personalized eyewear recommendations based on your unique features.
                  </p>
                </div>
              </div>
            )}

            {isAnalyzing && (
              <div className="space-y-8 w-full">
                <div className="h-8 bg-coffee-900/5 rounded-full w-1/3 animate-pulse"></div>
                <div className="space-y-3">
                  <div className="h-4 bg-coffee-900/5 rounded-full w-full animate-pulse"></div>
                  <div className="h-4 bg-coffee-900/5 rounded-full w-5/6 animate-pulse"></div>
                  <div className="h-4 bg-coffee-900/5 rounded-full w-4/6 animate-pulse"></div>
                </div>
                <div className="flex flex-col items-center justify-center p-12 bg-coffee-900/[0.02] rounded-3xl border border-dashed border-coffee-900/10">
                  <Loader2 className="w-8 h-8 animate-spin text-coffee-900/20 mb-4" />
                  <p className="text-sm font-medium text-coffee-900/40">Generating your realistic preview...</p>
                </div>
              </div>
            )}

            {(result || generatedImage) && (
              <div className="prose prose-sm max-w-none animate-in fade-in slide-in-from-bottom-4 duration-700">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-coffee-900/40 mb-8">
                  <span className="w-4 h-[1px] bg-coffee-900/20"></span>
                  {generatedImage ? "AI Style Preview" : "Stylist Report"}
                </div>

                {generatedImage ? (
                  <div className="mb-12 space-y-6">
                    <div className="relative aspect-square md:aspect-video rounded-3xl overflow-hidden shadow-2xl shadow-coffee-900/20 group">
                      <img 
                        src={generatedImage} 
                        alt="AI Generated Preview" 
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-coffee-900/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-8">
                        <p className="text-white text-sm font-medium">AI-Generated Realistic Preview</p>
                      </div>
                    </div>
                    
                    <div className="flex flex-col items-center gap-4 text-center">
                      <div className="flex items-center gap-2 text-[10px] font-mono text-coffee-900/30 uppercase tracking-widest">
                        <Sparkles className="w-3 h-3" />
                        Realistic Style Applied
                      </div>
                      
                      <button 
                        onClick={() => {
                          const link = document.createElement('a');
                          link.href = generatedImage;
                          link.download = 'visionary-style-preview.png';
                          link.click();
                        }}
                        className="px-6 py-2 bg-coffee-700 text-white rounded-full text-xs font-bold hover:opacity-80 transition-opacity"
                      >
                        Download Preview
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="markdown-body">
                    <Markdown components={{
                      h1: ({children}) => <h1 className="text-3xl font-bold tracking-tight mb-6">{children}</h1>,
                      h2: ({children}) => <h2 className="text-xl font-bold tracking-tight mt-10 mb-4 flex items-center gap-2">
                        <ChevronRight className="w-5 h-5 text-coffee-900/20" />
                        {children}
                      </h2>,
                      h3: ({children}) => <h3 className="text-lg font-bold tracking-tight mt-8 mb-2">{children}</h3>,
                      p: ({children}) => <p className="text-coffee-900/70 leading-relaxed mb-4">{children}</p>,
                      blockquote: ({children}) => {
                        const text = children?.toString() || "";
                        return (
                          <div className="relative group my-6">
                            <div className="p-6 bg-coffee-700 text-white rounded-2xl italic text-lg leading-relaxed shadow-xl shadow-coffee-900/5">
                              {children}
                            </div>
                            <button 
                              onClick={() => {
                                const promptText = text.replace(/^> /, "").trim();
                                navigator.clipboard.writeText(promptText);
                              }}
                              className="absolute top-4 right-4 p-2 bg-white/10 hover:bg-white/20 rounded-lg transition-colors text-white/60 hover:text-white"
                              title="Copy Prompt"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                          </div>
                        );
                      },
                      ul: ({children}) => <ul className="grid grid-cols-1 md:grid-cols-2 gap-4 my-8">{children}</ul>,
                      li: ({children}) => {
                        return (
                          <li className="list-none p-4 bg-white border border-coffee-900/5 rounded-xl shadow-sm">
                            {children}
                          </li>
                        );
                      },
                      strong: ({children}) => <strong className="font-bold text-coffee-900">{children}</strong>,
                    }}>
                      {result}
                    </Markdown>
                  </div>
                )}
                
                <div className="mt-12 pt-8 border-t border-coffee-900/5 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-[10px] font-mono text-coffee-900/30 uppercase tracking-widest">
                    <Check className="w-3 h-3" />
                    Verified by Visionary AI
                  </div>
                  <button 
                    onClick={() => window.print()}
                    className="text-xs font-bold hover:underline"
                  >
                    Export Report
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="max-w-5xl mx-auto px-6 py-12 border-t border-coffee-900/5 text-center">
        <p className="text-xs text-coffee-900/30 font-medium uppercase tracking-widest">
          &copy; 2026 Visionary Stylist AI &bull; Powered by Gemini
        </p>
      </footer>
    </div>
  );
}
