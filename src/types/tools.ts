export type ToolFamilyId = 'organize' | 'optimize' | 'convert' | 'edit' | 'secure';

export type ToolId =
  | 'merge-pdf'
  | 'split-pdf'
  | 'remove-pages'
  | 'rotate-pdf'
  | 'page-numbers'
  | 'watermark'
  | 'compress-pdf'
  | 'images-to-pdf'
  | 'pdf-to-jpg'
  | 'ocr-pdf'
  | 'repair-pdf'
  | 'word-to-pdf'
  | 'pdf-to-word'
  | 'crop-pdf'
  | 'protect-pdf'
  | 'unlock-pdf';

export interface ToolMeta {
  id: ToolId;
  family: ToolFamilyId;
  name: string;
  blurb: string;
  accept: string;
  multi: boolean;
  minFiles: number;
  kind: 'pdf' | 'img' | 'word';
  cta: string;
}

export interface LoadedFile {
  id: string;
  name: string;
  type: string;
  bytes: Uint8Array;
  pages: number;
}

export interface CropMargins {
  top: number; // percentage 0..45
  right: number; // percentage 0..45
  bottom: number; // percentage 0..45
  left: number; // percentage 0..45
}

export interface OutputArtifact {
  name: string;
  blob: Blob;
  label?: string;
}

export interface ToolRunResult {
  outputs: OutputArtifact[];
  note: string;
  extractedText?: string;
  diagnostics?: {
    issues: string[];
    actions: string[];
    pages: number;
    originalSize: number;
    repairedSize: number;
  };
}
