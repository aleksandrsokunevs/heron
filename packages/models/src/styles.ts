import { css } from 'lit';

/** The look of every model. Colours come from the page through CSS variables. */
export const modelStyles = css`
  :host {
    --y: var(--heron-series-1, #1f8a8a);
    --sp: var(--heron-series-2, #5b6573);
    --u: var(--heron-series-3, #c8893b);
    --ink: var(--heron-ink, #1f2a37);
    --muted: var(--heron-muted, #5b6573);
    --line: var(--heron-line, #d8d1c2);
    display: block;
    container-type: inline-size;
    color: var(--ink);
  }
  :host([hidden]) {
    display: none;
  }
  .view {
    min-width: 0;
  }
  .view > :last-child {
    margin-bottom: 1.25em;
  }
  /* On a projector the sliders stay next to the chart, so the effect is seen while moving them. */
  @container (min-width: 56em) {
    .layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 19em;
      gap: 2.5em;
    }
    .view > :last-child {
      margin-bottom: 0;
    }
    .layout .metrics {
      grid-template-columns: repeat(auto-fit, minmax(8em, 1fr));
      margin-bottom: 0;
    }
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25em 1.25em;
    margin: 0 0 0.5em;
    padding: 0;
    list-style: none;
    font-size: 0.9em;
  }
  .legend svg {
    width: 1.75em;
    height: 0.5em;
    margin-right: 0.4em;
    vertical-align: middle;
  }
  .plot {
    display: block;
    width: 100%;
  }
  .plot text {
    fill: var(--muted);
    font-size: 0.85em;
    font-variant-numeric: tabular-nums;
  }
  /* Bronze is too light for numbers on paper. */
  .plot .u-tick {
    fill: var(--heron-series-3-text, #8a5a1e);
  }
  .grid {
    stroke: var(--line);
    stroke-width: 1;
  }
  path {
    fill: none;
    stroke-width: 0.14em;
    stroke-linejoin: round;
  }
  .y {
    stroke: var(--y);
    stroke-width: 0.18em;
  }
  .sp {
    stroke: var(--sp);
    stroke-width: 0.12em;
    stroke-dasharray: 0.5em 0.3em;
  }
  .u {
    stroke: var(--u);
    stroke-width: 0.12em;
  }
  .frozen {
    stroke: #a39a86;
  }
  .metrics {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(10.5em, 1fr));
    gap: 0.75em 1.25em;
    margin: 0.75em 0 1.25em;
  }
  .metrics dt {
    color: var(--muted);
    font-size: 0.85em;
  }
  .metrics dd {
    margin: 0;
    font-family: var(--font-value, inherit);
    font-size: 1.15em;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }
  .metrics .before {
    color: var(--muted);
    font-size: 0.85em;
    font-weight: 400;
  }
  .controls {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 19em), 1fr));
    gap: 0.9em 2em;
  }
  .control {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    gap: 0.1em 0.75em;
  }
  .control label {
    grid-column: 1 / -1;
  }
  input[type='range'] {
    width: 100%;
    min-width: 0;
    height: 1.75em;
    margin: 0;
    accent-color: var(--focus, var(--y));
  }
  .number {
    display: flex;
    align-items: center;
    gap: 0.35em;
  }
  .unit {
    min-width: 1.6em;
    color: var(--muted);
  }
  input[type='number'] {
    box-sizing: border-box;
    width: 5.5em;
    padding: 0.25em 0.4em;
    border: 1px solid var(--control-line, #857d6d);
    border-radius: 4px;
    background: var(--raised, #fff);
    color: inherit;
    font: inherit;
    font-family: var(--font-value, inherit);
    font-weight: 500;
  }
  .fixed {
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.9em;
    margin: 1em 0 0;
    color: var(--muted);
    font-size: 0.9em;
  }
  .fixed span {
    white-space: nowrap;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.6em;
    margin-top: 1.1em;
  }
  button {
    padding: 0.4em 0.9em;
    border: 1px solid var(--control-line, #857d6d);
    border-radius: 4px;
    background: var(--raised, #fff);
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  button:hover {
    background: var(--hover, #eef2f6);
  }
  :is(button, input):focus-visible {
    outline: 3px solid var(--focus, var(--y));
    outline-offset: 2px;
  }
  .toggle {
    display: inline-flex;
    align-items: center;
    gap: 0.4em;
  }
  .choice input,
  .toggle input {
    flex: none;
    margin: 0;
    font-size: inherit;
    width: 1.1em;
    height: 1.1em;
    accent-color: var(--focus, var(--y));
  }
  .level {
    stroke: var(--muted);
    stroke-width: 0.1em;
    stroke-dasharray: 0.12em 0.25em;
  }
  .mark {
    fill: var(--raised, #fff);
    stroke: var(--y);
    stroke-width: 0.15em;
  }
  .lane {
    fill: var(--u);
    stroke: none;
  }
  /* Text on top of lines needs an edge of the background colour. */
  .plot .note {
    fill: var(--ink);
    stroke: var(--paper, #fff);
    stroke-width: 0.3em;
    paint-order: stroke;
  }
  .choice {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35em 1.1em;
    margin: 0 0 1em;
    padding: 0;
    border: 0;
  }
  .choice legend {
    margin-bottom: 0.2em;
    padding: 0;
  }
  .choice label {
    display: inline-flex;
    align-items: center;
    gap: 0.4em;
  }
  .remark {
    margin: 0.75em 0 0;
    color: var(--muted);
    font-size: 0.85em;
  }
  .drawing {
    display: block;
    width: 100%;
  }
  .drawing text {
    fill: var(--ink);
  }
  .drawing .body {
    fill: var(--raised, #fff);
    stroke: var(--ink);
  }
  .drawing .wire {
    fill: none;
    stroke: var(--ink);
  }
  .drawing .strong {
    font-weight: 600;
  }
  .drawing .small {
    font-size: 0.85em;
  }
  .drawing .value {
    fill: var(--ink);
    font-variant-numeric: tabular-nums;
  }
  .air {
    fill: var(--y);
    opacity: 0.35;
  }
  .solid {
    fill: var(--ink);
    stroke: none;
  }
  .force {
    stroke: var(--u);
    stroke-width: 0.3em;
    stroke-linecap: round;
  }
  .old {
    opacity: 0.45;
  }
  .pipe {
    stroke: var(--muted);
    stroke-width: 0.12em;
  }
  .pipe.on {
    stroke: var(--y);
    stroke-width: 0.25em;
  }
  .drawing .lit {
    fill: var(--u);
  }
  .limit circle {
    fill: var(--raised, #fff);
    stroke: var(--ink);
  }
  .limit.on circle {
    fill: var(--y);
  }
  .fault {
    stroke: var(--bad, #b3412e);
    stroke-width: 0.2em;
  }
  .active {
    fill: var(--u);
    opacity: 0.16;
  }
  .now {
    stroke: var(--u);
    stroke-width: 0.15em;
  }
  .status {
    min-height: 2.8em;
    margin: 0 0 0.5em;
    font-weight: 500;
  }
  .math {
    display: grid;
    gap: 1.2em;
    padding: 0.5em 0 1em;
    overflow-x: auto;
    font-size: 1.7em;
  }
  /* The same letters as in the formulas of the text; their fonts come with the page. */
  .math math {
    font-family: KaTeX_Main, math;
  }
  .math mi {
    font-family: KaTeX_Math, math;
    font-style: italic;
    text-transform: none;
  }
  .math .upright {
    font-family: KaTeX_Main, math;
    font-style: normal;
  }
  .math math {
    text-align: left;
    justify-self: start;
  }
  .math math + math {
    color: var(--muted);
    font-size: 0.8em;
  }
  .result .metrics dd:first-of-type {
    font-size: 1.9em;
  }
  .question {
    margin: 0 0 0.75em;
    font-weight: 600;
  }
  .picture {
    position: relative;
    width: min(100%, var(--model-image-height, 34em) / var(--aspect));
    border: 1px solid var(--line);
    background: #fff;
    cursor: crosshair;
    touch-action: manipulation;
  }
  .picture.finished {
    cursor: default;
  }
  .picture:focus-visible {
    outline: 3px solid var(--focus, var(--y));
    outline-offset: 2px;
  }
  .picture img {
    display: block;
    width: 100%;
    user-select: none;
  }
  .picture span {
    position: absolute;
    transform: translate(-50%, -50%);
    pointer-events: none;
  }
  .miss {
    color: var(--bad, #b3412e);
    font-weight: 700;
    line-height: 1;
  }
  .spot {
    aspect-ratio: 1;
    border: 0.2em solid var(--good, #2a7247);
    border-radius: 50%;
  }
  .spot b {
    position: absolute;
    top: -0.9em;
    right: -0.6em;
    padding: 0 0.4em;
    border-radius: 1em;
    background: var(--good, #2a7247);
    color: #fff;
  }
  .cross {
    display: none;
    width: 1.8em;
    height: 1.8em;
    background:
      linear-gradient(#b3412e, #b3412e) center / 2px 100% no-repeat,
      linear-gradient(#b3412e, #b3412e) center / 100% 2px no-repeat;
  }
  .picture:focus-visible .cross {
    display: block;
  }
  .score,
  .feedback {
    margin: 0 0 0.75em;
  }
  .feedback {
    min-height: 1.4em;
    font-weight: 600;
  }
  .feedback.wrong {
    color: var(--bad, #b3412e);
  }
  .feedback.right {
    color: var(--good, #2a7247);
  }
  .explanations {
    margin: 0;
    padding-left: 1.5em;
  }
  button.primary {
    border-color: var(--accent, #8a5a1e);
    background: var(--fill, #1f2a37);
    color: var(--on-fill, #fff);
  }
  button:disabled {
    opacity: 0.45;
    cursor: default;
  }
  @media print {
    .controls,
    .actions {
      display: none;
    }
    .plot,
    .drawing {
      height: auto !important;
      max-width: var(--heron-print-chart-width, 16cm);
    }
  }
`;
