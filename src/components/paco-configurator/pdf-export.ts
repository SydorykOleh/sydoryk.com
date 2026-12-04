import * as fontkitNamespace from '@pdf-lib/fontkit';
import {
    PDFDocument,
    degrees,
    rgb,
    type PDFFont,
    type PDFImage,
    type PDFPage,
    type RGB,
} from 'pdf-lib';

const fontkit = ((fontkitNamespace as unknown as { default?: unknown }).default ??
    fontkitNamespace) as Parameters<PDFDocument['registerFontkit']>[0];
import type { ArtworkAsset } from './artwork-processor';
import { FOIL_PRESETS, PRINT_METHODS, type PrintZone } from './catalog';
import { dataUrlToUint8Array, embedStateInPdfDoc } from './embedded-state';
import type { ConfiguratorStore, ProofLayoutStyle } from './state';
import { buildExportFilenames } from './submission';

export type PdfDeliverableKind = 'drukproef' | 'opstand' | 'stempel';

export interface GeneratedPdfBundle {
    drukproefBytes: Uint8Array;
    opstandBytes: Uint8Array;
    stempelBytes: Uint8Array | null;
    filenames: {
        drukproef: string;
        opstand: string;
        stempel: string | null;
    };
}

interface LoadedPdfAssets {
    regularFontBytes: Uint8Array;
    semiBoldFontBytes: Uint8Array;
    boldFontBytes: Uint8Array;
    logoPngBytes: Uint8Array;
}

let cachedAssetsPromise: Promise<LoadedPdfAssets> | null = null;

async function fetchBinary(url: string): Promise<Uint8Array> {
    const res = await fetch(url);
    if (!res.ok) {
        throw new Error(`Failed to fetch PDF asset: ${url} (${res.status})`);
    }
    return new Uint8Array(await res.arrayBuffer());
}

function loadPdfStaticAssets(): Promise<LoadedPdfAssets> {
    if (!cachedAssetsPromise) {
        cachedAssetsPromise = Promise.all([
            fetchBinary('/fonts/paco/Nunito-Regular.ttf'),
            fetchBinary('/fonts/paco/Nunito-SemiBold.ttf'),
            fetchBinary('/fonts/paco/Nunito-Bold.ttf'),
            fetchBinary('/images/paco/paco-logo.png'),
        ]).then(([regularFontBytes, semiBoldFontBytes, boldFontBytes, logoPngBytes]) => ({
            regularFontBytes,
            semiBoldFontBytes,
            boldFontBytes,
            logoPngBytes,
        }));
    }
    return cachedAssetsPromise;
}

function hexToRgbTuple(hex: string): { r: number; g: number; b: number } {
    const clean = hex.replace('#', '');
    const full =
        clean.length === 3
            ? clean
                  .split('')
                  .map((c) => c + c)
                  .join('')
            : clean;
    const n = parseInt(full, 16);
    return {
        r: (n >> 16) & 255,
        g: (n >> 8) & 255,
        b: n & 255,
    };
}

function hexToPdfRgb(hex: string): RGB {
    const { r, g, b } = hexToRgbTuple(hex);
    return rgb(r / 255, g / 255, b / 255);
}

function adjustHexColor(hex: string, delta: number): string {
    const { r, g, b } = hexToRgbTuple(hex);
    const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
    return `rgb(${clamp(r + delta)}, ${clamp(g + delta)}, ${clamp(b + delta)})`;
}

function renderArtworkForPdf(
    store: ConfiguratorStore,
    zoneId: PrintZone,
    artwork: ArtworkAsset,
    substrateHex: string,
    mode: 'proof' | 'stempel'
): Uint8Array {
    const maxDim = 2048;
    const aspect = Math.max(0.05, artwork.aspectRatio);
    const tw = aspect >= 1 ? maxDim : Math.max(128, Math.round(maxDim * aspect));
    const th = aspect >= 1 ? Math.max(128, Math.round(maxDim / aspect)) : maxDim;

    const canvas = document.createElement('canvas');
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext('2d');
    if (!ctx) return new Uint8Array(0);

    const maskSource: CanvasImageSource = !artwork.isRaster ? artwork.image : artwork.maskCanvas;

    if (mode === 'stempel') {
        ctx.drawImage(maskSource, 0, 0, tw, th);
        ctx.globalCompositeOperation = 'source-in';
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, tw, th);
        return dataUrlToUint8Array(canvas.toDataURL('image/png'));
    }

    const zone = store.getZoneDesign(zoneId);
    const method = zone.printMethod;
    if (method === 'digitale_druk') {
        ctx.save();
        ctx.filter = 'saturate(0.84) contrast(0.94)';
        ctx.drawImage(artwork.image, 0, 0, tw, th);
        ctx.restore();
    } else if (method === 'zeefdruk' && zone.zeefdrukKeepOriginal) {
        ctx.drawImage(artwork.image, 0, 0, tw, th);
    } else if (method === 'foliedruk' || method === 'zeefdruk') {
        ctx.drawImage(maskSource, 0, 0, tw, th);
        ctx.globalCompositeOperation = 'source-in';
        if (method === 'foliedruk') {
            const foil = FOIL_PRESETS[zone.foilPrimary];
            if (foil.type === 'solid') {
                ctx.fillStyle = foil.flatHex;
            } else {
                const rad = (foil.angleDeg * Math.PI) / 180;
                const cx = tw / 2;
                const cy = th / 2;
                const len = Math.hypot(tw, th) * 0.55;
                const grad = ctx.createLinearGradient(
                    cx - Math.cos(rad) * len,
                    cy - Math.sin(rad) * len,
                    cx + Math.cos(rad) * len,
                    cy + Math.sin(rad) * len
                );
                for (const s of foil.stops) {
                    grad.addColorStop(s.pos / 100, s.color);
                }
                ctx.fillStyle = grad;
            }
        } else {
            ctx.fillStyle = zone.zeefdrukCustomHex || '#FFFFFF';
        }
        ctx.fillRect(0, 0, tw, th);
    } else {
        // Diepdruk (Blind Deboss)
        const { r, g, b } = hexToRgbTuple(substrateHex);
        const isDark = 0.299 * r + 0.587 * g + 0.114 * b < 90;
        const recess = isDark ? adjustHexColor(substrateHex, -13) : adjustHexColor(substrateHex, -26);
        const hi = isDark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.55)';
        const sh = isDark ? 'rgba(0,0,0,0.65)' : 'rgba(0,0,0,0.28)';

        const paintMask = (fill: string) => {
            const c = document.createElement('canvas');
            c.width = tw;
            c.height = th;
            const cctx = c.getContext('2d');
            if (!cctx) return c;
            cctx.drawImage(maskSource, 0, 0, tw, th);
            cctx.globalCompositeOperation = 'source-in';
            cctx.fillStyle = fill;
            cctx.fillRect(0, 0, tw, th);
            return c;
        };
        const off = Math.max(2, tw * 0.0022);
        ctx.drawImage(paintMask(hi), 0, off, tw, th);
        ctx.drawImage(paintMask(sh), 0, -off * 0.85, tw, th);
        ctx.drawImage(paintMask(recess), 0, 0, tw, th);
    }

    return dataUrlToUint8Array(canvas.toDataURL('image/png'));
}

interface TextRun {
    text: string;
    bold?: boolean;
    color?: RGB;
}

interface LayoutToken {
    text: string;
    font: PDFFont;
    color: RGB;
    width: number;
    isSpace: boolean;
}

interface LayoutWordGroup {
    tokens: LayoutToken[];
    width: number;
    isSpace: boolean;
}

function layoutParagraphLines(
    runs: TextRun[],
    maxWidth: number,
    fontSize: number,
    regularFont: PDFFont,
    boldFont: PDFFont,
    defaultColor: RGB
): LayoutWordGroup[][] {
    const tokens: LayoutToken[] = [];
    for (const run of runs) {
        const font = run.bold ? boldFont : regularFont;
        const color = run.color ?? defaultColor;
        const parts = run.text.split(/( +)/);
        for (const p of parts) {
            if (!p) continue;
            tokens.push({
                text: p,
                font,
                color,
                width: font.widthOfTextAtSize(p, fontSize),
                isSpace: /^ +$/.test(p),
            });
        }
    }

    const groups: LayoutWordGroup[] = [];
    let currentWord: LayoutToken[] = [];
    let currentWidth = 0;

    const flushWord = () => {
        if (currentWord.length > 0) {
            groups.push({ tokens: currentWord, width: currentWidth, isSpace: false });
            currentWord = [];
            currentWidth = 0;
        }
    };

    for (const tok of tokens) {
        if (tok.isSpace) {
            flushWord();
            groups.push({ tokens: [tok], width: tok.width, isSpace: true });
        } else {
            currentWord.push(tok);
            currentWidth += tok.width;
        }
    }
    flushWord();

    const lines: LayoutWordGroup[][] = [];
    let line: LayoutWordGroup[] = [];
    let lineW = 0;

    for (const grp of groups) {
        if (grp.isSpace && line.length === 0) continue;
        if (lineW + grp.width > maxWidth && line.length > 0 && !grp.isSpace) {
            while (line.length > 0 && line[line.length - 1].isSpace) {
                line.pop();
            }
            lines.push(line);
            line = [grp];
            lineW = grp.width;
        } else {
            line.push(grp);
            lineW += grp.width;
        }
    }
    if (line.length > 0) {
        while (line.length > 0 && line[line.length - 1].isSpace) {
            line.pop();
        }
        if (line.length > 0) lines.push(line);
    }

    return lines;
}

function drawLayoutLines(
    page: PDFPage,
    lines: LayoutWordGroup[][],
    xStart: number,
    yTopBaseline: number,
    fontSize: number,
    lineHeight: number
): number {
    let y = yTopBaseline;
    for (const ln of lines) {
        let x = xStart;
        for (const grp of ln) {
            for (const tok of grp.tokens) {
                page.drawText(tok.text, {
                    x,
                    y,
                    size: fontSize,
                    font: tok.font,
                    color: tok.color,
                });
                x += tok.width;
            }
        }
        y -= lineHeight;
    }
    return y;
}

function drawTextRight(
    page: PDFPage,
    text: string,
    xRight: number,
    y: number,
    size: number,
    font: PDFFont,
    color: RGB
): void {
    const w = font.widthOfTextAtSize(text, size);
    page.drawText(text, { x: xRight - w, y, size, font, color });
}

function drawTextCentered(
    page: PDFPage,
    text: string,
    xCenter: number,
    y: number,
    size: number,
    font: PDFFont,
    color: RGB
): void {
    const w = font.widthOfTextAtSize(text, size);
    page.drawText(text, { x: xCenter - w / 2, y, size, font, color });
}

function drawCenteredLabelPill(
    page: PDFPage,
    text: string,
    xCenter: number,
    yCenter: number,
    size: number,
    font: PDFFont,
    color: RGB,
    bgColor: RGB
): void {
    const tw = font.widthOfTextAtSize(text, size);
    const padX = 3.5;
    const pillH = size + 3;
    page.drawRectangle({
        x: xCenter - tw / 2 - padX,
        y: yCenter - pillH / 2 + 0.5,
        width: tw + padX * 2,
        height: pillH,
        color: bgColor,
    });
    page.drawText(text, {
        x: xCenter - tw / 2,
        y: yCenter - size * 0.34,
        size,
        font,
        color,
    });
}

function drawRotatedCenteredLabelPill(
    page: PDFPage,
    text: string,
    xCenter: number,
    yCenter: number,
    size: number,
    font: PDFFont,
    color: RGB,
    bgColor: RGB
): void {
    const tw = font.widthOfTextAtSize(text, size);
    const padY = 3.5;
    const pillW = size + 4;
    page.drawRectangle({
        x: xCenter - pillW / 2,
        y: yCenter - tw / 2 - padY,
        width: pillW,
        height: tw + padY * 2,
        color: bgColor,
    });
    page.drawText(text, {
        x: xCenter + size * 0.34,
        y: yCenter - tw / 2,
        size,
        font,
        color,
        rotate: degrees(90),
    });
}

function drawBoxZoneVector(
    page: PDFPage,
    opts: {
        store: ConfiguratorStore;
        zoneId: PrintZone;
        boxRect: { x: number; y: number; w: number; h: number }; // PDF Y-up coordinates
        ptPerMm: number;
        mode: PdfDeliverableKind;
        artImg: PDFImage | null;
        viewLabel: string;
        regularFont: PDFFont;
        semiBoldFont: PDFFont;
        boldFont: PDFFont;
        accentColor: RGB;
    }
): void {
    const {
        store,
        zoneId,
        boxRect,
        ptPerMm,
        mode,
        artImg,
        viewLabel,
        semiBoldFont,
        boldFont,
    } = opts;
    const product = store.product;
    const zone = store.getZoneDesign(zoneId);
    const preflight = store.getPreflightForZone(zoneId);
    const methodSpec = PRINT_METHODS[zone.printMethod];
    const isOutside = zoneId === 'outside_lid';
    const isStempel = mode === 'stempel';
    const isOpstand = mode === 'opstand';

    const lidW = product.widthMm * ptPerMm;
    const lidH = product.depthMm * ptPerMm;
    const flapH = product.flapDropMm * ptPerMm;
    const totalH = lidH + flapH;

    // Reserve space for dimension lines
    const dimTopReserve = isOutside ? 22 : 16;
    const dimBottomReserve = isOutside ? 16 : 22;
    const dimRightReserve = 34;
    const labelHeight = 11;
    const labelGap = 8; // Tight clean spacing between OUTSIDE/INSIDE label and box drawing

    const availW = Math.max(40, boxRect.w - dimRightReserve - 10);
    const availH = Math.max(
        40,
        boxRect.h - labelHeight - labelGap - dimTopReserve - dimBottomReserve
    );

    const centerX = boxRect.x + (boxRect.w - dimRightReserve) / 2;
    const lidX = centerX - lidW / 2;
    const areaCenterY =
        boxRect.y + dimBottomReserve + availH / 2;
    const stackBottomY = areaCenterY - totalH / 2;
    const stackTopY = stackBottomY + totalH;

    // Note: PDF Y goes UP!
    // Outside lid: Lid is on TOP, Flap folds BELOW lid.
    // Inside lid: Flap is on TOP, Lid is BELOW flap.
    const lidY = isOutside ? stackBottomY + flapH : stackBottomY;
    const flapY = isOutside ? stackBottomY : stackBottomY + lidH;

    // Tight label directly above the drawing (above top dim bar when present)
    const labelY = stackTopY + dimTopReserve + labelGap - 2;
    drawTextCentered(
        page,
        viewLabel,
        lidX + lidW / 2,
        Math.min(boxRect.y + boxRect.h - 10, labelY),
        9.5,
        boldFont,
        rgb(0.09, 0.09, 0.11)
    );

    const WHITE = rgb(1, 1, 1);
    const RED = rgb(0.929, 0.11, 0.141);
    const SLATE = rgb(0.32, 0.32, 0.36);

    if (isStempel) {
        // Subtle dashed box reference outline for spatial context
        page.drawRectangle({
            x: lidX,
            y: lidY,
            width: lidW,
            height: lidH,
            borderColor: rgb(0.82, 0.84, 0.88),
            borderWidth: 0.6,
            borderDashArray: [3, 3],
        });
        page.drawRectangle({
            x: lidX,
            y: flapY,
            width: lidW,
            height: flapH,
            borderColor: rgb(0.88, 0.89, 0.92),
            borderWidth: 0.5,
            borderDashArray: [2, 3],
        });
    } else {
        const substrateHex = product.surfaceHex2d ?? (isOutside ? product.surfaceHex : product.interiorHex);
        const fillRgb = isOpstand
            ? product.isDarkSubstrate
                ? rgb(0.98, 0.98, 0.985)
                : hexToPdfRgb(substrateHex)
            : hexToPdfRgb(substrateHex);
        const borderCol = isOpstand
            ? rgb(0.25, 0.28, 0.32)
            : product.isDarkSubstrate
              ? rgb(0.32, 0.32, 0.36)
              : rgb(0.54, 0.52, 0.48);

        // Flap rectangle
        page.drawRectangle({
            x: lidX,
            y: flapY,
            width: lidW,
            height: flapH,
            color: fillRgb,
            borderColor: borderCol,
            borderWidth: 0.75,
        });

        const flapTextCol =
            !isOpstand && product.isDarkSubstrate
                ? rgb(0.75, 0.77, 0.82)
                : rgb(0.42, 0.43, 0.47);
        drawTextCentered(
            page,
            'MAGNEETKLEP / MAGNETIC FLAP',
            lidX + lidW / 2,
            flapY + flapH / 2 - 2.5,
            6.5,
            semiBoldFont,
            flapTextCol
        );

        // Lid rectangle
        page.drawRectangle({
            x: lidX,
            y: lidY,
            width: lidW,
            height: lidH,
            color: fillRgb,
            borderColor: borderCol,
            borderWidth: 0.95,
        });

        // Dashed crease line
        const creaseY = isOutside ? lidY : lidY + lidH;
        page.drawLine({
            start: { x: lidX, y: creaseY },
            end: { x: lidX + lidW, y: creaseY },
            color:
                !isOpstand && product.isDarkSubstrate
                    ? rgb(0.75, 0.75, 0.8)
                    : rgb(0.4, 0.4, 0.44),
            thickness: 0.75,
            dashArray: [4, 3],
        });

        // Safe margin dashed guide
        const safePt = methodSpec.safeMarginMm * ptPerMm;
        const safeBroken = preflight ? !preflight.metrics.isSafeMarginOk : false;
        const safeCol = safeBroken
            ? RED
            : !isOpstand && product.isDarkSubstrate
              ? rgb(0.51, 0.78, 1.0)
              : rgb(0.19, 0.51, 0.78);
        page.drawRectangle({
            x: lidX + safePt,
            y: lidY + safePt,
            width: Math.max(2, lidW - safePt * 2),
            height: Math.max(2, lidH - safePt * 2),
            borderColor: safeCol,
            borderWidth: safeBroken ? 0.9 : 0.65,
            borderDashArray: [3, 3],
        });
        page.drawText(`SAFE ${methodSpec.safeMarginMm} mm`, {
            x: lidX + safePt + 3,
            y: lidY + lidH - safePt - 7.5,
            size: 6,
            font: semiBoldFont,
            color: safeCol,
        });
    }

    // Draw Artwork (rotated cleanly around center; note canvas Y-down offsetYMm maps to PDF -offsetYMm)
    const artwork = zone.enabled ? zone.artwork : null;
    if (artwork && artImg) {
        const artWpt = zone.artworkWidthMm * ptPerMm;
        const artHpt = (zone.artworkWidthMm / Math.max(0.05, artwork.aspectRatio)) * ptPerMm;
        const cx = lidX + lidW / 2 + zone.offsetXMm * ptPerMm;
        const cy = lidY + lidH / 2 - zone.offsetYMm * ptPerMm;

        const rotDeg = zone.rotationDeg || 0;
        const theta = (-rotDeg * Math.PI) / 180;
        const drawX = cx + (-artWpt / 2) * Math.cos(theta) - (-artHpt / 2) * Math.sin(theta);
        const drawY = cy + (-artWpt / 2) * Math.sin(theta) + (-artHpt / 2) * Math.cos(theta);

        page.drawImage(artImg, {
            x: drawX,
            y: drawY,
            width: artWpt,
            height: artHpt,
            rotate: degrees(-rotDeg),
        });

        // Red Opstand / Stempel outer dimension & margin callouts
        if (preflight) {
            const m = preflight.metrics;
            const rotWpt = m.rotatedWidthMm * ptPerMm;
            const rotHpt = m.rotatedHeightMm * ptPerMm;
            const boxLeft = cx - rotWpt / 2;
            const boxRight = cx + rotWpt / 2;
            const boxBottom = cy - rotHpt / 2;
            const boxTop = cy + rotHpt / 2;

            const drawRedHorizSeg = (x1: number, x2: number, y: number, lbl: string) => {
                if (x2 - x1 < 4) return;
                page.drawLine({ start: { x: x1, y }, end: { x: x2, y }, color: RED, thickness: 0.7 });
                page.drawLine({
                    start: { x: x1, y: y - 2.5 },
                    end: { x: x1, y: y + 2.5 },
                    color: RED,
                    thickness: 0.7,
                });
                page.drawLine({
                    start: { x: x2, y: y - 2.5 },
                    end: { x: x2, y: y + 2.5 },
                    color: RED,
                    thickness: 0.7,
                });
                drawCenteredLabelPill(
                    page,
                    lbl,
                    (x1 + x2) / 2,
                    y,
                    6.8,
                    boldFont,
                    RED,
                    rgb(1, 1, 1)
                );
            };

            const drawRedVertSeg = (x: number, y1: number, y2: number, lbl: string) => {
                if (y2 - y1 < 4) return;
                page.drawLine({ start: { x, y: y1 }, end: { x, y: y2 }, color: RED, thickness: 0.7 });
                page.drawLine({
                    start: { x: x - 2.5, y: y1 },
                    end: { x: x + 2.5, y: y1 },
                    color: RED,
                    thickness: 0.7,
                });
                page.drawLine({
                    start: { x: x - 2.5, y: y2 },
                    end: { x: x + 2.5, y: y2 },
                    color: RED,
                    thickness: 0.7,
                });
                drawCenteredLabelPill(
                    page,
                    lbl,
                    x,
                    (y1 + y2) / 2,
                    6.8,
                    boldFont,
                    RED,
                    rgb(1, 1, 1)
                );
            };

            if (!isStempel) {
                // 4 internal lid edge margins
                drawRedHorizSeg(lidX, boxLeft, cy, `${m.leftMarginMm.toFixed(1)}`);
                drawRedHorizSeg(boxRight, lidX + lidW, cy, `${m.rightMarginMm.toFixed(1)}`);
                drawRedVertSeg(cx, boxTop, lidY + lidH, `${m.topMarginMm.toFixed(1)}`);
                drawRedVertSeg(cx, lidY, boxBottom, `${m.bottomMarginMm.toFixed(1)}`);
            }

            // Outer red Artwork W mm bar (away from magnetic flap)
            const dimY = isOutside ? lidY + lidH + 12 : lidY - 12;
            const anchorY = isOutside ? boxTop : boxBottom;
            const tickEndY = isOutside ? dimY + 3 : dimY - 3;

            page.drawLine({
                start: { x: boxLeft, y: anchorY },
                end: { x: boxLeft, y: tickEndY },
                color: RED,
                thickness: 0.75,
            });
            page.drawLine({
                start: { x: boxRight, y: anchorY },
                end: { x: boxRight, y: tickEndY },
                color: RED,
                thickness: 0.75,
            });
            page.drawLine({
                start: { x: boxLeft, y: dimY },
                end: { x: boxRight, y: dimY },
                color: RED,
                thickness: 0.75,
            });
            drawCenteredLabelPill(
                page,
                `${m.rotatedWidthMm.toFixed(1)} mm`,
                cx,
                dimY,
                7.2,
                boldFont,
                RED,
                WHITE
            );

            // Right-side Artwork H mm bar
            const dimX = lidX + lidW + 13;
            page.drawLine({
                start: { x: boxRight, y: boxBottom },
                end: { x: dimX + 3, y: boxBottom },
                color: RED,
                thickness: 0.75,
            });
            page.drawLine({
                start: { x: boxRight, y: boxTop },
                end: { x: dimX + 3, y: boxTop },
                color: RED,
                thickness: 0.75,
            });
            page.drawLine({
                start: { x: dimX, y: boxBottom },
                end: { x: dimX, y: boxTop },
                color: RED,
                thickness: 0.75,
            });
            drawRotatedCenteredLabelPill(
                page,
                `${m.rotatedHeightMm.toFixed(1)} mm`,
                dimX + 7,
                cy,
                7.2,
                boldFont,
                RED,
                WHITE
            );
        }
    }

    // Outer box width mm bar (skip on pure stempel if desired, or keep subtle)
    if (!isStempel) {
        const boxDimY = isOutside ? flapY - 11 : flapY + flapH + 11;
        page.drawLine({
            start: { x: lidX, y: boxDimY - 3 },
            end: { x: lidX, y: boxDimY + 3 },
            color: SLATE,
            thickness: 0.65,
        });
        page.drawLine({
            start: { x: lidX + lidW, y: boxDimY - 3 },
            end: { x: lidX + lidW, y: boxDimY + 3 },
            color: SLATE,
            thickness: 0.65,
        });
        page.drawLine({
            start: { x: lidX, y: boxDimY },
            end: { x: lidX + lidW, y: boxDimY },
            color: SLATE,
            thickness: 0.65,
        });
        drawCenteredLabelPill(
            page,
            `${product.widthMm} mm`,
            lidX + lidW / 2,
            boxDimY,
            7.2,
            semiBoldFont,
            SLATE,
            WHITE
        );
    }

    void availW;
    void availH;
}

function formatTodayNl(): string {
    const d = new Date();
    return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
}

function drawProofHeader(
    page: PDFPage,
    opts: {
        pageW: number;
        pageH: number;
        pad: number;
        titleRight: string;
        subtitleExtra?: string;
        version: number;
        proofStyle: ProofLayoutStyle;
        logoImg: PDFImage;
        regularFont: PDFFont;
        semiBoldFont: PDFFont;
        boldFont: PDFFont;
    }
): number {
    const {
        pageW,
        pageH,
        pad,
        titleRight,
        subtitleExtra,
        version,
        proofStyle,
        logoImg,
        regularFont,
        semiBoldFont,
        boldFont,
    } = opts;
    const dateStr = formatTodayNl();
    const ink = rgb(0.06, 0.09, 0.16);
    const muted = rgb(0.34, 0.36, 0.42);
    const pacoBlue = rgb(0.192, 0.506, 0.776); // #3181c6

    // Top-left Paco logo (NO "ZONES:" text below logo!)
    const logoAspect = logoImg.width / Math.max(1, logoImg.height);
    const logoH = proofStyle === 'editorial' ? 22 : 24;
    const logoW = Math.min(pageW * 0.32, logoH * logoAspect);
    const finalLogoH = logoW / logoAspect;
    const topY = pageH - pad;

    page.drawImage(logoImg, {
        x: pad,
        y: topY - finalLogoH - 2,
        width: logoW,
        height: finalLogoH,
    });

    if (proofStyle === 'editorial') {
        drawTextRight(page, titleRight, pageW - pad, topY - 11, 13.5, boldFont, ink);
        drawTextRight(
            page,
            `VERSIE ${version} / VERSION ${version}  ·  ${dateStr}`,
            pageW - pad,
            topY - 24,
            8.2,
            semiBoldFont,
            muted
        );
        if (subtitleExtra) {
            drawTextRight(page, subtitleExtra, pageW - pad, topY - 34, 7.5, regularFont, muted);
        }
        const divY = topY - (subtitleExtra ? 43 : 36);
        page.drawLine({
            start: { x: pad, y: divY },
            end: { x: pageW - pad, y: divY },
            color: ink,
            thickness: 1.4,
        });
        page.drawLine({
            start: { x: pad, y: divY - 2.5 },
            end: { x: pageW - pad, y: divY - 2.5 },
            color: rgb(0.82, 0.84, 0.87),
            thickness: 0.5,
        });
        return divY - 10;
    }

    if (proofStyle === 'modern') {
        drawTextRight(page, titleRight, pageW - pad, topY - 10, 12.5, boldFont, ink);
        drawTextRight(
            page,
            `${dateStr}  ·  VERSIE ${version} / VERSION ${version}`,
            pageW - pad,
            topY - 23,
            8.2,
            semiBoldFont,
            pacoBlue
        );
        if (subtitleExtra) {
            drawTextRight(page, subtitleExtra, pageW - pad, topY - 33, 7.5, regularFont, muted);
        }
        const divY = topY - (subtitleExtra ? 42 : 35);
        page.drawLine({
            start: { x: pad, y: divY },
            end: { x: pageW - pad, y: divY },
            color: pacoBlue,
            thickness: 1.2,
        });
        return divY - 10;
    }

    // Classic (Paco Official)
    drawTextRight(page, titleRight, pageW - pad, topY - 11, 13, boldFont, ink);
    drawTextRight(page, dateStr, pageW - pad, topY - 23, 8.5, semiBoldFont, muted);
    drawTextRight(
        page,
        `VERSIE ${version} / VERSION ${version}`,
        pageW - pad,
        topY - 34,
        8.5,
        semiBoldFont,
        muted
    );
    if (subtitleExtra) {
        drawTextRight(page, subtitleExtra, pageW - pad, topY - 44, 7.5, regularFont, muted);
    }

    const divY = topY - (subtitleExtra ? 52 : 43);
    page.drawLine({
        start: { x: pad, y: divY },
        end: { x: pageW - pad, y: divY },
        color: rgb(0.83, 0.84, 0.86),
        thickness: 0.85,
    });
    return divY - 10;
}

function drawSpecTableAndDisclaimer(
    page: PDFPage,
    opts: {
        store: ConfiguratorStore;
        pageW: number;
        pad: number;
        bottomPad: number;
        proofStyle: ProofLayoutStyle;
        regularFont: PDFFont;
        semiBoldFont: PDFFont;
        boldFont: PDFFont;
    }
): number {
    const { store, pageW, pad, bottomPad, proofStyle, regularFont, semiBoldFont, boldFont } = opts;
    const product = store.product;
    const isLandscape = pageW > 700;
    const contentW = pageW - pad * 2;
    const ink = rgb(0.08, 0.09, 0.12);
    const muted = rgb(0.32, 0.34, 0.39);
    const pacoBlue = rgb(0.192, 0.506, 0.776);

    const specRows: Array<[string, string]> = [
        ['Artikel:', product.name],
        ['Ref. nummer:', product.ref],
        ['Formaat:', product.formatMm],
        ['Materiaal:', `${product.materialBoard} · ${product.paperWeight} · ${product.fscStatus}`],
        ['Materiaal kleur:', product.colorName],
        ['Opdruk kleur:', store.getOpdrukKleurLabel()],
        ['Druktechniek:', store.getDruktechniekLabel()],
    ];

    // Measure disclaimer height by rendering from a known cursor upward or computing lines bottom-up
    // Compute exact height of disclaimer at fontSize 6.9 (portrait) / 7.2 (landscape)
    const discSize = isLandscape ? 7.0 : 6.75;
    const discLead = isLandscape ? 9.3 : 9.0;

    // 5 paragraphs of exact Paco disclaimer
    const paragraphs: TextRun[][] = [
        [
            {
                text: 'Controleer zorgvuldig ALLE teksten, tekstvorming, logo’s EN afbeeldingen op eventuele zet- OF typfouten en op fouten/afwijkingen in de grafische vormgeving.',
            },
        ],
        [
            {
                text: 'Jouw goedkeuring van dit PDF-document is bindend. Wij zijn niet aansprakelijk voor eventuele afwijkingen, fouten EN/OF gebreken die onopgemerkt zijn gebleven in de door jou goedgekeurde digitale drukproef. Neem dus in geval van twijfel eerst contact met ons op! Een beeldscherm maakt gebruik van ',
            },
            { text: 'R', bold: true, color: rgb(0.929, 0.11, 0.141) },
            { text: 'G', bold: true, color: rgb(0.0, 0.651, 0.318) },
            { text: 'B', bold: true, color: rgb(0.0, 0.447, 0.737) },
            { text: '-kleuren.' },
        ],
        [
            { text: 'Drukwerk kleuren zijn opgebouwd uit ' },
            { text: 'C', bold: true, color: rgb(0.0, 0.682, 0.937) },
            { text: 'M', bold: true, color: rgb(0.925, 0.0, 0.549) },
            { text: 'Y', bold: true, color: rgb(0.831, 0.659, 0.0) },
            { text: 'K', bold: true, color: rgb(0.094, 0.094, 0.102) },
            {
                text: ' of PMS (Pantone Matching System). Hierdoor kunnen kleurverschillen ontstaan. Let op! Ook substraat kan van invloed zijn op de kleuren.',
            },
        ],
        [{ text: 'Afhankelijk van de gebruikte druktechniek zijn minimale toleranties geaccepteerd.' }],
        [
            {
                text: '*Een FSC certificering houdt in dat de bossen verantwoord beheerd worden en daarmee behouden blijven. Alle producten die uit FSC gecertificeerde bossen komen zijn dus aantoonbaar afkomstig uit een verantwoord beheerd bos. Het inkopen van FSC gecertificeerde producten kan daarom bijdragen aan het duurzaam ondernemen van je organisatie.',
                bold: true,
                color: ink,
            },
        ],
    ];

    const paragraphLayouts = paragraphs.map((p) =>
        layoutParagraphLines(p, contentW, discSize, regularFont, boldFont, muted)
    );
    const totalDiscLines = paragraphLayouts.reduce((sum, lns) => sum + lns.length, 0);
    const paraGaps = (paragraphs.length - 1) * 2.5;
    const discHeight = totalDiscLines * discLead + paraGaps;

    const discTopY = bottomPad + discHeight;
    let curY = discTopY - discSize;
    for (const lns of paragraphLayouts) {
        curY = drawLayoutLines(page, lns, pad, curY, discSize, discLead);
        curY -= 2.5;
    }

    // Now draw the 6-row spec table right above disclaimer
    const tableGap = 11;
    const tableBottomY = discTopY + tableGap;

    if (proofStyle === 'modern') {
        // 2-column architectural grid
        const rowH = isLandscape ? 17 : 18.5;
        const numGridRows = Math.ceil(specRows.length / 2);
        const tableH = numGridRows * rowH + 10;
        const tableTopY = tableBottomY + tableH;

        page.drawRectangle({
            x: pad,
            y: tableBottomY,
            width: contentW,
            height: tableH,
            color: rgb(0.975, 0.98, 0.99),
            borderColor: rgb(0.84, 0.87, 0.92),
            borderWidth: 0.75,
        });
        page.drawRectangle({
            x: pad,
            y: tableBottomY,
            width: 2.5,
            height: tableH,
            color: pacoBlue,
        });

        const colW = (contentW - 24) / 2;
        const labelSize = 7.6;
        const valSize = 8.1;

        specRows.forEach(([k, v], idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const cellX = pad + 12 + col * (colW + 8);
            const ry = tableTopY - 14 - row * rowH;
            page.drawText(k.toUpperCase(), {
                x: cellX,
                y: ry,
                size: labelSize - 0.8,
                font: boldFont,
                color: pacoBlue,
            });
            const labelOffset = 74;
            page.drawText(v, {
                x: cellX + labelOffset,
                y: ry,
                size: valSize,
                font: semiBoldFont,
                color: ink,
                maxWidth: Math.max(40, colW - labelOffset - 6),
            });
        });

        return tableTopY + 12;
    }

    if (proofStyle === 'editorial') {
        // Minimal luxury horizontal hairline spec bar (2 cols)
        const rowH = isLandscape ? 16.5 : 17.5;
        const numGridRows = Math.ceil(specRows.length / 2);
        const tableH = numGridRows * rowH + 8;
        const tableTopY = tableBottomY + tableH;

        page.drawLine({
            start: { x: pad, y: tableTopY },
            end: { x: pageW - pad, y: tableTopY },
            color: ink,
            thickness: 1.0,
        });
        page.drawLine({
            start: { x: pad, y: tableBottomY },
            end: { x: pageW - pad, y: tableBottomY },
            color: ink,
            thickness: 0.75,
        });

        const colW = (contentW - 16) / 2;
        specRows.forEach(([k, v], idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const cellX = pad + col * (colW + 16);
            const ry = tableTopY - 13 - row * rowH;
            if (row > 0 && col === 0) {
                page.drawLine({
                    start: { x: pad, y: ry + rowH - 5 },
                    end: { x: pageW - pad, y: ry + rowH - 5 },
                    color: rgb(0.88, 0.89, 0.91),
                    thickness: 0.45,
                });
            }
            page.drawText(k, {
                x: cellX,
                y: ry,
                size: 7.6,
                font: boldFont,
                color: muted,
            });
            page.drawText(v, {
                x: cellX + 74,
                y: ry,
                size: 8.2,
                font: semiBoldFont,
                color: ink,
                maxWidth: Math.max(40, colW - 78),
            });
        });

        return tableTopY + 12;
    }

    // Classic: 6-row grey info table matching Paco's real 202611 proofs
    const rowH = isLandscape ? 13.5 : 14.5;
    const tableH = specRows.length * rowH + 10;
    const tableTopY = tableBottomY + tableH;

    page.drawRectangle({
        x: pad,
        y: tableBottomY,
        width: contentW,
        height: tableH,
        color: rgb(0.949, 0.949, 0.941), // #F2F2F0
        borderColor: rgb(0.878, 0.875, 0.859), // #E0DFDB
        borderWidth: 0.75,
    });

    const labelX = pad + 10;
    const valX = pad + Math.min(130, contentW * 0.24);
    const fontSz = isLandscape ? 8.2 : 8.4;

    specRows.forEach(([k, v], idx) => {
        const ry = tableTopY - 13 - idx * rowH;
        page.drawText(k, {
            x: labelX,
            y: ry,
            size: fontSz,
            font: boldFont,
            color: muted,
        });
        page.drawText(v, {
            x: valX,
            y: ry,
            size: fontSz,
            font: semiBoldFont,
            color: ink,
            maxWidth: contentW - (valX - pad) - 10,
        });
    });

    return tableTopY + 12;
}

async function buildSingleDeliverablePdf(
    store: ConfiguratorStore,
    assets: LoadedPdfAssets,
    mode: PdfDeliverableKind
): Promise<Uint8Array> {
    const pdfDoc = await PDFDocument.create();
    pdfDoc.registerFontkit(fontkit);

    const regularFont = await pdfDoc.embedFont(assets.regularFontBytes);
    const semiBoldFont = await pdfDoc.embedFont(assets.semiBoldFontBytes);
    const boldFont = await pdfDoc.embedFont(assets.boldFontBytes);
    const logoImg = await pdfDoc.embedPng(assets.logoPngBytes);

    const activeZones = store.getActiveZones();
    const stempelZones =
        mode === 'stempel'
            ? activeZones.length > 0
                ? store.getStempelZones()
                : [store.data.printZone]
            : activeZones;

    const hasOutside =
        mode === 'stempel'
            ? stempelZones.includes('outside_lid')
            : store.hasActiveDesign('outside_lid');
    const hasInside =
        mode === 'stempel'
            ? stempelZones.includes('inside_lid')
            : store.hasActiveDesign('inside_lid');
    const isDual = hasOutside && hasInside;
    const singleZone: PrintZone = hasOutside
        ? 'outside_lid'
        : hasInside
          ? 'inside_lid'
          : store.data.printZone;

    // A4 Portrait for single zone, A4 Landscape for side-by-side Outside + Inside
    const pageW = isDual ? 841.89 : 595.28;
    const pageH = isDual ? 595.28 : 841.89;
    const page = pdfDoc.addPage([pageW, pageH]);

    const pad = isDual ? 30 : 28;
    const bottomPad = 24;
    const product = store.product;
    const proofStyle = store.data.proofStyle;
    const version = Math.max(1, Math.round(store.data.version || 1));

    const headerTitle =
        mode === 'drukproef'
            ? 'DIGITALE DRUKPROEF'
            : mode === 'opstand'
              ? 'OPSTAND / PLACEMENT DRAWING'
              : 'STEMPEL / STAMPING DIE';

    let subtitleExtra: string | undefined;
    if (mode === 'stempel') {
        const pfOut = hasOutside ? store.getPreflightForZone('outside_lid') : null;
        const pfIn = hasInside ? store.getPreflightForZone('inside_lid') : null;
        const areaStr = [
            pfOut ? `OUT ${pfOut.metrics.dieAreaCm2.toFixed(1)} cm²` : null,
            pfIn ? `IN ${pfIn.metrics.dieAreaCm2.toFixed(1)} cm²` : null,
        ]
            .filter(Boolean)
            .join(' · ');
        subtitleExtra = `100% K (Solid Black) · ${product.formatMm}${areaStr ? ` · ${areaStr}` : ''}`;
    } else if (mode === 'opstand') {
        subtitleExtra = `Ref. ${product.ref} · ${product.formatMm} · ${store.getDruktechniekLabel()}`;
    }

    const drawTopY = drawProofHeader(page, {
        pageW,
        pageH,
        pad,
        titleRight: headerTitle,
        subtitleExtra,
        version,
        proofStyle,
        logoImg,
        regularFont,
        semiBoldFont,
        boldFont,
    });

    // Bottom section ONLY on DRUKPROEF (OPSTAND and STEMPEL remove all bottom table & disclaimer info)
    const drawBottomY =
        mode === 'drukproef'
            ? drawSpecTableAndDisclaimer(page, {
                  store,
                  pageW,
                  pad,
                  bottomPad,
                  proofStyle,
                  regularFont,
                  semiBoldFont,
                  boldFont,
              })
            : bottomPad + 6;

    const areaH = Math.max(160, drawTopY - drawBottomY);
    const totalDrawMmW = product.widthMm;
    const totalDrawMmH = product.depthMm + product.flapDropMm;

    const embedZoneArt = async (zoneId: PrintZone): Promise<PDFImage | null> => {
        const z = store.getZoneDesign(zoneId);
        if (!z.enabled || !z.artwork) return null;
        const substrateHex = product.surfaceHex2d ?? (zoneId === 'inside_lid' ? product.interiorHex : product.surfaceHex);
        const pngBytes = renderArtworkForPdf(
            store,
            zoneId,
            z.artwork,
            substrateHex,
            mode === 'stempel' ? 'stempel' : 'proof'
        );
        if (pngBytes.length === 0) return null;
        return pdfDoc.embedPng(pngBytes);
    };

    const pacoBlue = rgb(0.192, 0.506, 0.776);

    if (isDual) {
        const colGap = 24;
        const colW = (pageW - pad * 2 - colGap) / 2;

        // Subtle dashed center divider
        page.drawLine({
            start: { x: pageW / 2, y: drawBottomY + 8 },
            end: { x: pageW / 2, y: drawTopY - 8 },
            color: rgb(0.88, 0.89, 0.91),
            thickness: 0.65,
            dashArray: [4, 4],
        });

        const availColW = Math.max(60, colW - 44);
        const availColH = Math.max(60, areaH - 60);
        const sharedPtPerMm = Math.min(availColW / totalDrawMmW, availColH / totalDrawMmH);

        const [outImg, inImg] = await Promise.all([
            embedZoneArt('outside_lid'),
            embedZoneArt('inside_lid'),
        ]);

        drawBoxZoneVector(page, {
            store,
            zoneId: 'outside_lid',
            boxRect: { x: pad, y: drawBottomY, w: colW, h: areaH },
            ptPerMm: sharedPtPerMm,
            mode,
            artImg: outImg,
            viewLabel: 'OUTSIDE',
            regularFont,
            semiBoldFont,
            boldFont,
            accentColor: pacoBlue,
        });

        drawBoxZoneVector(page, {
            store,
            zoneId: 'inside_lid',
            boxRect: { x: pad + colW + colGap, y: drawBottomY, w: colW, h: areaH },
            ptPerMm: sharedPtPerMm,
            mode,
            artImg: inImg,
            viewLabel: 'INSIDE',
            regularFont,
            semiBoldFont,
            boldFont,
            accentColor: pacoBlue,
        });
    } else {
        const contentW = pageW - pad * 2;
        const availW = Math.max(80, contentW - 56);
        const availH = Math.max(80, areaH - 60);
        const ptPerMm = Math.min(availW / totalDrawMmW, availH / totalDrawMmH);
        const artImg = await embedZoneArt(singleZone);

        drawBoxZoneVector(page, {
            store,
            zoneId: singleZone,
            boxRect: { x: pad, y: drawBottomY, w: contentW, h: areaH },
            ptPerMm,
            mode,
            artImg,
            viewLabel: singleZone === 'outside_lid' ? 'OUTSIDE' : 'INSIDE',
            regularFont,
            semiBoldFont,
            boldFont,
            accentColor: pacoBlue,
        });
    }

    // Embed full Configurator State v3.0 inside DRUKPROEF PDF metadata
    if (mode === 'drukproef') {
        const serialized = store.exportSerializedState(6_000_000);
        embedStateInPdfDoc(pdfDoc, serialized);
        pdfDoc.setTitle(`DRUKPROEF Ref. ${product.ref} v${String(version).padStart(2, '0')}`);
    } else if (mode === 'opstand') {
        pdfDoc.setTitle(`OPSTAND Ref. ${product.ref} v${String(version).padStart(2, '0')}`);
    } else {
        pdfDoc.setTitle(`STEMPEL Ref. ${product.ref} v${String(version).padStart(2, '0')}`);
    }

    return pdfDoc.save();
}

export async function generateDrukproefPdf(
    store: ConfiguratorStore
): Promise<{ bytes: Uint8Array; filename: string }> {
    const assets = await loadPdfStaticAssets();
    const names = buildExportFilenames(store);
    const bytes = await buildSingleDeliverablePdf(store, assets, 'drukproef');
    return {
        bytes,
        filename: names.drukproefPdf,
    };
}

export async function generateAllProofPdfs(
    store: ConfiguratorStore
): Promise<GeneratedPdfBundle> {
    const assets = await loadPdfStaticAssets();
    const names = buildExportFilenames(store);
    const needsStempel = store.needsStempel();

    const [drukproefBytes, opstandBytes, stempelBytes] = await Promise.all([
        buildSingleDeliverablePdf(store, assets, 'drukproef'),
        buildSingleDeliverablePdf(store, assets, 'opstand'),
        needsStempel ? buildSingleDeliverablePdf(store, assets, 'stempel') : Promise.resolve(null),
    ]);

    return {
        drukproefBytes,
        opstandBytes,
        stempelBytes,
        filenames: {
            drukproef: names.drukproefPdf,
            opstand: names.opstandPdf,
            stempel: needsStempel ? names.stempelPdf : null,
        },
    };
}
