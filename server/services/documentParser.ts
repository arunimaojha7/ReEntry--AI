import mammoth from 'mammoth';
import { extractText, getDocumentProxy } from 'unpdf';

export interface ParsedCvDocument {
  filename: string;
  extractedText: string;
  pdfBase64?: string;
  mimeType: 'application/pdf' | 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' | 'text/plain';
}

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

function hasPdfMagicBytes(buffer: Buffer): boolean {
  return buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
}

function hasZipMagicBytes(buffer: Buffer): boolean {
  return (
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07) &&
    (buffer[3] === 0x04 || buffer[3] === 0x06 || buffer[3] === 0x08)
  );
}

export async function parseCvBuffer(
  buffer: Buffer,
  originalName: string,
  mimeType: string
): Promise<ParsedCvDocument> {
  if (!buffer || buffer.length === 0) {
    throw new Error('Uploaded file is empty.');
  }
  if (buffer.length > MAX_FILE_SIZE_BYTES) {
    throw new Error('File exceeds the 5 MB size limit.');
  }

  const safeName = originalName.replace(/[^\w.\-\s()]/g, '_').slice(0, 140) || 'uploaded_cv';
  const ext = safeName.toLowerCase().split('.').pop() ?? '';

  if (ext === 'pdf' || mimeType === 'application/pdf') {
    if (!hasPdfMagicBytes(buffer)) {
      throw new Error('Invalid PDF file signature. Please upload a valid PDF resume.');
    }

    let extractedText = '';
    try {
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      const result = await extractText(pdf, { mergePages: true });
      extractedText = (result.text ?? '').trim();
    } catch {
      extractedText = '';
    }

    return {
      filename: safeName,
      extractedText,
      // Provide PDF binary for Gemini multimodal reading if text layer is sparse/scanned
      pdfBase64: extractedText.length < 120 ? buffer.toString('base64') : undefined,
      mimeType: 'application/pdf',
    };
  }

  if (
    ext === 'docx' ||
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    if (!hasZipMagicBytes(buffer)) {
      throw new Error('Invalid DOCX file signature. Please upload a valid .docx Word document.');
    }

    const result = await mammoth.extractRawText({ buffer });
    const extractedText = (result.value ?? '').trim();
    if (extractedText.length < 30) {
      throw new Error('Could not read text from this DOCX file. Please ensure it contains readable text.');
    }

    return {
      filename: safeName,
      extractedText,
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    };
  }

  if (ext === 'txt' || mimeType === 'text/plain') {
    const extractedText = buffer.toString('utf8').trim();
    if (extractedText.length < 30) {
      throw new Error('Text resume is too short to analyze.');
    }
    return {
      filename: safeName,
      extractedText,
      mimeType: 'text/plain',
    };
  }

  throw new Error('Unsupported file format. Please upload a PDF, DOCX, or TXT CV.');
}
