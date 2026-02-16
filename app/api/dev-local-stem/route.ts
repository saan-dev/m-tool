import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const LOCAL_STEM_PATHS: Record<string, string> = {
  drums: '/Users/saandev/Downloads/DRUMS.wav',
  'outro-lead': '/Users/saandev/Downloads/OUTRO LEAD-1.wav'
};

const mimeFromPath = (filePath: string): string => {
  const ext = extname(filePath).toLowerCase();
  if (ext === '.wav') return 'audio/wav';
  if (ext === '.mp3') return 'audio/mpeg';
  if (ext === '.aiff' || ext === '.aif') return 'audio/aiff';
  return 'application/octet-stream';
};

export const runtime = 'nodejs';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id') || '';
  const filePath = LOCAL_STEM_PATHS[id];

  if (!filePath) {
    return Response.json({ error: 'Invalid demo stem id' }, { status: 400 });
  }

  try {
    const fileBytes = await readFile(filePath);
    const totalSize = fileBytes.length;
    const range = request.headers.get('range');

    if (range) {
      const match = /bytes=(\d*)-(\d*)/.exec(range);
      if (!match) {
        return new Response('Invalid range header', { status: 416 });
      }

      const start = match[1] ? Number.parseInt(match[1], 10) : 0;
      const end = match[2] ? Number.parseInt(match[2], 10) : totalSize - 1;

      if (
        Number.isNaN(start) ||
        Number.isNaN(end) ||
        start < 0 ||
        end < 0 ||
        start > end ||
        end >= totalSize
      ) {
        return new Response('Invalid range bounds', { status: 416 });
      }

      const chunk = fileBytes.subarray(start, end + 1);
      return new Response(chunk, {
        status: 206,
        headers: {
          'Content-Type': mimeFromPath(filePath),
          'Content-Length': String(chunk.length),
          'Content-Range': `bytes ${start}-${end}/${totalSize}`,
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'no-store'
        }
      });
    }

    return new Response(fileBytes, {
      status: 200,
      headers: {
        'Content-Type': mimeFromPath(filePath),
        'Content-Length': String(totalSize),
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-store'
      }
    });
  } catch {
    return Response.json({ error: 'Demo stem file not found on disk' }, { status: 404 });
  }
}
