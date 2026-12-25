// Значки из набора Lucide, https://lucide.dev. Один размер и одна толщина линий.
// ISC License. Copyright (c) Lucide Contributors. Часть значков: Feather, MIT,
// Copyright (c) Cole Bemis.
// Permission to use, copy, modify, and/or distribute this software for any purpose
// with or without fee is hereby granted, provided that the above copyright notice
// and this permission notice appear in all copies.
const PATHS = {
  minus: '<path d="M5 12h14"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8M3 3v5h5M12 7v5l4 2"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  up: '<path d="m5 12 7-7 7 7M12 19V5"/>',
  down: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
  erase: '<path d="M10 5a2 2 0 0 0-1.344.519l-6.328 5.74a1 1 0 0 0 0 1.481l6.328 5.741A2 2 0 0 0 10 19h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zM12 9l6 6M18 9l-6 6"/>',
  dumbbell: '<path d="M14.4 14.4 9.6 9.6M18.657 21.485a2 2 0 1 1-2.829-2.828l-1.767 1.768a2 2 0 1 1-2.829-2.829l6.364-6.364a2 2 0 1 1 2.829 2.829l-1.768 1.767a2 2 0 1 1 2.828 2.829zM21.5 21.5l-1.4-1.4M3.9 3.9 2.5 2.5M6.404 12.768a2 2 0 1 1-2.829-2.829l1.768-1.767a2 2 0 1 1-2.828-2.829l2.828-2.828a2 2 0 1 1 2.829 2.828l1.767-1.768a2 2 0 1 1 2.829 2.829z"/>',
  save: '<path d="M12 3v12M17 8l-5-5-5 5M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>',
  load: '<path d="M12 15V3M7 10l5 5 5-5M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>',
  list: '<path d="M3 5h.01M3 12h.01M3 19h.01M8 5h13M8 12h13M8 19h13"/>',
};

export const icon = (name) =>
  `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${PATHS[name]}</svg>`;

// Меловой штрих под результатом, который лучше прошлого.
export const chalk =
  '<svg class="chalk" viewBox="0 0 80 8" preserveAspectRatio="none" aria-hidden="true">' +
  '<path d="M2 5.2C14 3.4 27 3.1 40 3.6c13 .5 25 .2 38-1.4" stroke-width="2.6"/>' +
  '<path d="M5 6.6c17-1.5 34-1.4 49-1.2 8 .1 14-.3 20-1" stroke-width="1.1" stroke-dasharray="9 1.5 4 2 13 1" opacity=".6"/>' +
  '</svg>';

// Блин 15 кг с иконки приложения. Диск крутится, а блик света остаётся на месте.
export const plate = `
  <div class="plate" aria-hidden="true">
    <svg class="disc" viewBox="0 0 200 200">
      <defs><radialGradient id="face" cx="50%" cy="50%" r="50%"><stop offset=".5" stop-color="#e3b22a"/><stop offset="1" stop-color="#edc03a"/></radialGradient></defs>
      <circle cx="100" cy="100" r="99" fill="#b58716"/>
      <circle cx="100" cy="100" r="95" fill="url(#face)"/>
      <circle cx="100" cy="100" r="79" fill="#cf9f20"/>
      <circle cx="100" cy="100" r="77" fill="#dcab26"/>
      <g fill="#8a6610" font-family="-apple-system, system-ui, sans-serif" font-weight="600" text-anchor="middle">
        <text x="100" y="57" font-size="26">15</text>
        <text x="100" y="57" font-size="26" transform="rotate(180 100 100)">15</text>
        <text x="100" y="52" font-size="13" transform="rotate(90 100 100)">кг</text>
        <text x="100" y="52" font-size="13" transform="rotate(270 100 100)">кг</text>
      </g>
      <circle cx="100" cy="100" r="34" fill="#c4951c"/>
      <circle cx="100" cy="100" r="32" fill="#e6b730"/>
      <circle cx="100" cy="100" r="22" fill="#8f8b82"/>
      <circle cx="100" cy="100" r="20" fill="#dedbd3"/>
      <circle cx="100" cy="100" r="12" fill="#191815"/>
    </svg>
    <svg class="shine" viewBox="0 0 200 200" fill="none" stroke="#fff6d8" stroke-linecap="round">
      <path d="M14 82A88 88 0 0 1 74 16" stroke-width="5" opacity=".5"/>
      <path d="M186 118A88 88 0 0 1 126 184" stroke-width="4" opacity=".16"/>
      <path d="M85 90A18 18 0 0 1 95 82.5" stroke-width="2" opacity=".9"/>
    </svg>
  </div>`;
