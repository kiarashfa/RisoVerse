<script lang="ts">
  import { onMount, tick } from 'svelte';
  import type { InkSpec } from '@engine/ink/inks';
  import { printCardStock, printOrnament } from '@engine/viewer/chrome';
  import { viewerState } from '@engine/viewer/state';
  import { roman } from '@engine/math';
  import type { CardScene } from './types';

  let { scenes, palette }: { scenes: CardScene[]; palette: InkSpec[] } = $props();

  let focus = $state<number | null>(null);
  let open = $state(true);
  let shown = $state<number | null>(null);
  let card: HTMLElement | undefined = $state();
  let stock: HTMLCanvasElement | undefined = $state();
  let ornament: HTMLCanvasElement | undefined = $state();
  let announcement = $state('');

  const visible = $derived(focus !== null && open);
  const scene = $derived(shown === null ? null : scenes[shown]);
  const inkOf = (id: string) => palette.find((p) => p.id === id) ?? palette[0]!;
  const key = $derived(palette[palette.length - 1]!);

  onMount(() =>
    viewerState.subscribe((s) => {
      focus = s.focus;
      open = s.cardOpen;
      if (s.focus !== null) {
        shown = s.focus;
        const sc = scenes[s.focus];
        if (sc) announcement = `Scene ${sc.number}, ${sc.film}: ${sc.title}.`;
      }
    }),
  );

  // Reprint the stock whenever the scene (and so the accent ink or the card size) changes.
  $effect(() => {
    const sc = scene;
    if (!sc || !card || !stock || !ornament) return;
    const accent = inkOf(sc.ink);
    void tick().then(() => {
      if (!card || !stock || !ornament) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      printCardStock(stock, card.offsetWidth, card.offsetHeight, accent, key, dpr);
      printOrnament(ornament, ornament.parentElement?.clientWidth ?? 300, accent, dpr);
    });
  });
</script>

<section
  bind:this={card}
  class="card"
  class:in={visible}
  aria-labelledby="card-title"
  aria-hidden={!visible}
  style:--accent={scene ? inkOf(scene.ink).hex : key.hex}
>
  <canvas bind:this={stock} class="stock" aria-hidden="true"></canvas>
  {#if scene}
    <div class="text printed">
      <p class="eyebrow">
        <span>Scene {roman(scene.number).toUpperCase()}</span>
        <span class="film">{scene.film}</span>
      </p>
      <h2 class="title" id="card-title">{scene.title}</h2>
      <canvas bind:this={ornament} class="ornament" aria-hidden="true"></canvas>
      {#if scene.pull.kind === 'quote'}
        <blockquote class="pull">
          <p>
            <span class="hang" aria-hidden="true">“</span><span class="drop">{scene.pull.text.charAt(0)}</span
            >{scene.pull.text.slice(1)}”
          </p>
          <cite class="attr">{scene.pull.by}</cite>
        </blockquote>
      {:else}
        <p class="pull"><span class="drop">{scene.pull.text.charAt(0)}</span>{scene.pull.text.slice(1)}</p>
      {/if}
    </div>
  {/if}
</section>
<p class="sr-only" aria-live="polite">{announcement}</p>

<style>
  .card {
    position: fixed;
    left: 28px;
    bottom: 28px;
    z-index: 10;
    width: min(360px, calc(100vw - 32px));
    padding: 24px 28px 22px;
    box-sizing: border-box;
    isolation: isolate;
    color: var(--color-ink-black);
    opacity: 0;
    transform: translateY(14px) rotate(-0.6deg);
    pointer-events: none;
    transition:
      opacity 520ms var(--ease-press),
      transform 620ms var(--ease-press);
  }
  .card.in {
    opacity: 1;
    transform: translateY(0) rotate(-0.6deg);
  }
  .stock {
    position: absolute;
    left: 0;
    top: 0;
    z-index: -1;
  }
  .eyebrow {
    margin: 0 0 10px;
    font: 600 15px/1.2 var(--font-book);
    font-variant-caps: all-small-caps;
    letter-spacing: 0.14em;
    color: var(--accent);
  }
  .eyebrow .film {
    display: block;
    margin-top: 2px;
    letter-spacing: 0.18em;
    color: var(--color-ink-black);
    opacity: 0.8;
  }
  .title {
    margin: 0;
    font: 400 32px/1.08 var(--font-book);
    text-wrap: balance;
  }
  .ornament {
    display: block;
    width: 100%;
    height: 18px;
    margin: 14px 0 12px;
  }
  .pull {
    margin: 0;
    font: italic 400 17px/1.45 var(--font-book);
    position: relative;
  }
  .pull p {
    margin: 0;
  }
  .drop {
    float: left;
    font: normal 400 50px/0.78 var(--font-book);
    color: var(--accent);
    margin: 6px 6px 0 0;
  }
  .hang {
    position: absolute;
    left: -0.5em;
    top: 0;
    font-style: normal;
    color: var(--accent);
  }
  .attr {
    display: block;
    clear: both;
    margin-top: 8px;
    text-align: right;
    font: normal 400 15px var(--font-book);
    font-variant-caps: all-small-caps;
    letter-spacing: 0.12em;
  }
  @media (max-width: 600px) {
    .card {
      left: 16px;
      right: 16px;
      bottom: 16px;
      width: auto;
      padding: 18px 22px 16px;
    }
    .title {
      font-size: 26px;
    }
    .pull {
      font-size: 15px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .card,
    .card.in {
      transform: rotate(-0.6deg);
    }
  }
</style>
