export interface GenerationConfig {
  prompt: string;
  isLive: boolean;
}

export interface GeneratedImage {
  url: string;
  timestamp: number;
}

export enum ToolType {
  BRUSH = 'BRUSH',
  ERASER = 'ERASER',
  RECTANGLE = 'RECTANGLE',
  ELLIPSE = 'ELLIPSE',
}

export interface DrawingSettings {
  tool: ToolType;
  brushSize: number;
  color: string;
  fillColor: string;
  isFilled: boolean;
}