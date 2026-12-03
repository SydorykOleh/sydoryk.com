import type { PDFDocument } from 'pdf-lib';
import type { PrintZone } from './catalog';
import type { SerializedConfiguratorState, SerializedZoneState } from './state';

export const PNG_STATE_KEYWORD = 'PacoConfigState';
export const PDF_STATE_PREFIX = 'PACO_STATE_V3:';

const PNG_SIG = [137, 80, 78, 71, 13, 10, 26, 10];

// Standard IEEE 802.3 CRC32 lookup table for PNG chunk checksums
const CRC_TABLE = (() => {
    const tbl = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) {
            c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        }
        tbl[n] = c >>> 0;
    }
    return tbl;
})();

function crc32(bytes: Uint8Array): number {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
        c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
}

export function utf8ToBase64(text: string): string {
    const bytes = new TextEncoder().encode(text);
    const chunkSize = 0x8000;
    let binary = '';
    for (let i = 0; i < bytes.length; i += chunkSize) {
        const slice = bytes.subarray(i, Math.min(bytes.length, i + chunkSize));
        binary += String.fromCharCode(...slice);
    }
    return btoa(binary);
}

export function base64ToUtf8(b64: string): string {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
}

export function dataUrlToUint8Array(dataUrl: string): Uint8Array {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return new Uint8Array(0);
    const b64 = dataUrl.slice(commaIdx + 1);
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

export function uint8ArrayToDataUrl(bytes: Uint8Array, mimeType = 'image/png'): string {
    const chunkSize = 0x8000;
    let binary = '';
    for (let i = 0; i < bytes.length; i += chunkSize) {
        const slice = bytes.subarray(i, Math.min(bytes.length, i + chunkSize));
        binary += String.fromCharCode(...slice);
    }
    return `data:${mimeType};base64,${btoa(binary)}`;
}

function isPngSignature(bytes: Uint8Array): boolean {
    if (bytes.length < 8) return false;
    for (let i = 0; i < 8; i++) {
        if (bytes[i] !== PNG_SIG[i]) return false;
    }
    return true;
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
    return (
        ((bytes[offset] << 24) |
            (bytes[offset + 1] << 16) |
            (bytes[offset + 2] << 8) |
            bytes[offset + 3]) >>>
        0
    );
}

function writeUint32BE(out: Uint8Array, offset: number, val: number): void {
    out[offset] = (val >>> 24) & 0xff;
    out[offset + 1] = (val >>> 16) & 0xff;
    out[offset + 2] = (val >>> 8) & 0xff;
    out[offset + 3] = val & 0xff;
}

/**
 * Injects a standard PNG tEXt chunk before IEND (replacing any existing tEXt chunk with the same keyword).
 */
export function injectPngTextChunk(
    pngBytes: Uint8Array,
    keyword: string,
    text: string
): Uint8Array {
    if (!isPngSignature(pngBytes)) return pngBytes;

    const kwBytes = new TextEncoder().encode(keyword);
    const txtBytes = new TextEncoder().encode(text);
    const dataLen = kwBytes.length + 1 + txtBytes.length;
    const typeAndData = new Uint8Array(4 + dataLen);
    typeAndData[0] = 0x74; // t
    typeAndData[1] = 0x45; // E
    typeAndData[2] = 0x58; // X
    typeAndData[3] = 0x74; // t
    typeAndData.set(kwBytes, 4);
    typeAndData[4 + kwBytes.length] = 0; // null separator
    typeAndData.set(txtBytes, 4 + kwBytes.length + 1);

    const textChunk = new Uint8Array(12 + dataLen);
    writeUint32BE(textChunk, 0, dataLen);
    textChunk.set(typeAndData, 4);
    writeUint32BE(textChunk, 8 + dataLen, crc32(typeAndData));

    const keptChunks: Uint8Array[] = [pngBytes.subarray(0, 8)];
    let offset = 8;
    let inserted = false;

    while (offset + 12 <= pngBytes.length) {
        const len = readUint32BE(pngBytes, offset);
        const totalChunkLen = 12 + len;
        if (offset + totalChunkLen > pngBytes.length) break;

        const typeStr = String.fromCharCode(
            pngBytes[offset + 4],
            pngBytes[offset + 5],
            pngBytes[offset + 6],
            pngBytes[offset + 7]
        );

        let skip = false;
        if (typeStr === 'tEXt') {
            const chunkData = pngBytes.subarray(offset + 8, offset + 8 + len);
            const nul = chunkData.indexOf(0);
            if (nul > 0) {
                const existingKw = new TextDecoder().decode(chunkData.subarray(0, nul));
                if (existingKw === keyword) skip = true;
            }
        }

        if (typeStr === 'IEND' && !inserted) {
            keptChunks.push(textChunk);
            inserted = true;
        }
        if (!skip) {
            keptChunks.push(pngBytes.subarray(offset, offset + totalChunkLen));
        }
        offset += totalChunkLen;
    }

    if (!inserted) {
        keptChunks.push(textChunk);
    }

    const totalSize = keptChunks.reduce((acc, c) => acc + c.length, 0);
    const out = new Uint8Array(totalSize);
    let writePos = 0;
    for (const part of keptChunks) {
        out.set(part, writePos);
        writePos += part.length;
    }
    return out;
}

export function extractPngTextChunk(pngBytes: Uint8Array, keyword: string): string | null {
    if (!isPngSignature(pngBytes)) return null;
    let offset = 8;
    while (offset + 12 <= pngBytes.length) {
        const len = readUint32BE(pngBytes, offset);
        const totalChunkLen = 12 + len;
        if (offset + totalChunkLen > pngBytes.length) break;

        const typeStr = String.fromCharCode(
            pngBytes[offset + 4],
            pngBytes[offset + 5],
            pngBytes[offset + 6],
            pngBytes[offset + 7]
        );
        if (typeStr === 'tEXt') {
            const chunkData = pngBytes.subarray(offset + 8, offset + 8 + len);
            const nul = chunkData.indexOf(0);
            if (nul > 0) {
                const kw = new TextDecoder().decode(chunkData.subarray(0, nul));
                if (kw === keyword) {
                    return new TextDecoder().decode(chunkData.subarray(nul + 1));
                }
            }
        }
        if (typeStr === 'IEND') break;
        offset += totalChunkLen;
    }
    return null;
}

export function embedStateInPngDataUrl(
    pngDataUrl: string,
    state: SerializedConfiguratorState
): string {
    if (!pngDataUrl || !pngDataUrl.startsWith('data:image/png')) return pngDataUrl;
    const rawBytes = dataUrlToUint8Array(pngDataUrl);
    if (rawBytes.length === 0) return pngDataUrl;
    const b64Payload = utf8ToBase64(JSON.stringify(state));
    const taggedBytes = injectPngTextChunk(rawBytes, PNG_STATE_KEYWORD, b64Payload);
    return uint8ArrayToDataUrl(taggedBytes, 'image/png');
}

export function embedStateInPdfDoc(
    pdfDoc: PDFDocument,
    state: SerializedConfiguratorState
): void {
    const encoded = utf8ToBase64(JSON.stringify(state));
    pdfDoc.setKeywords([`${PDF_STATE_PREFIX}${encoded}`]);
    pdfDoc.setSubject('Paco Verpakkingen Configurator State v3.0');
    pdfDoc.setProducer('Paco Verpakkingen Studio Configurator v3.0');
}

export async function extractStateFromPdfBytes(pdfBytes: Uint8Array): Promise<string | null> {
    try {
        const { PDFDocument } = await import('pdf-lib');
        const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
        const kw = pdfDoc.getKeywords() || '';
        const match = kw.match(/PACO_STATE_V3:([A-Za-z0-9+/=]+)/);
        if (!match) return null;
        return base64ToUtf8(match[1]);
    } catch {
        return null;
    }
}

export function extractStateFromPngBytes(pngBytes: Uint8Array): string | null {
    const raw = extractPngTextChunk(pngBytes, PNG_STATE_KEYWORD);
    if (!raw) return null;
    const trimmed = raw.trim();
    if (trimmed.startsWith('{')) return trimmed;
    try {
        return base64ToUtf8(trimmed);
    } catch {
        return null;
    }
}

export async function extractStateFromZipBytes(
    zipBytes: Uint8Array
): Promise<{ json: string; sourceType: 'pdf' | 'png' | 'json' } | null> {
    try {
        const { default: JSZip } = await import('jszip');
        const zip = await JSZip.loadAsync(zipBytes);
        const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir);

        // 1. Prefer DRUKPROEF-*.pdf (or any .pdf)
        const pdfNames = names
            .filter((n) => n.toLowerCase().endsWith('.pdf'))
            .sort((a, b) => {
                const aPref = a.toUpperCase().includes('DRUKPROEF') ? 0 : 1;
                const bPref = b.toUpperCase().includes('DRUKPROEF') ? 0 : 1;
                return aPref - bPref;
            });
        for (const name of pdfNames) {
            const bytes = await zip.files[name].async('uint8array');
            const json = await extractStateFromPdfBytes(bytes);
            if (json) return { json, sourceType: 'pdf' };
        }

        // 2. Fall back to embedded PNG tEXt chunk (3D-Preview-Outside.png / Inside.png)
        const pngNames = names.filter((n) => n.toLowerCase().endsWith('.png'));
        for (const name of pngNames) {
            const bytes = await zip.files[name].async('uint8array');
            const json = extractStateFromPngBytes(bytes);
            if (json) return { json, sourceType: 'png' };
        }

        // 3. Fall back to any .json file
        const jsonNames = names.filter((n) => n.toLowerCase().endsWith('.json'));
        for (const name of jsonNames) {
            const text = await zip.files[name].async('string');
            if (text.trim().startsWith('{')) return { json: text, sourceType: 'json' };
        }
    } catch {
        return null;
    }
    return null;
}

export async function extractStateFromFile(
    file: File
): Promise<{ json: string; sourceType: 'pdf' | 'png' | 'zip' | 'json' } | null> {
    const name = file.name.toLowerCase();
    const type = (file.type || '').toLowerCase();

    if (name.endsWith('.json') || type === 'application/json') {
        const text = await file.text();
        return text.trim().startsWith('{') ? { json: text, sourceType: 'json' } : null;
    }

    const bytes = new Uint8Array(await file.arrayBuffer());

    if (name.endsWith('.pdf') || type === 'application/pdf') {
        const json = await extractStateFromPdfBytes(bytes);
        return json ? { json, sourceType: 'pdf' } : null;
    }

    if (name.endsWith('.png') || type === 'image/png') {
        const json = extractStateFromPngBytes(bytes);
        return json ? { json, sourceType: 'png' } : null;
    }

    if (name.endsWith('.zip') || type.includes('zip')) {
        const res = await extractStateFromZipBytes(bytes);
        return res ? { json: res.json, sourceType: 'zip' } : null;
    }

    return null;
}

function bytesToBase64Url(bytes: Uint8Array): string {
    const chunkSize = 0x8000;
    let binary = '';
    for (let i = 0; i < bytes.length; i += chunkSize) {
        const slice = bytes.subarray(i, Math.min(bytes.length, i + chunkSize));
        binary += String.fromCharCode(...slice);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
    let b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4 !== 0) {
        b64 += '=';
    }
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

async function runTransformStream(
    stream: CompressionStream | DecompressionStream,
    bytes: Uint8Array
): Promise<Uint8Array> {
    const writer = stream.writable.getWriter();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const readPromise = new Response(stream.readable).arrayBuffer();
    await Promise.all([
        writer.write(copy).then(() => writer.close()),
        readPromise,
    ]);
    const buf = await readPromise;
    return new Uint8Array(buf);
}

function compactStateForUrl(state: SerializedConfiguratorState): SerializedConfiguratorState {
    const compactZone = (zone: SerializedZoneState): SerializedZoneState => {
        if (!zone.artwork) return { ...zone };
        const art = zone.artwork;
        return {
            ...zone,
            artwork: {
                isSample: art.isSample,
                ...(art.sampleId ? { sampleId: art.sampleId } : {}),
                ...(art.sampleZone ? { sampleZone: art.sampleZone } : {}),
                fileName: art.fileName,
                isRaster: art.isRaster,
                mimeType: art.mimeType,
                naturalWidth: art.naturalWidth,
                naturalHeight: art.naturalHeight,
                ...(art.pathCount !== undefined ? { pathCount: art.pathCount } : {}),
                // Omit dataUrl for built-in samples (resolved via sampleId); omit traceSource raster to keep URLs compact
                ...(!art.isSample && art.dataUrl ? { dataUrl: art.dataUrl } : {}),
            },
        };
    };

    const zones = {} as Record<PrintZone, SerializedZoneState>;
    for (const zId of ['outside_lid', 'inside_lid'] as PrintZone[]) {
        if (state.zones?.[zId]) {
            zones[zId] = compactZone(state.zones[zId]);
        }
    }

    return {
        ...state,
        zones,
    };
}

export async function encodeStateToUrlHash(
    state: SerializedConfiguratorState
): Promise<string> {
    const compact = compactStateForUrl(state);
    const json = JSON.stringify(compact);
    const utf8 = new TextEncoder().encode(json);

    if (typeof CompressionStream !== 'undefined') {
        try {
            const compressed = await runTransformStream(
                new CompressionStream('deflate-raw' as CompressionFormat),
                utf8
            );
            return `#proof=z.${bytesToBase64Url(compressed)}`;
        } catch {
            // Fall back to uncompressed URL-safe Base64 if deflate-raw is unsupported
        }
    }

    return `#proof=u.${bytesToBase64Url(utf8)}`;
}

export async function decodeStateFromUrlHash(
    hash: string
): Promise<SerializedConfiguratorState | null> {
    if (!hash) return null;
    const rawHash = hash.startsWith('#') ? hash.slice(1) : hash;
    let encoded = '';

    for (const part of rawHash.split('&')) {
        if (part.startsWith('proof=')) {
            encoded = part.slice(6).trim();
            break;
        }
    }
    if (!encoded && !rawHash.includes('=')) {
        encoded = rawHash.trim();
    }
    if (!encoded) return null;

    try {
        let jsonStr = '';
        if (encoded.startsWith('z.')) {
            if (typeof DecompressionStream === 'undefined') return null;
            const compressed = base64UrlToBytes(encoded.slice(2));
            const decompressed = await runTransformStream(
                new DecompressionStream('deflate-raw' as CompressionFormat),
                compressed
            );
            jsonStr = new TextDecoder().decode(decompressed);
        } else if (encoded.startsWith('u.')) {
            const bytes = base64UrlToBytes(encoded.slice(2));
            jsonStr = new TextDecoder().decode(bytes);
        } else {
            // Legacy/unprefixed base64url fallback (try deflate-raw first, then UTF-8 JSON)
            const bytes = base64UrlToBytes(encoded);
            const maybeUtf8 = new TextDecoder().decode(bytes);
            if (maybeUtf8.trim().startsWith('{')) {
                jsonStr = maybeUtf8;
            } else if (typeof DecompressionStream !== 'undefined') {
                const decompressed = await runTransformStream(
                    new DecompressionStream('deflate-raw' as CompressionFormat),
                    bytes
                );
                jsonStr = new TextDecoder().decode(decompressed);
            }
        }

        if (!jsonStr.trim().startsWith('{')) return null;
        const parsed = JSON.parse(jsonStr);
        if (
            !parsed ||
            typeof parsed !== 'object' ||
            !parsed.productRef ||
            !parsed.zones
        ) {
            return null;
        }
        return parsed as SerializedConfiguratorState;
    } catch {
        return null;
    }
}
