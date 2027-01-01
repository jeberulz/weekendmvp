import { createElement as h } from 'react';
import { LOGO_ASPECT_RATIO } from '../assets.mjs';

// Keep the image evergreen. The live metadata supplies the current date and time.
const ink = '#211c17';
const rust = '#c4430a';
export const config = {
  width: 1200,
  height: 630,
  bgRect: { x: 528, y: 182, width: 672, height: 448 },
  bgFill: '#fdf0e1',
  logoColor: ink,
  format: 'jpeg',
  jpegQuality: 90,
};

export function buildElement({ title, accent, logoDataUrl }) {
  const lead = title.slice(0, -accent.length).trim().replace(/ ·$/, '');
  const line = { display: 'flex', alignItems: 'center' };
  return h(
    'div',
    {
      style: {
        display: 'flex',
        flexDirection: 'column',
        width: 1200,
        height: 630,
        fontFamily: 'Geist',
        color: ink,
        fontWeight: 700,
        padding: '0 52px',
      },
    },
    h(
      'div',
      {
        style: {
          ...line,
          height: 124,
          borderBottom: '2px solid #decbb5',
          gap: 14,
          fontSize: 27,
        },
      },
      h('img', {
        src: logoDataUrl,
        height: 28,
        width: Math.round(28 * LOGO_ASPECT_RATIO),
      }),
      h('div', {
        style: {
          marginLeft: 4,
          background: rust,
          width: 16,
          height: 16,
          borderRadius: 8,
        },
      }),
      'LIVE',
      h(
        'div',
        {
          style: {
            marginLeft: 'auto',
            fontFamily: 'GeistMono',
            fontSize: 20,
            letterSpacing: 2,
            color: rust,
          },
        },
        'FREE ONLINE WORKSHOP'
      )
    ),
    h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          height: 506,
          width: 470,
          fontSize: title.length > 50 ? 56 : 62,
          letterSpacing: -2.5,
          lineHeight: 1.04,
          textWrap: 'balance',
        },
      },
      h('div', null, lead),
      h('div', { style: { color: rust } }, accent)
    )
  );
}
