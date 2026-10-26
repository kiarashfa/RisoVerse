<script lang="ts">
  import { onMount } from 'svelte';
  import type { InkSpec } from '@engine/ink/inks';
  import { printBackArrow } from '@engine/viewer/chrome';

  let {
    href,
    palette,
    label = 'Back to the catalogue',
  }: { href: string; palette: InkSpec[]; label?: string } = $props();

  let canvas: HTMLCanvasElement | undefined = $state();

  onMount(() => {
    if (!canvas) return;
    printBackArrow(
      canvas,
      44,
      palette[palette.length - 1]!,
      palette[0]!,
      Math.min(3, window.devicePixelRatio || 1),
    );
  });
</script>

<a class="back" {href} aria-label={label} title={label}>
  <canvas bind:this={canvas} width="44" height="44" aria-hidden="true"></canvas>
</a>

<style>
  .back {
    position: fixed;
    top: 16px;
    left: 16px;
    z-index: 11;
    display: block;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    transition: transform 200ms var(--ease-press);
  }
  .back:hover {
    transform: rotate(-6deg) scale(1.06);
  }
  .back:focus-visible {
    outline: 2px dashed var(--color-ink-black);
    outline-offset: 4px;
  }
  canvas {
    display: block;
    width: 44px;
    height: 44px;
  }
</style>
