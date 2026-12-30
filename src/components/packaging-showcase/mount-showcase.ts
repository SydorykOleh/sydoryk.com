import { createShowcaseArtwork } from './artwork-baker';
import { SHOWCASE_PRODUCT, type PrintZone, type ShowcaseStore } from './types';
import { Viewport3D } from './viewport3d';

function fitArtworkWidthMm(aspectRatio: number): number {
    const safeMarginMm = 10;
    const maxSafeW = SHOWCASE_PRODUCT.widthMm - safeMarginMm * 2;
    const maxSafeH = SHOWCASE_PRODUCT.depthMm - safeMarginMm * 2;
    const maxByAspect = Math.min(maxSafeW, maxSafeH * Math.max(0.2, aspectRatio));
    return Math.round(Math.min(maxByAspect * 0.85, SHOWCASE_PRODUCT.widthMm * 0.62) * 10) / 10;
}

export async function mountPackagingShowcase(): Promise<void> {
    const container = document.getElementById('packaging-3d-canvas');
    const loaderEl = document.getElementById('showcase-loader');
    const playBtn = document.getElementById('showcase-play-btn') as HTMLButtonElement | null;
    const sliderEl = document.getElementById('showcase-slider') as HTMLInputElement | null;
    const pctEl = document.getElementById('showcase-pct');
    const resetBtn = document.getElementById('showcase-reset-btn') as HTMLButtonElement | null;
    const stateBtns = Array.from(
        document.querySelectorAll<HTMLButtonElement>('[data-lid-preset]')
    );

    if (!container) return;

    const params = new URLSearchParams(window.location.search);
    const autoPlayOnLoad = params.get('autoplay') === '1';

    const [outsideArtwork, insideArtwork] = await Promise.all([
        createShowcaseArtwork('outside_lid'),
        createShowcaseArtwork('inside_lid'),
    ]);

    const store: ShowcaseStore = {
        product: SHOWCASE_PRODUCT,
        data: {
            lidOpenProgress: 0,
            printZone: 'outside_lid',
            zones: {
                outside_lid: {
                    enabled: true,
                    printMethod: 'foliedruk',
                    foilPrimary: 'goudfolie',
                    artwork: outsideArtwork,
                    artworkWidthMm: fitArtworkWidthMm(outsideArtwork.aspectRatio),
                    offsetXMm: 0,
                    offsetYMm: 0,
                    rotationDeg: 0,
                },
                inside_lid: {
                    enabled: true,
                    printMethod: 'diepdruk',
                    foilPrimary: 'goudfolie',
                    artwork: insideArtwork,
                    artworkWidthMm: fitArtworkWidthMm(insideArtwork.aspectRatio),
                    offsetXMm: 0,
                    offsetYMm: 0,
                    rotationDeg: 0,
                },
            },
        },
        getZoneDesign(zoneId: PrintZone) {
            return this.data.zones[zoneId];
        },
    };

    const viewport = new Viewport3D(
        container,
        store,
        () => {
            // Minimal viewer: no status chrome
        },
        (progressState) => {
            if (!progressState.visible && loaderEl) {
                loaderEl.classList.add('is-hidden');
            }
        }
    );

    await viewport.init();
    viewport.updateLidTextures(true, false);
    viewport.applyLidProgress(0);
    viewport.resetCamera();
    if (loaderEl) loaderEl.classList.add('is-hidden');

    let disposed = false;
    let autoPlay = false;
    let autoPlayDir: 1 | -1 = 1;
    let autoPlayRaf = 0;
    let autoPlayLastTs = 0;
    let autoPlayHoldMs = 0;

    let introCancelled = false;
    let introTimer: number | null = null;
    let introRaf = 0;

    let tweenRaf = 0;

    const syncControls = (progress: number) => {
        const pct = Math.max(0, Math.min(100, progress * 100));
        if (sliderEl) sliderEl.value = pct.toFixed(2);
        if (pctEl) pctEl.textContent = `${Math.round(pct)}%`;
        for (const btn of stateBtns) {
            const target = parseFloat(btn.dataset.lidPreset || '0');
            btn.classList.toggle('is-active', Math.abs(progress - target) < 0.025);
        }
    };

    const setProgress = (progress: number) => {
        const clamped = Math.max(0, Math.min(1, progress));
        store.data.lidOpenProgress = clamped;
        viewport.applyLidProgress(clamped);
        syncControls(clamped);
    };

    const cancelIntroPeek = () => {
        introCancelled = true;
        if (introTimer !== null) {
            window.clearTimeout(introTimer);
            introTimer = null;
        }
        if (introRaf) {
            window.cancelAnimationFrame(introRaf);
            introRaf = 0;
        }
    };

    const cancelTween = () => {
        if (tweenRaf) {
            window.cancelAnimationFrame(tweenRaf);
            tweenRaf = 0;
        }
    };

    const syncPlayButton = () => {
        if (!playBtn) return;
        playBtn.classList.toggle('is-playing', autoPlay);
        playBtn.setAttribute('aria-pressed', autoPlay ? 'true' : 'false');
        playBtn.setAttribute('aria-label', autoPlay ? 'Pause unfold animation' : 'Play unfold animation');
        const label = playBtn.querySelector('.play-label');
        const icon = playBtn.querySelector('.play-icon');
        if (label) label.textContent = autoPlay ? 'Pause' : 'Play';
        if (icon) icon.textContent = autoPlay ? '❚❚' : '▶';
    };

    const stopAutoPlay = () => {
        cancelIntroPeek();
        if (!autoPlay && !autoPlayRaf) return;
        autoPlay = false;
        if (autoPlayRaf) {
            window.cancelAnimationFrame(autoPlayRaf);
            autoPlayRaf = 0;
        }
        syncPlayButton();
    };

    const startAutoPlay = () => {
        cancelIntroPeek();
        cancelTween();
        if (autoPlay || disposed) return;
        autoPlay = true;
        autoPlayLastTs = 0;
        autoPlayHoldMs = 0;
        if (store.data.lidOpenProgress >= 0.995) {
            autoPlayDir = -1;
        } else if (store.data.lidOpenProgress <= 0.005) {
            autoPlayDir = 1;
        }
        syncPlayButton();

        const halfCycleMs = 9300;
        const endHoldMs = 350;

        const step = (ts: number) => {
            if (!autoPlay || disposed) return;
            if (autoPlayLastTs === 0) {
                autoPlayLastTs = ts;
                autoPlayRaf = window.requestAnimationFrame(step);
                return;
            }
            const dt = Math.min(64, Math.max(0, ts - autoPlayLastTs));
            autoPlayLastTs = ts;

            if (autoPlayHoldMs > 0) {
                autoPlayHoldMs = Math.max(0, autoPlayHoldMs - dt);
                autoPlayRaf = window.requestAnimationFrame(step);
                return;
            }

            let next = store.data.lidOpenProgress + (dt / halfCycleMs) * autoPlayDir;
            if (next >= 1) {
                next = 1;
                autoPlayDir = -1;
                autoPlayHoldMs = endHoldMs;
            } else if (next <= 0) {
                next = 0;
                autoPlayDir = 1;
                autoPlayHoldMs = endHoldMs;
            }

            setProgress(next);
            autoPlayRaf = window.requestAnimationFrame(step);
        };
        autoPlayRaf = window.requestAnimationFrame(step);
    };

    const animateToPreset = (target: number) => {
        stopAutoPlay();
        cancelTween();
        const start = store.data.lidOpenProgress;
        const delta = target - start;
        if (Math.abs(delta) < 0.005) {
            setProgress(target);
            return;
        }
        const durationMs = Math.max(380, Math.min(1400, Math.abs(delta) * 1600));
        let startTs = 0;
        const ease = (u: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, u)));

        const step = (ts: number) => {
            if (disposed) return;
            if (startTs === 0) startTs = ts;
            const u = Math.min(1, (ts - startTs) / durationMs);
            setProgress(start + delta * ease(u));
            if (u < 1) {
                tweenRaf = window.requestAnimationFrame(step);
            } else {
                tweenRaf = 0;
            }
        };
        tweenRaf = window.requestAnimationFrame(step);
    };

    const scheduleIntroPeek = () => {
        const cancelOnInteract = () => {
            cancelIntroPeek();
            container.removeEventListener('pointerdown', cancelOnInteract);
            container.removeEventListener('wheel', cancelOnInteract);
        };
        container.addEventListener('pointerdown', cancelOnInteract, { passive: true });
        container.addEventListener('wheel', cancelOnInteract, { passive: true });

        introTimer = window.setTimeout(() => {
            introTimer = null;
            if (disposed || introCancelled || autoPlay) return;
            const peak = 0.37;
            const halfCycleMs = 9300;
            const openMs = peak * halfCycleMs * 1.25;
            const holdMs = 650;
            const closeMs = peak * halfCycleMs * 1.25;
            const totalMs = openMs + holdMs + closeMs;
            const ease = (u: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, u)));

            let startTs = 0;
            const step = (ts: number) => {
                if (disposed || introCancelled || autoPlay) {
                    introRaf = 0;
                    return;
                }
                if (startTs === 0) startTs = ts;
                const elapsed = ts - startTs;
                let progress = 0;
                if (elapsed < openMs) {
                    progress = peak * ease(elapsed / openMs);
                } else if (elapsed < openMs + holdMs) {
                    progress = peak;
                } else if (elapsed < totalMs) {
                    progress = peak * (1 - ease((elapsed - openMs - holdMs) / closeMs));
                } else {
                    progress = 0;
                }
                setProgress(progress);

                if (elapsed < totalMs) {
                    introRaf = window.requestAnimationFrame(step);
                } else {
                    introRaf = 0;
                    container.removeEventListener('pointerdown', cancelOnInteract);
                    container.removeEventListener('wheel', cancelOnInteract);
                }
            };
            introRaf = window.requestAnimationFrame(step);
        }, 700);
    };

    playBtn?.addEventListener('click', () => {
        if (autoPlay) stopAutoPlay();
        else startAutoPlay();
    });

    sliderEl?.addEventListener('input', () => {
        stopAutoPlay();
        cancelTween();
        setProgress(parseFloat(sliderEl.value || '0') / 100);
    });

    for (const btn of stateBtns) {
        btn.addEventListener('click', () => {
            const target = parseFloat(btn.dataset.lidPreset || '0');
            animateToPreset(target);
        });
    }

    resetBtn?.addEventListener('click', () => {
        viewport.resetCamera();
    });

    syncControls(0);
    syncPlayButton();

    if (autoPlayOnLoad) {
        startAutoPlay();
    } else {
        scheduleIntroPeek();
    }

    window.addEventListener(
        'beforeunload',
        () => {
            disposed = true;
            stopAutoPlay();
            cancelTween();
            viewport.dispose();
        },
        { once: true }
    );
}
