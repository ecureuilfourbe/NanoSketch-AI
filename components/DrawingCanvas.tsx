import React, { useRef, useEffect, useState, useImperativeHandle, forwardRef } from 'react';
import { DrawingSettings, ToolType } from '../types';

interface DrawingCanvasProps {
  settings: DrawingSettings;
  onCanvasChange: () => void;
}

export interface DrawingCanvasRef {
  getCanvasData: () => string;
  reset: () => void;
  setImage: (src: string) => void;
  addTraceImage: (src: string) => void;
  undo: () => void;
  redo: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoom: () => void;
}

const DrawingCanvas = forwardRef<DrawingCanvasRef, DrawingCanvasProps>(({ settings, onCanvasChange }, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);

  // Shape drawing refs
  const startPos = useRef<{x: number, y: number} | null>(null);
  const snapshot = useRef<ImageData | null>(null);

  // Zoom and Pan State
  const [transform, setTransform] = useState({ x: 0, y: 0, scale: 1 });
  const [isPanning, setIsPanning] = useState(false);
  const lastMousePos = useRef<{ x: number, y: number } | null>(null);

  // History State
  const historyRef = useRef<string[]>([]);
  const [historyStep, setHistoryStep] = useState(-1);

  // Helper to save current state to history
  const saveHistory = () => {
    const canvas = canvasRef.current;
    if (!canvas || canvas.width === 0 || canvas.height === 0) return;

    try {
      // Use PNG for history to avoid compression artifacts during editing
      const dataUrl = canvas.toDataURL('image/png');
      
      // If we are in the middle of history (undone actions), discard the future
      const newHistory = historyRef.current.slice(0, historyStep + 1);
      newHistory.push(dataUrl);
      
      historyRef.current = newHistory;
      setHistoryStep(newHistory.length - 1);
    } catch (e) {
      console.error("Error saving history:", e);
    }
  };

  const loadHistoryState = (step: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // If step is valid
    if (step >= 0 && step < historyRef.current.length) {
        const img = new Image();
        img.onload = () => {
            // Clear and draw
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            onCanvasChange();
        };
        img.src = historyRef.current[step];
        setHistoryStep(step);
    }
  };

  const undo = () => {
    if (historyStep > 0) {
      loadHistoryState(historyStep - 1);
    }
  };

  const redo = () => {
    if (historyStep < historyRef.current.length - 1) {
      loadHistoryState(historyStep + 1);
    }
  };

  // Initialize canvas background
  const initCanvas = (shouldSave = true) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    // Ensure canvas has dimensions
    if (canvas.width === 0 || canvas.height === 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Fill white background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    if (shouldSave) {
        saveHistory();
        onCanvasChange();
    }
  };

  const drawImageOnCanvas = (img: HTMLImageElement, isTrace = false) => {
      const canvas = canvasRef.current;
      if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
              // Maintain aspect ratio, fit to canvas
              const scale = Math.min(canvas.width / img.width, canvas.height / img.height);
              const x = (canvas.width / 2) - (img.width / 2) * scale;
              const y = (canvas.height / 2) - (img.height / 2) * scale;
              
              if (isTrace) {
                  // For trace mode: Don't clear. Draw faintly.
                  ctx.save();
                  ctx.globalAlpha = 0.25; // 25% opacity for ghost/guide
                  ctx.drawImage(img, x, y, img.width * scale, img.height * scale);
                  ctx.restore();
              } else {
                  // Standard mode: Clear and fill white before drawing image
                  ctx.fillStyle = '#FFFFFF';
                  ctx.fillRect(0, 0, canvas.width, canvas.height);
                  ctx.drawImage(img, x, y, img.width * scale, img.height * scale);
              }
              
              onCanvasChange();
              saveHistory();
          }
      }
  };

  // Resize handling
  useEffect(() => {
    const handleResize = () => {
      const container = containerRef.current;
      const canvas = canvasRef.current;
      if (container && canvas) {
        const rect = container.getBoundingClientRect();
        
        // Skip if container is hidden or has no size
        if (rect.width === 0 || rect.height === 0) return;

        // Save current content only if source canvas has valid dimensions
        let tempCanvas: HTMLCanvasElement | null = null;
        if (canvas.width > 0 && canvas.height > 0) {
            try {
                tempCanvas = document.createElement('canvas');
                tempCanvas.width = canvas.width;
                tempCanvas.height = canvas.height;
                const tempCtx = tempCanvas.getContext('2d');
                tempCtx?.drawImage(canvas, 0, 0);
            } catch (e) {
                console.error("Error saving canvas content:", e);
            }
        }

        // Resize logic: we want pixel 1:1 with layout initially
        // But subsequent zooms handle visual size via CSS transform.
        // Here we reset the backing store resolution to match the new container size.
        canvas.width = rect.width;
        canvas.height = rect.height;

        // Restore content
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          
          if (tempCanvas && tempCanvas.width > 0 && tempCanvas.height > 0) {
             try {
                 ctx.drawImage(tempCanvas, 0, 0, rect.width, rect.height); 
             } catch (e) {
                 console.error("Error restoring canvas content:", e);
             }
          }
        }
      }
    };

    window.addEventListener('resize', handleResize);
    handleResize();

    requestAnimationFrame(() => {
        const canvas = canvasRef.current;
        if (canvas) {
            const ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.fillStyle = '#FFFFFF';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
            }
        }
        saveHistory(); 
    });

    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Zoom and Pan Handlers
  const handleWheel = (e: React.WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
          // Default browser zoom behavior
          return;
      }
      e.preventDefault();

      const zoomSensitivity = 0.001;
      const delta = -e.deltaY * zoomSensitivity;
      const newScale = Math.min(Math.max(0.1, transform.scale + delta), 5);
      
      // Simple zoom to center for now
      const container = containerRef.current;
      if(!container) return;
      const rect = container.getBoundingClientRect();
      const mouseX = e.clientX - rect.left; 
      const mouseY = e.clientY - rect.top;

      const newX = mouseX - ((mouseX - transform.x) / transform.scale) * newScale;
      const newY = mouseY - ((mouseY - transform.y) / transform.scale) * newScale;

      setTransform({
          x: newX,
          y: newY,
          scale: newScale
      });
  };

  const resetZoom = () => {
      setTransform({ x: 0, y: 0, scale: 1 });
  };

  const zoomIn = () => setTransform(p => ({ ...p, scale: Math.min(p.scale * 1.2, 5) }));
  const zoomOut = () => setTransform(p => ({ ...p, scale: Math.max(p.scale / 1.2, 0.1) }));

  useImperativeHandle(ref, () => ({
    getCanvasData: () => {
      return canvasRef.current?.toDataURL('image/jpeg', 0.8) || '';
    },
    reset: () => {
      initCanvas(true);
      resetZoom();
    },
    setImage: (src: string) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => drawImageOnCanvas(img, false);
        img.src = src;
    },
    addTraceImage: (src: string) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => drawImageOnCanvas(img, true); // True for trace mode
        img.src = src;
    },
    undo,
    redo,
    zoomIn,
    zoomOut,
    resetZoom
  }));

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    // Check for middle mouse button or spacebar for panning
    const isMouseEvent = !('touches' in e);
    if (isMouseEvent && ((e as React.MouseEvent).button === 1 || (e as React.MouseEvent).button === 2 || isSpacePressed.current)) {
       setIsPanning(true);
       lastMousePos.current = { 
           x: (e as React.MouseEvent).clientX, 
           y: (e as React.MouseEvent).clientY 
       };
       return;
    }
    
    // Drawing Logic
    setIsDrawing(true);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { x, y } = getCoordinates(e, canvas);
    
    // Store start position and snapshot for shapes
    startPos.current = { x, y };
    snapshot.current = ctx.getImageData(0, 0, canvas.width, canvas.height);

    ctx.beginPath();
    ctx.moveTo(x, y);
    
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = settings.brushSize;
    
    if (settings.tool === ToolType.ERASER) {
        ctx.strokeStyle = '#FFFFFF';
    } else {
        ctx.strokeStyle = settings.color;
        ctx.fillStyle = settings.fillColor;
    }
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    // Panning Logic
    if (isPanning && lastMousePos.current) {
        let clientX, clientY;
        if ('touches' in e) {
             // Basic touch pan support could go here
             return; 
        } else {
            clientX = (e as React.MouseEvent).clientX;
            clientY = (e as React.MouseEvent).clientY;
        }
        
        const dx = clientX - lastMousePos.current.x;
        const dy = clientY - lastMousePos.current.y;
        
        setTransform(prev => ({
            ...prev,
            x: prev.x + dx,
            y: prev.y + dy
        }));
        
        lastMousePos.current = { x: clientX, y: clientY };
        return;
    }

    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { x, y } = getCoordinates(e, canvas);

    if (settings.tool === ToolType.BRUSH || settings.tool === ToolType.ERASER) {
        ctx.lineTo(x, y);
        ctx.stroke();
    } else if (settings.tool === ToolType.RECTANGLE || settings.tool === ToolType.ELLIPSE) {
        if (!snapshot.current || !startPos.current) return;
        
        // Restore to snapshot to clear previous frames of the shape being drawn
        ctx.putImageData(snapshot.current, 0, 0);
        
        const startX = startPos.current.x;
        const startY = startPos.current.y;
        const width = x - startX;
        const height = y - startY;
        
        ctx.beginPath();
        
        if (settings.tool === ToolType.RECTANGLE) {
             if (settings.isFilled) {
                 ctx.fillRect(startX, startY, width, height);
             }
             ctx.strokeRect(startX, startY, width, height);
        } else if (settings.tool === ToolType.ELLIPSE) {
             const centerX = startX + width / 2;
             const centerY = startY + height / 2;
             const radiusX = Math.abs(width / 2);
             const radiusY = Math.abs(height / 2);
             
             ctx.ellipse(centerX, centerY, radiusX, radiusY, 0, 0, 2 * Math.PI);
             if (settings.isFilled) {
                 ctx.fill();
             }
             ctx.stroke();
        }
    }
  };

  const stopDrawing = () => {
    if (isPanning) {
        setIsPanning(false);
        lastMousePos.current = null;
        return;
    }
    if (isDrawing) {
      setIsDrawing(false);
      onCanvasChange(); 
      saveHistory();    
    }
  };

  const getCoordinates = (e: React.MouseEvent | React.TouchEvent, canvas: HTMLCanvasElement) => {
    const rect = canvas.getBoundingClientRect(); 
    // rect reflects the CURRENT transformed size and position on screen
    
    let clientX, clientY;
    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = (e as React.MouseEvent).clientX;
      clientY = (e as React.MouseEvent).clientY;
    }
    
    // Standard mapping:
    // (screenPos - rectLeft) * (nativeWidth / rectWidth)
    // This automatically accounts for scale and translate because rect is transformed.
    return {
      x: (clientX - rect.left) * (canvas.width / rect.width),
      y: (clientY - rect.top) * (canvas.height / rect.height)
    };
  };

  // Spacebar handling for Pan
  const isSpacePressed = useRef(false);
  useEffect(() => {
      const handleKeyDown = (e: KeyboardEvent) => {
          if (e.code === 'Space') {
              isSpacePressed.current = true;
              if (containerRef.current) containerRef.current.style.cursor = 'grab';
          }
      };
      const handleKeyUp = (e: KeyboardEvent) => {
          if (e.code === 'Space') {
              isSpacePressed.current = false;
              if (containerRef.current) containerRef.current.style.cursor = 'default';
              setIsPanning(false); // Stop panning if space is released
          }
      };
      window.addEventListener('keydown', handleKeyDown);
      window.addEventListener('keyup', handleKeyUp);
      return () => {
          window.removeEventListener('keydown', handleKeyDown);
          window.removeEventListener('keyup', handleKeyUp);
      }
  }, []);

  return (
    <div 
        className="relative w-full h-full bg-gray-800 rounded-lg overflow-hidden shadow-inner border border-gray-700 group" 
        ref={containerRef}
        onWheel={handleWheel}
    >
        {/* Helper Text overlay when empty */}
        <div className="absolute top-4 left-4 text-gray-500 pointer-events-none select-none text-sm opacity-50 z-0">
            Draw, Zoom (Scroll), Pan (Space+Drag)
        </div>

      <canvas
        ref={canvasRef}
        className={`w-full h-full touch-none origin-top-left ${isPanning ? 'cursor-grabbing' : 'cursor-crosshair'}`}
        style={{
            transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`
        }}
        onMouseDown={startDrawing}
        onMouseMove={draw}
        onMouseUp={stopDrawing}
        onMouseLeave={stopDrawing}
        onTouchStart={startDrawing}
        onTouchMove={draw}
        onTouchEnd={stopDrawing}
        onContextMenu={(e) => e.preventDefault()} // Prevent context menu for right click pan
      />
    </div>
  );
});

DrawingCanvas.displayName = 'DrawingCanvas';

export default DrawingCanvas;