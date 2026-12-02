/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';

/** PrimeNG in the FLOWIQ colours: the indigo of the ribbon as primary, cool blue-greys for surfaces. Light mode only. */
export const FlowiqPreset = definePreset(Aura, {
  semantic: {
    primary: {
      50: '#f1f3ff',
      100: '#e2e7fe',
      200: '#c6cefd',
      300: '#9eabfb',
      400: '#6b7cf8',
      500: '#3f51f5',
      600: '#3240d9',
      700: '#2a34b3',
      800: '#252e8f',
      900: '#222a72',
      950: '#161a45',
    },
    colorScheme: {
      light: {
        surface: {
          0: '#ffffff',
          50: '#f6f7fc',
          100: '#eef0f8',
          200: '#e3e6f3',
          300: '#cbd0e4',
          400: '#9aa1bd',
          500: '#6f7694',
          600: '#535a77',
          700: '#3e445e',
          800: '#2a2f46',
          900: '#1d2135',
          950: '#121526',
        },
        primary: { color: '{primary.500}', contrastColor: '#ffffff', hoverColor: '{primary.600}', activeColor: '{primary.700}' },
        highlight: { background: '{primary.50}', focusBackground: '{primary.100}', color: '{primary.700}', focusColor: '{primary.800}' },
      },
    },
  },
  components: {
    button: { root: { borderRadius: '10px' } },
  },
});
