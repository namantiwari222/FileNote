import express from 'express';
import multer from 'multer';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import WordExtractor from 'word-extractor';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);

const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
});

interface RepairReport {
  issues: string[];
  actions: string[];
  pages: number;
  originalSize: number;
  repairedSize: number;
}

async function withTempDir<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'filenote-'));
  try {
    return await fn(dir);
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

function sanitizePdfBytes(raw: Buffer): { cleaned: Buffer; issues: string[]; actions: string[] } {
  const issues: string[] = [];
  const actions: string[] = [];
  let buf = raw;

  const headerIdx = buf.indexOf('%PDF-');
  if (headerIdx === -1) {
    issues.push('Missing %PDF- header signature');
  } else if (headerIdx > 0) {
    issues.push(`Found ${headerIdx} stray leading bytes before %PDF- header`);
    actions.push('Stripped corrupted leading header bytes');
    buf = buf.subarray(headerIdx);
  }

  const tailWindow = buf.subarray(Math.max(0, buf.length - 1024)).toString('latin1');
  if (!tailWindow.includes('%%EOF')) {
    issues.push('Missing or truncated %%EOF trailer marker');
    actions.push('Appended missing %%EOF trailer');
    buf = Buffer.concat([buf, Buffer.from('\n%%EOF\n', 'latin1')]);
  }

  const fullLatin = buf.toString('latin1');
  if (!fullLatin.includes('xref') && !fullLatin.includes('/XRef')) {
    issues.push('Cross-reference (xref) table missing or unreadable');
  }
  if (!fullLatin.includes('startxref')) {
    issues.push('Missing startxref pointer');
  }

  return { cleaned: buf, issues, actions };
}

app.post('/api/repair-pdf', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No PDF file uploaded.' });
      return;
    }

    const raw = req.file.buffer;
    const { cleaned, issues, actions } = sanitizePdfBytes(raw);

    const result = await withTempDir(async (dir) => {
      const id = crypto.randomUUID();
      const inPath = path.join(dir, `${id}-in.pdf`);
      const outPath = path.join(dir, `${id}-out.pdf`);
      await fs.writeFile(inPath, cleaned);

      let repairedBuf: Buffer | null = null;
      let gsStderr = '';

      try {
        const gsRes = await execFileAsync(
          'gs',
          [
            '-q',
            '-dNOPAUSE',
            '-dBATCH',
            '-dSAFER',
            '-sDEVICE=pdfwrite',
            '-dPDFSETTINGS=/default',
            `-sOutputFile=${outPath}`,
            inPath,
          ],
          { timeout: 30000 }
        );
        gsStderr = String(gsRes.stderr || '');
        repairedBuf = await fs.readFile(outPath);
        actions.push('Rebuilt cross-reference table and object streams');
      } catch (err) {
        const e = err as { stderr?: string; message?: string };
        gsStderr = String(e.stderr || e.message || '');
      }

      if (!repairedBuf || repairedBuf.length < 64) {
        // Fallback tolerant load via pdf-lib
        try {
          const doc = await PDFDocument.load(cleaned, {
            ignoreEncryption: true,
            updateMetadata: false,
          });
          const saved = await doc.save();
          repairedBuf = Buffer.from(saved);
          actions.push('Recovered readable pages via structural object rebuild');
        } catch {
          throw new Error(
            'This PDF is too severely damaged to recover readable pages automatically.'
          );
        }
      }

      if (/xref|error|damaged|warning|recover/i.test(gsStderr) && issues.length === 0) {
        issues.push('Internal PDF stream or cross-reference inconsistency detected');
      }
      if (issues.length === 0) {
        issues.push('No fatal structural corruption detected');
        actions.push('Normalized PDF structure and verified object integrity');
      }

      let pages = 0;
      try {
        const verified = await PDFDocument.load(repairedBuf, { ignoreEncryption: true });
        pages = verified.getPageCount();
      } catch {
        pages = 0;
      }

      if (pages === 0) {
        throw new Error('No recoverable pages were found inside this PDF.');
      }

      const report: RepairReport = {
        issues,
        actions,
        pages,
        originalSize: raw.length,
        repairedSize: repairedBuf.length,
      };

      return { repairedBuf, report };
    });

    res.json({
      ok: true,
      fileBase64: result.repairedBuf.toString('base64'),
      report: result.report,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to repair PDF.';
    res.status(422).json({ error: msg });
  }
});

app.post('/api/protect-pdf', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No PDF file uploaded.' });
      return;
    }

    const userPassword = typeof req.body.userPassword === 'string' ? req.body.userPassword : '';
    const allowPrint = req.body.allowPrint !== 'false';
    const allowCopy = req.body.allowCopy !== 'false';

    if (!userPassword.trim()) {
      res.status(400).json({ error: 'Please enter a password to protect this PDF.' });
      return;
    }
    if (userPassword.length > 128) {
      res.status(400).json({ error: 'Password must be 128 characters or fewer.' });
      return;
    }

    // Standard PDF permissions bitmask (Revision 3 / 128-bit RC4)
    let permissions = -3904;
    if (allowPrint) permissions += 4 + 2048;
    if (allowCopy) permissions += 16 + 512;
    if (allowPrint && allowCopy) permissions = -4;

    const ownerPassword = crypto.randomBytes(16).toString('hex');

    const protectedBuf = await withTempDir(async (dir) => {
      const id = crypto.randomUUID();
      const inPath = path.join(dir, `${id}-in.pdf`);
      const outPath = path.join(dir, `${id}-enc.pdf`);
      await fs.writeFile(inPath, req.file!.buffer);

      await execFileAsync(
        'gs',
        [
          '-q',
          '-dNOPAUSE',
          '-dBATCH',
          '-dSAFER',
          '-sDEVICE=pdfwrite',
          '-dEncryptionR=3',
          '-dKeyLength=128',
          `-sOwnerPassword=${ownerPassword}`,
          `-sUserPassword=${userPassword}`,
          `-dPermissions=${permissions}`,
          `-sOutputFile=${outPath}`,
          inPath,
        ],
        { timeout: 30000 }
      );

      return fs.readFile(outPath);
    });

    res.json({
      ok: true,
      fileBase64: protectedBuf.toString('base64'),
      size: protectedBuf.length,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to encrypt PDF.';
    res.status(422).json({ error: msg });
  }
});

app.post('/api/unlock-pdf', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No PDF file uploaded.' });
      return;
    }

    const password = typeof req.body.password === 'string' ? req.body.password : '';
    if (!password) {
      res.status(400).json({ error: 'Please enter the PDF password.' });
      return;
    }

    const unlockedBuf = await withTempDir(async (dir) => {
      const id = crypto.randomUUID();
      const inPath = path.join(dir, `${id}-in.pdf`);
      const outPath = path.join(dir, `${id}-dec.pdf`);
      await fs.writeFile(inPath, req.file!.buffer);

      try {
        await execFileAsync(
          'gs',
          [
            '-q',
            '-dNOPAUSE',
            '-dBATCH',
            '-dSAFER',
            `-sPDFPassword=${password}`,
            '-sDEVICE=pdfwrite',
            `-sOutputFile=${outPath}`,
            inPath,
          ],
          { timeout: 30000 }
        );
      } catch {
        throw new Error('Incorrect password or unsupported encryption on this PDF.');
      }

      const outBuf = await fs.readFile(outPath);
      // Verify unlocked document opens cleanly without encryption
      await PDFDocument.load(outBuf);
      return outBuf;
    });

    res.json({
      ok: true,
      fileBase64: unlockedBuf.toString('base64'),
      size: unlockedBuf.length,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to unlock PDF.';
    const status = msg.toLowerCase().includes('incorrect password') ? 401 : 422;
    res.status(status).json({ error: msg });
  }
});

app.post('/api/doc-extract', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No Word file uploaded.' });
      return;
    }

    const extracted = await withTempDir(async (dir) => {
      const inPath = path.join(dir, `${crypto.randomUUID()}.doc`);
      await fs.writeFile(inPath, req.file!.buffer);
      const extractor = new WordExtractor();
      const doc = await extractor.extract(inPath);
      const body = doc.getBody() || '';
      const headers = doc.getHeaders() || '';
      const footers = doc.getFooters() || '';
      return {
        paragraphs: body
          .split(/\r?\n/)
          .map((line: string) => line.trimEnd())
          .filter((line: string, idx: number, arr: string[]) => line.length > 0 || (idx > 0 && arr[idx - 1].length > 0)),
        headers: headers.trim(),
        footers: footers.trim(),
      };
    });

    res.json({ ok: true, ...extracted });
  } catch {
    res.status(422).json({
      error: 'Could not parse this legacy .doc file. Try saving it as .docx if the file is corrupted.',
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FileNote server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
