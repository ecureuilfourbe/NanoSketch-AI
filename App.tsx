import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Wand2, Eraser, Pen, Loader2, Download, Image as ImageIcon, Zap, Edit2, Sparkles, History, Trash2, Camera, Upload, Undo, Redo, ZoomIn, ZoomOut, RotateCcw, GraduationCap, X } from 'lucide-react';
import DrawingCanvas, { DrawingCanvasRef } from './components/DrawingCanvas';
import { DrawingSettings, ToolType, GeneratedImage } from './types';
import { generateImageFromSketch, generatePromptSuggestion, generateSketchGuide } from './services/gemini';

function App() {
  // --- State ---
  const [prompt, setPrompt] = useState<string>("");
  const [isLiveMode, setIsLiveMode] = useState<boolean>(false);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isSuggesting, setIsSuggesting] = useState<boolean>(false);
  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const [history, setHistory] = useState<GeneratedImage[]>([]);
  const [error, setError] = useState<string | null>(null);
  
  // Sketch Mode State
  const [showSketchMode, setShowSketchMode] = useState(false);
  const [sketchGuidePrompt, setSketchGuidePrompt] = useState("");
  const [isGeneratingGuide, setIsGeneratingGuide] = useState(false);

  // Tools
  const [settings, setSettings] = useState<DrawingSettings>({
    tool: ToolType.BRUSH,
    brushSize: 5,
    color: '#000000',
    fillColor: '#000000',
    isFilled: false,
  });

  // Refs
  const canvasRef = useRef<DrawingCanvasRef>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Fix for TypeScript NodeJS.Timeout error in browser environment
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // --- Logic ---

  const handleGenerate = useCallback(async (saveToHistory = true) => {
    if (!canvasRef.current) return;
    
    const canvasData = canvasRef.current.getCanvasData();
    if (!canvasData) return;

    setIsGenerating(true);
    setError(null);

    try {
      const result = await generateImageFromSketch(prompt, canvasData);
      if (result) {
        setGeneratedImage(result);
        if (saveToHistory) {
            setHistory(prev => {
                // Limit history to last 50 items to prevent performance issues
                const newHistory = [{ url: result, timestamp: Date.now() }, ...prev];
                return newHistory.slice(0, 50);
            });
        }
      } else {
        // result is null if no image was generated
      }
    } catch (err: any) {
      console.error(err);
      if (err.message?.includes('429') || err.status === 'RESOURCE_EXHAUSTED') {
        setError("Quota limit reached. Slowing down requests...");
      } else if (!isLiveMode) {
        setError("Failed to generate image. Please try again.");
      }
    } finally {
      setIsGenerating(false);
    }
  }, [prompt, isLiveMode]);

  const handleSuggestPrompt = async () => {
      if (!canvasRef.current) return;
      const canvasData = canvasRef.current.getCanvasData();
      if (!canvasData) return;

      setIsSuggesting(true);
      setError(null);
      try {
          const suggestion = await generatePromptSuggestion(canvasData);
          if (suggestion) {
              setPrompt(suggestion.trim());
          }
      } catch (err: any) {
          console.error("Failed to suggest prompt:", err);
          if (err.message?.includes('429') || err.status === 'RESOURCE_EXHAUSTED') {
            setError("Quota limit reached. Please wait a moment.");
          } else {
            setError("Failed to generate suggestion.");
          }
      } finally {
          setIsSuggesting(false);
      }
  };
  
  const handleGetSketchGuide = async () => {
      if (!sketchGuidePrompt.trim()) return;
      setIsGeneratingGuide(true);
      setError(null);
      try {
          const guideImage = await generateSketchGuide(sketchGuidePrompt);
          if (guideImage && canvasRef.current) {
              canvasRef.current.addTraceImage(guideImage);
              setShowSketchMode(false);
              setSketchGuidePrompt("");
          }
      } catch (err: any) {
          console.error("Failed to get sketch guide:", err);
          if (err.message?.includes('429') || err.status === 'RESOURCE_EXHAUSTED') {
            setError("Quota limit reached. Please wait a moment.");
          } else {
            setError("Failed to get sketch guide.");
          }
      } finally {
          setIsGeneratingGuide(false);
      }
  };

  // Handle canvas changes for Live Mode
  const onCanvasChange = useCallback(() => {
    if (!isLiveMode) return;

    // Debounce generation
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    // Increased debounce to 1000ms (1s) to avoid hitting 429 Rate Limits
    debounceTimerRef.current = setTimeout(() => {
      // Auto-save to history in Live Mode as requested
      handleGenerate(true); 
    }, 1000); 
  }, [isLiveMode, handleGenerate]);

  // Toggle Tool
  const toggleTool = (tool: ToolType) => {
    setSettings(prev => ({ ...prev, tool }));
  };

  // Download Image
  const handleDownload = (imageUrl: string) => {
    if (imageUrl) {
      const link = document.createElement('a');
      link.href = imageUrl;
      link.download = `nanosketch-${Date.now()}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  // Edit Generated Image on Canvas
  const handleEditOnCanvas = (imageUrl: string | null) => {
    const imgToEdit = imageUrl || generatedImage;
    if (imgToEdit && canvasRef.current) {
      canvasRef.current.setImage(imgToEdit);
    }
  };

  const handleClearHistory = () => {
      if (confirm("Are you sure you want to clear all history?")) {
          setHistory([]);
      }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (event) => {
          if (event.target?.result && canvasRef.current) {
              canvasRef.current.setImage(event.target.result as string);
          }
      };
      reader.readAsDataURL(file);
      if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="flex flex-col h-screen bg-gray-950 text-white">
      {/* Header */}
      <header className="flex-none h-16 border-b border-gray-800 bg-gray-900/50 backdrop-blur flex items-center px-6 justify-between">
        <div className="flex items-center gap-2">
            <div className="bg-gradient-to-tr from-yellow-400 to-orange-500 p-2 rounded-lg">
                <ImageIcon size={20} className="text-gray-900" />
            </div>
            <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-gray-400">
                NanoSketch AI
            </h1>
        </div>
        
        <div className="flex items-center gap-4">
             {/* Live Mode Toggle */}
             <button
                onClick={() => setIsLiveMode(!isLiveMode)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium transition-all border ${
                  isLiveMode 
                    ? 'bg-yellow-500/20 border-yellow-500 text-yellow-400 shadow-[0_0_10px_rgba(234,179,8,0.3)]' 
                    : 'bg-gray-800 border-gray-700 text-gray-400 hover:border-gray-600'
                }`}
                title={isLiveMode ? "Disable Real-time Generation" : "Enable Real-time Generation"}
              >
                <Zap size={14} className={isLiveMode ? 'fill-yellow-400' : ''} />
                {isLiveMode ? 'Live Mode ON' : 'Live Mode OFF'}
              </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex overflow-hidden relative">
        
        {/* Left Sidebar: Tools */}
        <div className="w-16 flex-none bg-gray-900 border-r border-gray-800 flex flex-col items-center py-4 gap-4 z-30 overflow-y-auto scrollbar-hide relative">
             {/* File Upload Input (Hidden) */}
             <input
                type="file"
                ref={fileInputRef}
                className="hidden"
                accept="image/*"
                onChange={handleImageUpload}
             />

             {/* Drawing Tools */}
             <div className="flex flex-col gap-2 w-full px-2">
                 <button 
                    onClick={() => toggleTool(ToolType.BRUSH)}
                    className={`p-2.5 rounded-xl transition-all duration-200 ${settings.tool === ToolType.BRUSH ? 'bg-yellow-500 text-gray-900 shadow-lg shadow-yellow-500/20' : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'}`}
                    title="Brush Tool"
                  >
                    <Pen size={20} />
                  </button>
                  <button 
                    onClick={() => toggleTool(ToolType.ERASER)}
                    className={`p-2.5 rounded-xl transition-all duration-200 ${settings.tool === ToolType.ERASER ? 'bg-yellow-500 text-gray-900 shadow-lg shadow-yellow-500/20' : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'}`}
                    title="Eraser Tool"
                  >
                    <Eraser size={20} />
                  </button>
                  <button 
                    onClick={() => toggleTool(ToolType.RECTANGLE)}
                    className={`p-2.5 rounded-xl transition-all duration-200 ${settings.tool === ToolType.RECTANGLE ? 'bg-yellow-500 text-gray-900 shadow-lg shadow-yellow-500/20' : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'}`}
                    title="Rectangle Tool"
                  >
                    <div className="w-5 h-5 border-2 border-current rounded-sm" />
                  </button>
                  <button 
                    onClick={() => toggleTool(ToolType.ELLIPSE)}
                    className={`p-2.5 rounded-xl transition-all duration-200 ${settings.tool === ToolType.ELLIPSE ? 'bg-yellow-500 text-gray-900 shadow-lg shadow-yellow-500/20' : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'}`}
                    title="Ellipse Tool"
                  >
                    <div className="w-5 h-5 border-2 border-current rounded-full" />
                  </button>
             </div>

             <div className="w-8 h-px bg-gray-800"></div>

             {/* Sketch Mode Button */}
             <div className="w-full px-2">
                 <button
                    onClick={() => setShowSketchMode(!showSketchMode)}
                    className={`w-full p-2.5 rounded-xl transition-all duration-200 ${showSketchMode ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20' : 'text-blue-400 hover:bg-gray-800 hover:text-blue-300'}`}
                    title="Sketch Mode: Get a tracing guide"
                 >
                     <GraduationCap size={20} className="mx-auto" />
                 </button>
             </div>

             <div className="w-8 h-px bg-gray-800"></div>

             {/* Color, Fill & Size */}
             <div className="flex flex-col gap-3 items-center w-full px-2">
                {/* Stroke Color */}
                <div className="relative group">
                    <input
                        type="color"
                        value={settings.color}
                        onChange={(e) => setSettings({ ...settings, color: e.target.value })}
                        className="w-8 h-8 rounded-full cursor-pointer bg-transparent border-0 p-0 overflow-hidden"
                        title="Select Brush/Stroke Color"
                    />
                    <div className="absolute inset-0 rounded-full ring-1 ring-gray-600 pointer-events-none group-hover:ring-gray-500"></div>
                </div>

                {/* Fill Settings */}
                {(settings.tool === ToolType.RECTANGLE || settings.tool === ToolType.ELLIPSE) && (
                   <>
                       <div className="flex flex-col items-center gap-1">
                           <div className="relative group">
                                <input
                                    type="color"
                                    value={settings.fillColor}
                                    onChange={(e) => setSettings({ ...settings, fillColor: e.target.value })}
                                    disabled={!settings.isFilled}
                                    className={`w-6 h-6 rounded-md cursor-pointer bg-transparent border-0 p-0 overflow-hidden ${!settings.isFilled ? 'opacity-30' : ''}`}
                                    title="Select Fill Color"
                                />
                                <div className="absolute inset-0 rounded-md ring-1 ring-gray-600 pointer-events-none group-hover:ring-gray-500"></div>
                           </div>
                           <input 
                              type="checkbox" 
                              checked={settings.isFilled} 
                              onChange={(e) => setSettings({...settings, isFilled: e.target.checked})}
                              className="w-3 h-3 accent-yellow-500 cursor-pointer"
                              title="Toggle Fill"
                           />
                       </div>
                   </>
                )}

                <div className="relative w-full flex justify-center group" title={`Brush Size: ${settings.brushSize}px`}>
                    <div className="h-24 w-8 bg-gray-800 rounded-full flex justify-center py-2 relative">
                         <input 
                            type="range" 
                            min="1" 
                            max="20"
                            {...{ orient: "vertical" } as any} // Non-standard but works in Chrome/FF generally or use specific CSS
                            value={settings.brushSize} 
                            onChange={(e) => setSettings({...settings, brushSize: parseInt(e.target.value)})}
                            className="h-full w-1 bg-gray-600 rounded-lg appearance-none cursor-pointer accent-yellow-500 hover:accent-yellow-400 [writing-mode:bt-lr] [-webkit-appearance:slider-vertical]"
                            style={{ writingMode: 'vertical-lr', direction: 'rtl' } as any} 
                        />
                    </div>
                </div>
             </div>

             <div className="w-8 h-px bg-gray-800"></div>

             {/* Actions */}
             <div className="flex flex-col gap-2 w-full px-2">
                 <button 
                    onClick={() => canvasRef.current?.undo()}
                    className="p-2.5 rounded-xl text-gray-400 hover:bg-gray-800 hover:text-gray-200 transition-all"
                    title="Undo"
                 >
                    <Undo size={18} />
                 </button>
                 <button 
                    onClick={() => canvasRef.current?.redo()}
                    className="p-2.5 rounded-xl text-gray-400 hover:bg-gray-800 hover:text-gray-200 transition-all"
                    title="Redo"
                 >
                    <Redo size={18} />
                 </button>
             </div>

             <div className="w-8 h-px bg-gray-800"></div>

             {/* View Controls */}
             <div className="flex flex-col gap-2 w-full px-2">
                 <button onClick={() => canvasRef.current?.zoomIn()} className="p-2 text-gray-400 hover:text-white" title="Zoom In"><ZoomIn size={18}/></button>
                 <button onClick={() => canvasRef.current?.resetZoom()} className="p-2 text-gray-400 hover:text-white" title="Reset View"><RotateCcw size={16}/></button>
                 <button onClick={() => canvasRef.current?.zoomOut()} className="p-2 text-gray-400 hover:text-white" title="Zoom Out"><ZoomOut size={18}/></button>
             </div>

             <div className="mt-auto w-full px-2 flex flex-col gap-2 pb-2">
                 <button 
                    onClick={() => fileInputRef.current?.click()}
                    className="p-2.5 rounded-xl text-gray-400 hover:bg-gray-800 hover:text-blue-400 transition-all"
                    title="Upload Reference Image"
                 >
                    <Upload size={20} />
                 </button>
                 <button 
                    onClick={() => canvasRef.current?.reset()}
                    className="p-2.5 rounded-xl text-gray-400 hover:bg-gray-800 hover:text-red-400 transition-all"
                    title="Clear Canvas"
                 >
                    <Trash2 size={20} />
                 </button>
             </div>
        </div>

        {/* Center: Canvas Area */}
        <div className="flex-1 flex flex-col min-w-0 relative z-10">
           <div className="flex-1 bg-[#1a1b1e] p-4 flex items-center justify-center overflow-hidden relative">
             
             {/* Sketch Mode Popup */}
             {showSketchMode && (
                 <div className="absolute top-4 left-4 z-50 bg-gray-800 border border-gray-700 rounded-xl shadow-2xl p-4 w-80 animate-in fade-in slide-in-from-left-4">
                     <div className="flex justify-between items-center mb-3">
                         <h3 className="font-semibold text-blue-400 flex items-center gap-2">
                             <GraduationCap size={18} /> Sketch School
                         </h3>
                         <button onClick={() => setShowSketchMode(false)} className="text-gray-500 hover:text-white">
                             <X size={16} />
                         </button>
                     </div>
                     <p className="text-xs text-gray-400 mb-3">
                         Need help drawing? Enter what you want to draw (e.g., "dog lvl beginner") and I'll create a faint tracing guide for you.
                     </p>
                     <div className="flex gap-2">
                         <input 
                            type="text"
                            value={sketchGuidePrompt}
                            onChange={(e) => setSketchGuidePrompt(e.target.value)}
                            placeholder="e.g. cat face, simple tree"
                            className="flex-1 bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:ring-1 focus:ring-blue-500 focus:outline-none"
                            onKeyDown={(e) => e.key === 'Enter' && handleGetSketchGuide()}
                         />
                         <button 
                            onClick={handleGetSketchGuide}
                            disabled={isGeneratingGuide || !sketchGuidePrompt.trim()}
                            className="bg-blue-600 hover:bg-blue-500 text-white p-2 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed"
                         >
                             {isGeneratingGuide ? <Loader2 size={18} className="animate-spin" /> : <Zap size={18} />}
                         </button>
                     </div>
                 </div>
             )}

             {/* Drawing Canvas Container */}
             <div className="w-full h-full max-w-3xl aspect-square md:aspect-[4/3] shadow-2xl">
                <DrawingCanvas 
                    ref={canvasRef}
                    settings={settings}
                    onCanvasChange={onCanvasChange}
                />
             </div>
           </div>

           {/* Prompt Bar */}
           <div className="p-4 bg-gray-900 border-t border-gray-800">
              <div className="max-w-3xl mx-auto flex gap-3">
                <div className="flex-1 relative">
                    <input
                        type="text"
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        placeholder="Describe creation or edit (e.g., 'Add a retro filter', 'Cyberpunk city')"
                        className="w-full bg-gray-800 border border-gray-700 text-white rounded-xl px-4 py-3 pr-12 focus:outline-none focus:ring-2 focus:ring-yellow-500/50 focus:border-yellow-500 transition-all placeholder-gray-500"
                        onKeyDown={(e) => e.key === 'Enter' && !isLiveMode && handleGenerate(true)}
                        title="Enter a prompt to describe the image you want to generate"
                    />
                     <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                        <button
                            onClick={handleSuggestPrompt}
                            disabled={isSuggesting}
                            className="p-1.5 rounded-lg hover:bg-gray-700 text-gray-400 hover:text-yellow-400 transition-colors"
                            title="AI Suggest Prompt based on Sketch"
                        >
                           {isSuggesting ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                        </button>
                        <span className="text-gray-600 text-xs px-1">|</span>
                        <span className="text-gray-500 text-xs px-1">
                            Gemini 2.5
                        </span>
                    </div>
                </div>
                {!isLiveMode ? (
                    <button
                        onClick={() => handleGenerate(true)}
                        disabled={isGenerating}
                        className="bg-gradient-to-r from-yellow-500 to-orange-600 hover:from-yellow-400 hover:to-orange-500 text-gray-900 font-semibold px-6 rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 shadow-lg shadow-orange-900/20"
                        title="Generate image from sketch and prompt"
                    >
                        {isGenerating ? <Loader2 size={20} className="animate-spin" /> : <Wand2 size={20} />}
                        <span>Generate</span>
                    </button>
                ) : (
                     <div className="flex items-center gap-2 text-yellow-500 px-4 font-medium animate-pulse select-none">
                        <Zap size={16} className="fill-current" />
                        <span className="hidden sm:inline">Live Generating...</span>
                     </div>
                )}
              </div>
           </div>
        </div>

        {/* Right: Generated Result & History */}
        <div className="w-1/3 min-w-[350px] bg-[#0f1115] flex flex-col border-l border-gray-800 hidden lg:flex">
             {/* Top: Current Output */}
             <div className="flex-none h-[60%] flex flex-col border-b border-gray-800">
                 <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                    <h2 className="text-sm font-medium text-gray-400 uppercase tracking-wider flex items-center gap-2">
                        <Wand2 size={14} /> Output
                    </h2>
                 </div>
                 <div className="flex-1 p-6 flex items-center justify-center relative bg-[#15161a]">
                    {generatedImage ? (
                        <div className="relative w-full h-full flex items-center justify-center group">
                            <div className="relative max-w-full max-h-full shadow-2xl rounded-lg overflow-hidden">
                                <img src={generatedImage} alt="Generated" className="max-w-full max-h-full object-contain" />
                                {/* Hover actions */}
                                <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4 backdrop-blur-sm">
                                    <button 
                                        onClick={() => handleEditOnCanvas(generatedImage)}
                                        className="p-3 bg-white/10 hover:bg-white/20 rounded-full text-white backdrop-blur border border-white/20 transition-all transform hover:scale-105"
                                        title="Edit on Canvas"
                                    >
                                        <Edit2 size={24} />
                                    </button>
                                    <button 
                                        onClick={() => handleDownload(generatedImage)}
                                        className="p-3 bg-white/10 hover:bg-white/20 rounded-full text-white backdrop-blur border border-white/20 transition-all transform hover:scale-105"
                                        title="Download Image"
                                    >
                                        <Download size={24} />
                                    </button>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="text-center text-gray-600">
                            <div className="w-20 h-20 mx-auto mb-4 rounded-full bg-gray-800/50 flex items-center justify-center border border-gray-800 border-dashed">
                                <Wand2 size={32} className="opacity-20" />
                            </div>
                            <p className="text-sm">Your generated artwork will appear here.</p>
                            <p className="text-xs mt-2 opacity-50">Draw on canvas and describe it</p>
                        </div>
                    )}
                    
                    {/* Loading Overlay (Only when NOT in live mode to avoid flickering) */}
                    {isGenerating && !isLiveMode && (
                        <div className="absolute inset-0 z-10 bg-black/40 backdrop-blur-[2px] flex items-center justify-center pointer-events-none">
                             <div className="bg-gray-900 px-6 py-3 rounded-full border border-gray-700 flex items-center gap-3 shadow-xl">
                                <Loader2 className="animate-spin text-yellow-500" size={20} />
                                <span className="text-sm font-medium text-gray-200">Creating...</span>
                             </div>
                        </div>
                    )}
                    
                    {error && (
                        <div className="absolute bottom-6 left-6 right-6 bg-red-500/10 border border-red-500/50 text-red-400 px-4 py-3 rounded-lg text-sm text-center animate-in fade-in slide-in-from-bottom-2">
                            {error}
                        </div>
                    )}
                 </div>
             </div>

             {/* Bottom: History */}
             <div className="flex-1 flex flex-col min-h-0 bg-[#0f1115]">
                 <div className="p-3 border-b border-gray-800 flex justify-between items-center bg-gray-900/30">
                     <h2 className="text-xs font-medium text-gray-500 uppercase tracking-wider flex items-center gap-2">
                        <History size={12} /> History
                     </h2>
                     {history.length > 0 && (
                         <button 
                            onClick={handleClearHistory} 
                            className="text-xs text-gray-600 hover:text-red-400 transition-colors p-1"
                            title="Clear History"
                         >
                             <Trash2 size={12} />
                         </button>
                     )}
                 </div>
                 <div className="flex-1 overflow-y-auto p-4">
                     {history.length === 0 ? (
                         <div className="h-full flex flex-col items-center justify-center text-gray-700 gap-2">
                             <History size={24} className="opacity-20" />
                             <span className="text-xs">No history yet</span>
                         </div>
                     ) : (
                         <div className="grid grid-cols-3 gap-2">
                             {history.map((item, idx) => (
                                 <button
                                    key={item.timestamp}
                                    onClick={() => setGeneratedImage(item.url)}
                                    className={`relative aspect-square rounded-lg overflow-hidden border-2 transition-all group ${generatedImage === item.url ? 'border-yellow-500 ring-2 ring-yellow-500/20' : 'border-transparent hover:border-gray-600'}`}
                                    title={`Select generated image from ${new Date(item.timestamp).toLocaleTimeString()}`}
                                 >
                                     <img src={item.url} alt="History thumbnail" className="w-full h-full object-cover" />
                                     {/* Hover Overlay for Actions on Thumbnail? Keep it simple: click to view */}
                                     <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors" />
                                 </button>
                             ))}
                         </div>
                     )}
                 </div>
             </div>
        </div>

        {/* Mobile Overlay replacement (minimal) */}
        <div className="lg:hidden absolute top-0 right-0 p-4 pointer-events-none">
             {/* In a real mobile view, we'd toggle between tabs. For this MVP, we focus on desktop layout primarily. */}
        </div>
      </main>
      
      {/* Instructions / Footer */}
      <footer className="h-8 bg-gray-950 border-t border-gray-800 flex items-center justify-between px-6 text-[10px] text-gray-600">
          <span>Powered by Gemini 2.5 Flash Image</span>
          <div className="flex gap-4">
              <span>1. Draw</span>
              <span>•</span>
              <span>2. Prompt or Edit</span>
              <span>•</span>
              <span>3. Generate</span>
              <span>•</span>
              <span>Zoom/Pan available</span>
          </div>
      </footer>
    </div>
  );
}

export default App;