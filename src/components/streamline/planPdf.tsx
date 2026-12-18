// The content plan PDF, drawn in each client's own design.
//
// Measured from the plans made by hand in December 2026 (A4, in points):
// margins at x 51 and 544, two videos a page at y 143 and 467, the same
// type sizes everywhere, and per client the paper, colours, heading font and
// header. Loaded only when a PDF is built: react-pdf is large.
//
// Its components are react-pdf's, never mounted in the page, so fast refresh
// has nothing to keep and the module exports plain functions beside them.
/* eslint-disable react-refresh/only-export-components */

import {
  Document, Font, Image, Link, Page, Path, Svg, Circle, Ellipse, Text, View, Defs, LinearGradient, Stop, Rect, pdf, type Styles,
} from '@react-pdf/renderer'
import hanken400 from '@fontsource/hanken-grotesk/files/hanken-grotesk-latin-400-normal.woff?url'
import hanken400i from '@fontsource/hanken-grotesk/files/hanken-grotesk-latin-400-italic.woff?url'
import hanken600 from '@fontsource/hanken-grotesk/files/hanken-grotesk-latin-600-normal.woff?url'
import hanken700 from '@fontsource/hanken-grotesk/files/hanken-grotesk-latin-700-normal.woff?url'
import hanken700i from '@fontsource/hanken-grotesk/files/hanken-grotesk-latin-700-italic.woff?url'
import playfair400 from '@fontsource/playfair-display/files/playfair-display-latin-400-normal.woff?url'
import playfair900 from '@fontsource/playfair-display/files/playfair-display-latin-900-normal.woff?url'
import caprasimo400 from '@fontsource/caprasimo/files/caprasimo-latin-400-normal.woff?url'
import cormorant600 from '@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff?url'
import cormorant600i from '@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-italic.woff?url'
import archivo400 from '@fontsource/archivo/files/archivo-latin-400-normal.woff?url'
import archivo400i from '@fontsource/archivo/files/archivo-latin-400-italic.woff?url'
import archivo600 from '@fontsource/archivo/files/archivo-latin-600-normal.woff?url'
import archivo700 from '@fontsource/archivo/files/archivo-latin-700-normal.woff?url'
import archivo700i from '@fontsource/archivo/files/archivo-latin-700-italic.woff?url'
import anton400 from '@fontsource/anton/files/anton-latin-400-normal.woff?url'
import dmsans400 from '@fontsource/dm-sans/files/dm-sans-latin-400-normal.woff?url'
import dmsans400i from '@fontsource/dm-sans/files/dm-sans-latin-400-italic.woff?url'
import dmsans600 from '@fontsource/dm-sans/files/dm-sans-latin-600-normal.woff?url'
import dmsans700 from '@fontsource/dm-sans/files/dm-sans-latin-700-normal.woff?url'
import dmsans700i from '@fontsource/dm-sans/files/dm-sans-latin-700-italic.woff?url'
import fredoka600 from '@fontsource/fredoka/files/fredoka-latin-600-normal.woff?url'
import barlow400 from '@fontsource/barlow/files/barlow-latin-400-normal.woff?url'
import barlow400i from '@fontsource/barlow/files/barlow-latin-400-italic.woff?url'
import barlow600 from '@fontsource/barlow/files/barlow-latin-600-normal.woff?url'
import barlow600i from '@fontsource/barlow/files/barlow-latin-600-italic.woff?url'
import barlowCondensed800 from '@fontsource/barlow-condensed/files/barlow-condensed-latin-800-normal.woff?url'
import baloo800 from '@fontsource/baloo-2/files/baloo-2-latin-800-normal.woff?url'
import nunito400 from '@fontsource/nunito-sans/files/nunito-sans-latin-400-normal.woff?url'
import nunito400i from '@fontsource/nunito-sans/files/nunito-sans-latin-400-italic.woff?url'
import nunito800 from '@fontsource/nunito-sans/files/nunito-sans-latin-800-normal.woff?url'
import nunito800i from '@fontsource/nunito-sans/files/nunito-sans-latin-800-italic.woff?url'
import type { ReactNode } from 'react'
import type { PlanNeeds, PlanTheme } from '../../store/streamlineStore'
import { designLists } from './designLists'

const abs = (u: string) => new URL(u, window.location.origin).href

/** The design's slant, for text set upright and slanted (CFMOTO). */
const slant = (d: { oblique?: number }) => (d.oblique ? { transform: `skewX(-${d.oblique}deg)` } : {})

let fontsReady = false
function registerFonts() {
  if (fontsReady) return
  fontsReady = true
  Font.register({
    family: 'Hanken',
    fonts: [
      { src: abs(hanken400), fontWeight: 400 },
      { src: abs(hanken400i), fontWeight: 400, fontStyle: 'italic' },
      { src: abs(hanken600), fontWeight: 600 },
      { src: abs(hanken700), fontWeight: 700 },
      { src: abs(hanken700i), fontWeight: 700, fontStyle: 'italic' },
    ],
  })
  Font.register({
    family: 'Playfair',
    fonts: [
      { src: abs(playfair400), fontWeight: 400 },
      { src: abs(playfair900), fontWeight: 900 },
    ],
  })
  Font.register({ family: 'Caprasimo', fonts: [{ src: abs(caprasimo400), fontWeight: 400 }] })
  Font.register({
    family: 'Cormorant',
    fonts: [
      { src: abs(cormorant600), fontWeight: 600 },
      { src: abs(cormorant600i), fontWeight: 600, fontStyle: 'italic' },
    ],
  })
  Font.register({
    family: 'Archivo',
    fonts: [
      { src: abs(archivo400), fontWeight: 400 },
      { src: abs(archivo400i), fontWeight: 400, fontStyle: 'italic' },
      { src: abs(archivo600), fontWeight: 600 },
      { src: abs(archivo700), fontWeight: 700 },
      { src: abs(archivo700i), fontWeight: 700, fontStyle: 'italic' },
    ],
  })
  Font.register({ family: 'Anton', fonts: [{ src: abs(anton400), fontWeight: 400 }] })
  Font.register({
    family: 'DMSans',
    fonts: [
      { src: abs(dmsans400), fontWeight: 400 },
      { src: abs(dmsans400i), fontWeight: 400, fontStyle: 'italic' },
      { src: abs(dmsans600), fontWeight: 600 },
      { src: abs(dmsans700), fontWeight: 700 },
      { src: abs(dmsans700i), fontWeight: 700, fontStyle: 'italic' },
    ],
  })
  Font.register({ family: 'Fredoka', fonts: [{ src: abs(fredoka600), fontWeight: 600 }] })
  // CFMOTO's plan sets every bold in SemiBold, so its bold (700) is Barlow's 600.
  Font.register({
    family: 'Barlow',
    fonts: [
      { src: abs(barlow400), fontWeight: 400 },
      { src: abs(barlow400i), fontWeight: 400, fontStyle: 'italic' },
      { src: abs(barlow600), fontWeight: 600 },
      { src: abs(barlow600i), fontWeight: 600, fontStyle: 'italic' },
      { src: abs(barlow600), fontWeight: 700 },
      { src: abs(barlow600i), fontWeight: 700, fontStyle: 'italic' },
    ],
  })
  // Its headings are ExtraBold, slanted (see Design.oblique).
  Font.register({ family: 'BarlowCondensed', fonts: [{ src: abs(barlowCondensed800), fontWeight: 800 }] })
  Font.register({ family: 'Baloo2', fonts: [{ src: abs(baloo800), fontWeight: 800 }] })
  Font.register({
    family: 'NunitoSans',
    fonts: [
      { src: abs(nunito400), fontWeight: 400 },
      { src: abs(nunito400i), fontWeight: 400, fontStyle: 'italic' },
      // Prime Pet's bold is heavier than Nunito Sans' Bold: its 700 is the ExtraBold.
      { src: abs(nunito800), fontWeight: 700 },
      { src: abs(nunito800i), fontWeight: 700, fontStyle: 'italic' },
    ],
  })
  // Whole words only, as in the originals.
  Font.registerHyphenationCallback((word) => [word])
}

// ─── The four designs ───────────────────────────────────────────────────────

interface Design {
  /** The text font. */
  body: 'Hanken' | 'Archivo' | 'DMSans' | 'Barlow' | 'NunitoSans'
  paper: string
  /** Body text. */
  text: string
  /** Bold lead-ins, labels and legend numbers. */
  strong: string
  muted: string
  /** Headings and video titles. */
  heading: string
  headingFont: 'Caprasimo' | 'Playfair' | 'Anton' | 'Fredoka' | 'BarlowCondensed' | 'Baloo2'
  headingWeight: number
  /** Page-1 headings and the creative's heading. */
  headingSize?: number
  /** The video numbers beside the titles. */
  numberSize?: number
  /** Headings, titles, tags and labels in capitals. */
  upper?: boolean
  /** Colour stops of the rules and heading bars (left to right), drawn as a gradient. */
  gradient?: string[]
  /** Colour stops of the heading bars, where they differ from the rule's. */
  barGradient?: string[]
  /** Colour stops of the filled tag. */
  tagGradient?: string[]
  /** Small bold capitals in the tags (Oluango, DermeVet). */
  capsTags?: boolean
  /** "Vídeo de referência" (default: strong) and the numbers in the page-1 legend (default: strong). */
  refColor?: string
  legendNumber?: string
  /** The titles in the page-1 legend (default: body text). */
  legendTitle?: string
  /** Page numbers in the heading font. */
  headingPageNumber?: boolean
  /** Page numbers as "02/05": the page large in the heading font, the total small in the accent (CFMOTO). */
  pageTotal?: boolean
  /** The video titles' size (default 17). */
  titleSize?: number
  /** Slanted tags, in italic capitals (CFMOTO). */
  slantTags?: boolean
  /** Square bullets in the needs table (CFMOTO). */
  squareBullets?: boolean
  /** A slanted accent bar under each page-1 heading (CFMOTO). */
  slantBar?: boolean
  /**
   * Headings, titles, numbers and tags slanted by this many degrees: CFMOTO's
   * plan slants upright letters, which are wider than the true italic's.
   */
  oblique?: number
  /** Type sizes, where they differ from the others' (Prime Pet). */
  sizes?: Partial<Sizes>
  /** The legend's purpose names (default: strong). */
  legendHead?: string
  /** A long video title wraps under itself, not under its number (Prime Pet). */
  titleHang?: boolean
  /** A video with no reference gets a card ("Roteiro original") in its frame's place (Prime Pet). */
  originalFrame?: boolean
  /** The needs table as a grid of pairs, each pair starting on one line (Prime Pet). */
  needsPairs?: boolean
  /** Tags drawn in their own colours, by name (Prime Pet's orange "Reserva"). */
  tagColours?: Record<string, { fill: string; text: string }>
  /** The legend's purposes in the order of the design's list (designLists), not largest first (Prime Pet). */
  legendInOrder?: boolean
  /** Spacing measured from this client's own plan, where it differs from the others'. */
  m?: Partial<Metrics>
  /** Video numbers, the underline under "Vídeo de referência", bullets. */
  accent: string
  bullet: string
  tagFill: string
  tagFillText: string
  tagLine: string
  tagLineText: string
  donut: string[]
  centre: string
  pageNumber: string
  rule: string
  /** Recording details: label and value colours (Espaço Luanda's sit on black). */
  detailLabel: string
  detailValue: string
  /** Colour of the row labels in the needs table. */
  needsLabel: string
  /** A short gold bar under each page-1 heading. */
  headingBar?: string
}

/** Type sizes, in points: the defaults are every design's but Prime Pet's. */
interface Sizes {
  summary: number
  note: number
  legendHead: number
  legendCount: number
  legendItems: number
  needs: number
  needsLabel: number
  para: number
  paraLineHeight: number
  tag: number
  refLabel: number
  /** The donut's number and "vídeos" under it. */
  centre: number
  centreLabel: number
}
const SIZES: Sizes = {
  summary: 10.8, note: 9.6, legendHead: 10.6, legendCount: 9.4, legendItems: 9.4, needs: 9.6, needsLabel: 10.4,
  para: 10.1, paraLineHeight: 1.485, tag: 8.4, refLabel: 8.4, centre: 24, centreLabel: 9.8,
}
const size = (d: { sizes?: Partial<Sizes> }, k: keyof Sizes) => d.sizes?.[k] ?? SIZES[k]

/** Spacing, in points. Every design but Oluango uses the defaults. */
interface Metrics {
  /** Letter spacing of the page-1 headings. */
  headingSpacing: number
  /** Above a page-1 heading (not the first) and below one. */
  headingTop: number
  headingBottom: number
  /** From the end of the header to the first heading. */
  contentTop: number
  bodyLineHeight: number
  noteTop: number
  /** The donut and legend row, below its heading. */
  donutRowTop: number
  legendLineHeight: number
  legendItemsTop: number
  legendGap: number
  needsLineHeight: number
  needsItemGap: number
  needsPadV: number
  needsColWidth: number
  needsLabelTop: number
  needsBulletTop: number
  donutTop: number
  donutRowBottom: number
  /** Space under the video text: shifts the centred text up. */
  textBottom: number
  /** Below "Porque funciona." */
  paraGap2: number
  /** Between the donut's number and "vídeos". */
  donutCentreGap: number
  /** Between two titles in a legend line. */
  legendSep: string
  needsTableTop: number
  /** A text taller than the frame grows up and down, staying centred on it. */
  centreTall: boolean
  /** Video blocks: below the title line, the tags and each paragraph. */
  titleBottom: number
  tagsBottom: number
  paraGap: number
  /** Between the number and the title. */
  numberGap: string
  refTop: number
  refMetaTop: number
  tagSpacing: number
  tagHeight: number
  tagGap: number
  /** The line under "Vídeo de referência". */
  refUnderline: number
  legendDot: number
  bulletSize: number
  /** Space right of the page-1 legend. */
  legendRight: number
  /** Space right of the body text, in from the page's margin. */
  textRight: number
  /** Where a video's text column starts (default 210), and space right of it (default textRight). */
  textLeft: number
  videoRight: number
  /** Between a page-1 heading and its slanted bar. */
  barTop: number
  /** Under each needs row, where it differs from the space above (needsPadV). */
  needsPadBottom: number
  /** The donut's column, left of the legend (default 154), and where in it the donut sits. */
  donutColWidth: number
  donutLeft: number
  /** The donut's radius and its hole's (default 58 and 31.5). */
  donutR: number
  donutHole: number
  /** Between the needs table's two columns (default 10). */
  needsColGap: number
  /** The needs table's row labels (default 76). */
  needsLabelWidth: number
  /** From a bullet's left edge to its text (default 13). */
  bulletGap: number
  /** The short bar under each page-1 heading (default 28 × 1.3, 7 below). */
  barWidth: number
  barHeight: number
  /** The plain tags: their padding either side, gap and text weight. */
  tagPadH: number
  /** Space right of the page-1 summary only. */
  summaryRight: number
  /** Between two legend items laid out as blocks (legendInOrder; default 10). */
  legendItemGap: number
  /** Between a legend purpose and its count (default 7). */
  legendCountGap: number
  /** The legend's dot to its purpose (default 7), and its items' indent (default 16). */
  legendDotGap: number
  legendItemsLeft: number
  /** The page number's top (heading-font page numbers; default 799). */
  pageTop: number
  /** A hanging video title: from the number's top to the title's. */
  titleTop: number
  titleLineHeight: number
}

const DESIGNS: Record<PlanTheme, Design> = {
  okulya: {
    body: 'Hanken', paper: '#FFFEFB', text: '#2A1810', strong: '#2A1810', muted: '#5E4A3B',
    heading: '#2A1810', headingFont: 'Caprasimo', headingWeight: 400,
    accent: '#EE9B22', bullet: '#EE9B22',
    tagFill: '#FFD48A', tagFillText: '#2A1810', tagLine: '#D9D2CC', tagLineText: '#2A1810',
    donut: ['#EE9B22', '#2A1810', '#A9D8EA', '#FFD48A', '#B9673A', '#7C97D6', '#5E4A3B'],
    centre: '#2A1810', pageNumber: '#5E4A3B', rule: '#E8E2DC',
    detailLabel: '#5E4A3B', detailValue: '#2A1810', needsLabel: '#2A1810',
  },
  bessangana: {
    body: 'Hanken', paper: '#FFFEFB', text: '#2A1D12', strong: '#2A1D12', muted: '#5E4A3B',
    heading: '#2A1D12', headingFont: 'Playfair', headingWeight: 900,
    accent: '#DC9E2C', bullet: '#DC9E2C',
    tagFill: '#F8D98E', tagFillText: '#2A1D12', tagLine: '#D9D2CC', tagLineText: '#2A1D12',
    donut: ['#DC9E2C', '#2A1D12', '#B9673A', '#8A5A1C', '#F8D98E', '#5E4A3B', '#C9A35A'],
    centre: '#2A1D12', pageNumber: '#5E4A3B', rule: '#E8E2DC',
    detailLabel: '#5E4A3B', detailValue: '#2A1D12', needsLabel: '#2A1D12',
  },
  'espaco-luanda': {
    body: 'Hanken', paper: '#FFFFFF', text: '#1E1E1E', strong: '#111111', muted: '#62605D',
    heading: '#111111', headingFont: 'Playfair', headingWeight: 900,
    accent: '#E8632F', bullet: '#E8632F',
    tagFill: '#E8632F', tagFillText: '#FFFFFF', tagLine: '#C9A35A', tagLineText: '#111111',
    donut: ['#111111', '#E8632F', '#8A6A2F', '#C9A35A', '#A8401B', '#62605D', '#E0B98A'],
    centre: '#C9A35A', pageNumber: '#C9A35A', rule: '#E6E4E1',
    detailLabel: '#8F8A84', detailValue: '#FFFFFF', needsLabel: '#111111',
    headingBar: '#C9A35A',
  },
  'sra-tasca': {
    body: 'Hanken', paper: '#FFFFFF', text: '#1D2333', strong: '#1D2333', muted: '#5A6380',
    heading: '#1A2F6E', headingFont: 'Playfair', headingWeight: 900,
    accent: '#C9A35A', bullet: '#C9A35A',
    tagFill: '#1A2F6E', tagFillText: '#FFFFFF', tagLine: '#C9A35A', tagLineText: '#1A2F6E',
    donut: ['#1A2F6E', '#2E4DA0', '#7C97D6', '#5B86D6', '#C9A35A', '#5A6380', '#B7C6EA'],
    centre: '#C9A35A', pageNumber: '#C9A35A', rule: '#E3E6EE',
    detailLabel: '#5A6380', detailValue: '#1A2F6E', needsLabel: '#1A2F6E',
  },
  // Measured from Oluango Rentals' plan (December 2026): Archivo and Anton,
  // a yellow-orange-red gradient for the rules, bars and filled tags.
  oluango: {
    body: 'Archivo', paper: '#FFFFFF', text: '#141414', strong: '#141414', muted: '#5F5B57',
    heading: '#0F0F0F', headingFont: 'Anton', headingWeight: 400, headingSize: 17, numberSize: 32, upper: true,
    accent: '#F07A2A', bullet: '#F07A2A',
    tagFill: '#F07A2A', tagFillText: '#FFFFFF', tagLine: '#E8A33A', tagLineText: '#0F0F0F',
    gradient: ['#F5C23B', '#F07A2A', '#E0362B'], tagGradient: ['#F07A2A', '#E0372C'], capsTags: true, refColor: '#0F0F0F', legendNumber: '#0F0F0F',
    donut: ['#F07A2A', '#111111', '#E0392B', '#F5C23B', '#8A3B12', '#5F5B57', '#F3A534'],
    centre: '#F07A2A', pageNumber: '#F07A2A', rule: '#E4E2E0', headingPageNumber: true,
    detailLabel: '#5F5B57', detailValue: '#141414', needsLabel: '#141414', legendTitle: '#5F5B57',
    m: {
      headingSpacing: 0.32, headingTop: 9.1, headingBottom: 12.9, contentTop: 29.8, bodyLineHeight: 1.528, noteTop: 5.5,
      donutRowTop: -2.1, donutTop: 3.3, donutRowBottom: 3.6, donutCentreGap: 8.4, needsTableTop: -1.6, centreTall: true,
      legendSep: '\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0 ', legendLineHeight: 1.117, legendItemsTop: 3, legendGap: 5.7,
      needsLineHeight: 1.2, needsItemGap: 3.5, needsPadV: 6.3, needsColWidth: 214.5, needsLabelTop: 0.8, needsBulletTop: 4.3,
      titleBottom: 0, tagsBottom: 12.8, paraGap: 9.8, paraGap2: 9, textBottom: 6.2,
      numberGap: '\u00a0\u00a0\u00a0', refTop: 7.6, refMetaTop: 1.4, tagSpacing: 0.47, tagHeight: 17, tagGap: 4.9, refUnderline: 1.5,
    },
  },
  // Measured from DermeVet's plan (December 2026): Fredoka and DM Sans, a
  // dark-teal-to-mint gradient rule, teal tags, pink bullets.
  dermevet: {
    body: 'DMSans', paper: '#FFFFFF', text: '#1D2B30', strong: '#1D2B30', muted: '#5F5B57',
    heading: '#0B3C49', headingFont: 'Fredoka', headingWeight: 600, headingSize: 18, numberSize: 34,
    accent: '#0F8B8D', bullet: '#F4A6A0',
    tagFill: '#0F8B8D', tagFillText: '#FFFFFF', tagLine: '#7FD1C3', tagLineText: '#0B3C49', capsTags: true,
    gradient: ['#0B3C49', '#0F8B8D', '#7FD1C3'], barGradient: ['#0F8B8D', '#7FD1C3'],
    donut: ['#0F8B8D', '#0B3C49', '#7FD1C3', '#F4A6A0', '#5FA8A0', '#5F5B57', '#B9E4DC'],
    centre: '#0F8B8D', pageNumber: '#0F8B8D', rule: '#DDDDDD', headingPageNumber: true,
    detailLabel: '#5F5B57', detailValue: '#1D2B30', needsLabel: '#1D2B30', legendTitle: '#5F5B57',
    refColor: '#0B3C49', legendNumber: '#0B3C49', originalFrame: true,
    m: {
      legendDot: 9.7, legendRight: 34, donutTop: 13.4, bulletSize: 4.5, textRight: 3.2,
      contentTop: 37.5, headingBottom: 14.3, bodyLineHeight: 1.593, headingTop: 12.5,
      legendLineHeight: 1.277, legendItemsTop: 2.4, legendGap: 6.3, noteTop: 5.3, donutRowTop: -0.3, needsTableTop: 0.9, donutRowBottom: 1.5,
      titleBottom: 5, tagsBottom: 11.5, paraGap2: 9.8, textBottom: 3,
      needsColWidth: 214.5, needsLineHeight: 1.45, needsItemGap: 4.1, needsPadV: 5.8, needsLabelTop: 0.7,
      tagHeight: 18.7, tagGap: 5, tagSpacing: 0.43, refUnderline: 1.6, refMetaTop: -0.8,
    },
  },
  // Measured from Prime Pet's plan (December 2026): Baloo 2 and Nunito Sans,
  // dark green and lime. Not a client of its own: DermeVet's plans can be
  // exported in it, from the builder's toggle.
  primepet: {
    body: 'NunitoSans', paper: '#FFFFFF', text: '#1C2A1C', strong: '#1E4A1E', muted: '#667066',
    heading: '#1E4A1E', headingFont: 'Baloo2', headingWeight: 800, headingSize: 18, numberSize: 34, titleSize: 18,
    accent: '#8DC63F', bullet: '#8DC63F', headingBar: '#8DC63F',
    tagFill: '#1E4A1E', tagFillText: '#FFFFFF', tagLine: '#8DC63F', tagLineText: '#1E4A1E',
    donut: ['#1E4A1E', '#8DC63F', '#3F7F2A', '#C5E39A', '#F2B43C', '#667066', '#A8D46F'],
    centre: '#1E4A1E', pageNumber: '#5E9E24', rule: '#DFE6D6', headingPageNumber: true,
    detailLabel: '#667066', detailValue: '#1E4A1E', needsLabel: '#1E4A1E', legendTitle: '#667066', legendHead: '#1C2A1C',
    refColor: '#1C2A1C', legendNumber: '#1C2A1C', titleHang: true, originalFrame: true, legendInOrder: true, needsPairs: true,
    tagColours: { Reserva: { fill: '#F2B43C', text: '#1E4A1E' } },
    sizes: {
      summary: 10.39, note: 9.19, legendHead: 10.39, legendCount: 9, legendItems: 9, needs: 9.3, needsLabel: 10.2,
      para: 9.9, paraLineHeight: 1.444, tag: 8, refLabel: 8.4, centre: 26, centreLabel: 9,
    },
    m: {
      // Page 1: headings and summary.
      contentTop: 16.6, headingTop: 8.8, headingBottom: 8.9, barTop: -1.9, barWidth: 30, barHeight: 3.8,
      bodyLineHeight: 1.48, summaryRight: 12, noteTop: 5.3,
      // Page 1: the donut and its legend.
      donutRowTop: 0, donutTop: 25.1, donutLeft: -4, donutColWidth: 144, donutR: 56, donutHole: 30.2, donutCentreGap: 6.3,
      legendDot: 9, legendDotGap: 6, legendItemsLeft: 15, legendItemsTop: 2.2, legendLineHeight: 1.333, legendGap: 5.2,
      legendItemGap: 10, legendRight: 0,
      // Page 1: the needs table.
      needsTableTop: 0.2, needsPadV: 5.95, needsPadBottom: 7.25, needsLabelWidth: 72, needsLabelTop: 0.6,
      needsColWidth: 216.7, needsColGap: 14.7, needsLineHeight: 1.29, needsItemGap: 5.2, bulletSize: 4.8, bulletGap: 12,
      // The videos.
      textLeft: 208, videoRight: 10, textBottom: 18.7, centreTall: true,
      titleTop: 17.3, titleLineHeight: 1.083, titleBottom: 12.7,
      tagHeight: 18.7, tagPadH: 9.7, tagGap: 6, tagsBottom: 10.3, paraGap: 8.1,
      refTop: 5.7, refMetaTop: -1, refUnderline: 1.6, pageTop: 795.4,
    },
  },
  // Measured from CFMOTO Angola's plan (December 2026): Barlow and Barlow
  // Condensed ExtraBold Italic, a deep blue and near-black, slanted tags.
  cfmoto: {
    body: 'Barlow', paper: '#FFFFFF', text: '#1A1A1A', strong: '#111111', muted: '#5F5B57',
    heading: '#0F0F0F', headingFont: 'BarlowCondensed', headingWeight: 800, headingSize: 19, numberSize: 36, titleSize: 19, upper: true,
    accent: '#0A4D8C', bullet: '#0A4D8C',
    tagFill: '#0A4D8C', tagFillText: '#FFFFFF', tagLine: '#111111', tagLineText: '#111111', slantTags: true,
    squareBullets: true, slantBar: true, pageTotal: true, oblique: 12,
    donut: ['#0A4D8C', '#0F0F0F', '#7A8590', '#9DC3E6', '#3F7FBF', '#5F5B57', '#C9DDF0'],
    centre: '#0A4D8C', pageNumber: '#0A4D8C', rule: '#DDDDDD',
    detailLabel: '#5F5B57', detailValue: '#1A1A1A', needsLabel: '#1A1A1A', legendTitle: '#5F5B57',
    refColor: '#111111', legendNumber: '#111111',
    m: {
      legendDot: 9.7, legendRight: 20, donutTop: 11.9, bulletSize: 4.5, textRight: 3.2,
      contentTop: 40.3, headingBottom: 12.9, bodyLineHeight: 1.528, headingTop: 11.8, headingSpacing: 0.1,
      legendLineHeight: 1.277, legendItemsTop: 3.4, legendGap: 5.6, noteTop: 7.2, donutRowTop: -0.4, needsTableTop: 0.5, donutRowBottom: 1,
      legendSep: '\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0 ',
      titleBottom: 4.2, tagsBottom: 12.6, paraGap2: 9.8, textBottom: 3, donutCentreGap: 4.5,
      needsColWidth: 214.5, needsLineHeight: 1.45, needsItemGap: 3.4, needsPadV: 6.65, needsPadBottom: 4.05, needsLabelTop: 0.7,
      tagHeight: 18.75, tagGap: 4.9, tagSpacing: 0.43, refUnderline: 1.5, refMetaTop: -0.8, barTop: 4,
    },
  },
}

// ─── Input ──────────────────────────────────────────────────────────────────

export interface PdfVideo {
  position: number
  title: string
  purpose: string
  subject: string
  idea: string
  why: string
  needs: string
  account: string
  metric: string
  link: string
  /** The frame as a data URL, or null for a blank box. */
  frame: string | null
  /** 'creative': the plan's image or carousel, on its own page after the videos. */
  kind?: 'video' | 'creative'
  /** The picture's own size: the creative's frame takes its shape. */
  frameWidth?: number
  frameHeight?: number
  /** The creative's post: a carousel shows how many pictures it has. */
  mediaType?: 'image' | 'carousel' | 'video'
  slides?: number
}

export interface PdfPlan {
  theme: PlanTheme
  clientName: string
  /** yyyy-MM-01 */
  month: string
  recordingDate: string | null
  time: string
  location: string
  videographer: string
  summary: string
  note: string
  needs: PlanNeeds | null
  videos: PdfVideo[]
  /** The LinkedIn posts with anything in them, for the last page. */
  linkedin?: { title: string; description: string }[]
}

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']

/** "Segunda, 7 de dezembro" */
const recordingLabel = (iso: string | null) => {
  if (!iso) return ''
  const [y, m, d] = iso.split('-').map(Number)
  const day = new Date(y, m - 1, d)
  return `${WEEKDAYS[day.getDay()]}, ${d} de ${MONTHS[m - 1]}`
}
const monthLabel = (iso: string) => {
  const [y, m] = iso.split('-').map(Number)
  return `${MONTHS[m - 1]} de ${y}`
}

/** "(vídeo 2)", "(vídeos 1 e 2)", "(vídeos 1, 4, 6 e 8)" */
const videosLabel = (ns: number[], total: number) => {
  if (!ns.length) return ''
  // Every video of the plan.
  if (total > 2 && new Set(ns).size >= total) return '(todos os vídeos)'
  if (ns.length === 1) return `(vídeo ${ns[0]})`
  return `(vídeos ${ns.slice(0, -1).join(', ')} e ${ns[ns.length - 1]})`
}

/** Text with anything in quotes set in italics, as the on-screen lines are. */
function withQuotes(text: string): ReactNode[] {
  // Punctuation right after a quote stays with it, so a line never breaks
  // between the two.
  const parts = text.split(/("[^"]+"[.,;:!?]?|“[^”]+”[.,;:!?]?)/g)
  return parts.map((p, i) =>
    /^["“]/.test(p) ? (
      <Text key={i} style={{ fontStyle: 'italic' }}>
        {p}
      </Text>
    ) : (
      p
    ),
  )
}

// ─── Pieces ─────────────────────────────────────────────────────────────────

const X0 = 51
const X1 = 544

function Donut({ d, groups, total }: { d: Design; groups: { count: number }[]; total: number }) {
  const R = d.m?.donutR ?? 58
  const r = d.m?.donutHole ?? 31.5
  const c = 60
  // Each segment's start, clockwise from the top.
  const starts = groups.map((_, i) => -Math.PI / 2 + (groups.slice(0, i).reduce((n, g) => n + g.count, 0) / total) * Math.PI * 2)
  const paths = groups.map((g, i) => {
    const sweep = (g.count / total) * Math.PI * 2
    const a0 = starts[i]
    const a1 = a0 + sweep
    const large = sweep > Math.PI ? 1 : 0
    const p = (rad: number, a: number) => `${(c + rad * Math.cos(a)).toFixed(2)} ${(c + rad * Math.sin(a)).toFixed(2)}`
    // A whole ring, when there is only one purpose.
    if (groups.length === 1) {
      return <Circle key={i} cx={c} cy={c} r={(R + r) / 2} stroke={d.donut[0]} strokeWidth={R - r} fill="none" />
    }
    const path = `M ${p(R, a0)} A ${R} ${R} 0 ${large} 1 ${p(R, a1)} L ${p(r, a1)} A ${r} ${r} 0 ${large} 0 ${p(r, a0)} Z`
    return <Path key={i} d={path} fill={d.donut[i % d.donut.length]} stroke={d.paper} strokeWidth={2.2} />
  })
  return (
    <View style={{ width: 120, height: 120, position: 'relative' }}>
      <Svg width={120} height={120} viewBox="0 0 120 120">
        {paths}
      </Svg>
      <View style={{ position: 'absolute', top: 0, left: 0, width: 120, height: 120, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontFamily: d.headingFont, fontWeight: d.headingWeight, fontSize: size(d, 'centre'), color: d.centre, lineHeight: 1, ...slant(d) }}>
          {total}
        </Text>
        <Text style={{ fontFamily: d.body, fontSize: size(d, 'centreLabel'), color: d.muted, marginTop: d.m?.donutCentreGap ?? 4 }}>vídeos</Text>
      </View>
    </View>
  )
}

/** A left-to-right gradient strip: Oluango's rules, heading bars and tags. */
function Gradient({ stops, width, height, radius = 0 }: { stops: string[]; width: number; height: number; radius?: number }) {
  const id = `g${stops.join('').replace(/#/g, '')}${width}x${height}`
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
          {stops.map((c, i) => (
            <Stop key={i} offset={i / (stops.length - 1)} stopColor={c} />
          ))}
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={width} height={height} rx={radius} ry={radius} fill={`url(#${id})`} />
    </Svg>
  )
}

/** A heading and the short bar under it, where the design has one. */
function HeadingTitle({ d, children }: { d: Design; children: string }) {
  return (
    <>
      <Text style={{ fontFamily: d.headingFont, fontWeight: d.headingWeight, fontSize: d.headingSize ?? 16, letterSpacing: d.m?.headingSpacing ?? 0, color: d.heading, ...slant(d) }}>
        {d.upper ? children.toUpperCase() : children}
      </Text>
      {d.slantBar ? (
        <View style={{ marginTop: d.m?.barTop ?? 4, marginLeft: -0.5 }}>
          <Svg width={41} height={3} viewBox="0 0 41 3">
            <Path d="M 1.1 0 L 40.85 0 L 39.75 3 L 0 3 Z" fill={d.accent} />
          </Svg>
        </View>
      ) : d.gradient ? (
        <View style={{ marginTop: 1 }}>
          <Gradient stops={d.barGradient ?? d.gradient} width={34} height={4} />
        </View>
      ) : d.headingBar ? (
        <View
          style={{
            width: d.m?.barWidth ?? 28, height: d.m?.barHeight ?? 1.3, backgroundColor: d.headingBar, marginTop: d.m?.barTop ?? 7,
            borderRadius: d.m?.barHeight ? d.m.barHeight / 2 : 0,
          }}
        />
      ) : null}
    </>
  )
}

function Heading({ d, children, first }: { d: Design; children: string; first?: boolean }) {
  return (
    <View style={{ marginTop: first ? 0 : d.m?.headingTop ?? 20, marginBottom: d.m?.headingBottom ?? 10 }}>
      <HeadingTitle d={d}>{children}</HeadingTitle>
    </View>
  )
}

function Details({ d, plan }: { d: Design; plan: PdfPlan }) {
  const cols = [
    ['Gravação', recordingLabel(plan.recordingDate)],
    ['Hora', plan.time],
    ['Local', plan.location],
  ].filter(([, v]) => v)
  const label = { fontFamily: d.body, fontSize: plan.theme === 'espaco-luanda' ? 8.5 : 9, color: d.detailLabel, marginBottom: plan.theme === 'espaco-luanda' ? 4 : 6 }
  const value = { fontFamily: d.body, fontWeight: 600, fontSize: 11, color: d.detailValue }
  return (
    <View style={{ flexDirection: 'row', paddingLeft: X0, paddingRight: 595.28 - X1 }}>
      {cols.map(([l, v]) => (
        <View key={l} style={{ marginRight: 40 }}>
          <Text style={label}>{l}</Text>
          <Text style={value}>{v}</Text>
        </View>
      ))}
      {plan.videographer ? (
        <View style={{ marginLeft: 'auto' }}>
          <Text style={label}>Videógrafo</Text>
          <Text style={value}>{plan.videographer}</Text>
        </View>
      ) : null}
    </View>
  )
}

/**
 * Oluango's and DermeVet's recording details: four fixed columns of capital
 * labels over a gradient rule, with "a confirmar" for anything not set yet.
 */
function RuledDetails({
  d, plan, x, top, valueGap, ruleTop, spacing, rule, labelSize = 7.5, valueSize = 11, tbc,
}: {
  d: Design
  plan: PdfPlan
  /** Where the four columns start. */
  x: [number, number, number, number]
  top: number
  valueGap: number
  ruleTop: number
  spacing: number
  /** A solid rule, where the design's isn't its gradient. */
  rule?: { color: string; height: number }
  labelSize?: number
  valueSize?: number
  /** What a detail not set yet says (default "A confirmar"). */
  tbc?: string
}) {
  const later = tbc ?? 'A confirmar'
  const cols: [string, string, number][] = [
    ['Gravação', recordingLabel(plan.recordingDate) || (tbc ?? 'Data a confirmar'), x[0]],
    ['Hora', plan.time || later, x[1]],
    ['Local', plan.location || later, x[2]],
    ['Videógrafo', plan.videographer || later, x[3]],
  ]
  return (
    <>
      {cols.map(([l, v, left]) => (
        <View key={l} style={{ position: 'absolute', top, left }}>
          <Text style={{ fontFamily: d.body, fontSize: labelSize, letterSpacing: spacing, color: d.detailLabel }}>{l.toUpperCase()}</Text>
          <Text style={{ fontFamily: d.body, fontWeight: 700, fontSize: valueSize, color: d.detailValue, marginTop: valueGap }}>{v}</Text>
        </View>
      ))}
      <View style={{ position: 'absolute', top: ruleTop, left: X0 }}>
        {rule ? (
          <View style={{ width: X1 - X0, height: rule.height, backgroundColor: rule.color }} />
        ) : (
          <Gradient stops={d.gradient ?? [d.accent, d.accent]} width={X1 - X0} height={4} />
        )}
      </View>
    </>
  )
}

/** Prime Pet's header, measured from its plan. */
const PP = {
  logoTop: 33.8, logoLeft: 45.8, logoSize: 86.2, nameTop: 31.9, nameLeft: 146, subtitleTop: 92.1, subtitleLeft: 147, subtitleSpacing: 0.085,
  detailsTop: 141, valueGap: 5.2, labelSpacing: 0.9,
}

/** CFMOTO's header and page numbers, measured from its plan. */
const CF = {
  logoTop: 34.5, logoLeft: 53.2, logoSpacing: -1.85, angolaTop: 68.5, angolaLeft: 208, angolaSpacing: 1.2, subtitleTop: 105.5, subtitleSpacing: 1.63, detailsTop: 141, valueGap: 5.2, labelSpacing: 0.67,
  pageTop: 790, totalTop: 800, totalWidth: 12.5,
}

/** DermeVet's header, measured from its plan. */
const DV = { logoSpacing: -0.4, logoTop: 39.2, subtitleTop: 104.1, subtitleSpacing: 1.6, detailsTop: 140.3, valueGap: 5.2, labelSpacing: 0.67 }

function InnoWebStacked({ white }: { white?: boolean }) {
  return (
    <Image
      src={abs(white ? '/streamline/innoweb-stacked-white.png' : '/streamline/innoweb-stacked.png')}
      style={{ position: 'absolute', top: 45, left: X1 - 111, width: 111, height: 76 }}
    />
  )
}

function SraTascaBadge() {
  const scallops = Array.from({ length: 30 }, (_, i) => {
    const a = (i / 30) * Math.PI * 2
    return <Circle key={i} cx={34 + 30.5 * Math.cos(a)} cy={34 + 30.5 * Math.sin(a)} r={3.6} fill="#5B86D6" />
  })
  return (
    <View style={{ position: 'absolute', top: 38, left: X0, width: 68, height: 68 }}>
      <Svg width={68} height={68} viewBox="0 0 68 68">
        {scallops}
        <Circle cx={34} cy={34} r={30.5} fill="#5B86D6" />
        <Circle cx={34} cy={34} r={29} fill="#FFFFFF" />
        <Circle cx={34} cy={34} r={28} fill="#1A2F6E" />
        <Circle cx={34} cy={34} r={24.5} fill="none" stroke="#FFFFFF" strokeWidth={0.9} strokeDasharray="0.9 1.8" />
      </Svg>
      <View style={{ position: 'absolute', top: 0, left: 0, width: 68, height: 68, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontFamily: 'Playfair', fontSize: 23, color: '#FFFFFF', lineHeight: 1 }}>ST</Text>
      </View>
    </View>
  )
}

/** Page 1's header, different for every client. Ends where the details row starts. */
function Header({ d, plan }: { d: Design; plan: PdfPlan }) {
  const subtitle = `Plano de conteúdo, ${monthLabel(plan.month)}`
  switch (plan.theme) {
    case 'okulya':
    case 'bessangana':
      return (
        <View style={{ height: 149, position: 'relative' }}>
          {plan.theme === 'bessangana' ? (
            <Image src={abs('/streamline/bessangana.png')} style={{ position: 'absolute', top: 40, left: 47, width: 194, height: 58 }} />
          ) : (
            <Text style={{ position: 'absolute', top: 44, left: X0, fontFamily: 'Caprasimo', fontSize: 40, color: d.heading }}>
              {plan.clientName}
            </Text>
          )}
          <Text style={{ position: 'absolute', top: 101, left: X0, fontFamily: 'Hanken', fontSize: 12.5, color: d.muted }}>{subtitle}</Text>
          <InnoWebStacked />
        </View>
      )
    case 'sra-tasca':
      return (
        <View style={{ height: 149, position: 'relative' }}>
          <SraTascaBadge />
          <Text style={{ position: 'absolute', top: 36, left: 131, fontFamily: 'Playfair', fontSize: 34, color: '#1A2F6E' }}>
            {plan.clientName}
          </Text>
          <Text style={{ position: 'absolute', top: 85, left: 133, fontFamily: 'Cormorant', fontWeight: 600, fontSize: 8, letterSpacing: 3.1, color: '#C9A35A' }}>
            RESTAURANTE LUANDA
          </Text>
          <Text style={{ position: 'absolute', top: 108, left: X0, fontFamily: 'Cormorant', fontWeight: 600, fontStyle: 'italic', fontSize: 15, color: d.muted }}>
            {subtitle}
          </Text>
          <InnoWebStacked />
        </View>
      )
    case 'oluango':
      return (
        <View style={{ height: 191, position: 'relative' }}>
          <Image src={abs('/streamline/oluango.png')} style={{ position: 'absolute', top: 39.8, left: X0, width: 200.2, height: 64.3 }} />
          <Text style={{ position: 'absolute', top: 118, left: X0, fontFamily: 'Archivo', fontWeight: 600, fontSize: 10, letterSpacing: 1.6, color: d.accent }}>
            {subtitle.toUpperCase()}
          </Text>
          <InnoWebStacked />
          <RuledDetails d={d} plan={plan} x={[X0, 189.6, 303.1, 450.6]} top={150.2} valueGap={5.2} ruleTop={187} spacing={0.67} />
        </View>
      )
    case 'dermevet':
      // The name is set in type, as in the original: "Derme" dark, "Vet" teal.
      return (
        <View style={{ height: 185, position: 'relative' }}>
          <Text style={{ position: 'absolute', top: DV.logoTop, left: X0, fontFamily: 'Fredoka', fontWeight: 600, fontSize: 46, letterSpacing: DV.logoSpacing, color: d.heading }}>
            Derme<Text style={{ color: d.accent }}>Vet</Text>
          </Text>
          <Text style={{ position: 'absolute', top: DV.subtitleTop, left: X0, fontFamily: 'DMSans', fontWeight: 600, fontSize: 10, letterSpacing: DV.subtitleSpacing, color: d.accent }}>
            {subtitle.toUpperCase()}
          </Text>
          <InnoWebStacked />
          <RuledDetails d={d} plan={plan} x={[X0, 225.6, 299.3, 448]} top={DV.detailsTop} valueGap={DV.valueGap} ruleTop={181} spacing={DV.labelSpacing} />
        </View>
      )
    case 'cfmoto':
      // The name is set in type, as in the original: "CFMOTO" large, "ANGOLA" small in blue.
      return (
        <View style={{ height: 182.2, position: 'relative' }}>
          <Text style={{ position: 'absolute', top: CF.logoTop, left: CF.logoLeft, fontFamily: 'BarlowCondensed', fontWeight: 800, fontSize: 54, letterSpacing: CF.logoSpacing, color: d.strong, ...slant(d) }}>
            CFMOTO
          </Text>
          <Text style={{ position: 'absolute', top: CF.angolaTop, left: CF.angolaLeft, fontFamily: 'BarlowCondensed', fontWeight: 800, fontSize: 20, letterSpacing: CF.angolaSpacing, color: d.accent, ...slant(d) }}>
            ANGOLA
          </Text>
          <Text style={{ position: 'absolute', top: CF.subtitleTop, left: X0, fontFamily: 'Barlow', fontWeight: 600, fontSize: 10, letterSpacing: CF.subtitleSpacing, color: d.accent }}>
            {subtitle.toUpperCase()}
          </Text>
          <InnoWebStacked />
          <RuledDetails
            d={d} plan={plan} x={[X0, 215, 288.9, 458.4]} top={CF.detailsTop} valueGap={CF.valueGap} ruleTop={179.2}
            spacing={CF.labelSpacing} rule={{ color: d.strong, height: 3 }}
          />
        </View>
      )
    case 'primepet':
      return (
        <View style={{ height: 184.5, position: 'relative' }}>
          <Image src={abs('/streamline/primepet.png')} style={{ position: 'absolute', top: PP.logoTop, left: PP.logoLeft, width: PP.logoSize, height: PP.logoSize }} />
          <Text style={{ position: 'absolute', top: PP.nameTop, left: PP.nameLeft, fontFamily: 'Baloo2', fontWeight: 800, fontSize: 40, color: d.heading }}>
            {plan.clientName}
          </Text>
          <Text style={{ position: 'absolute', top: PP.subtitleTop, left: PP.subtitleLeft, fontFamily: 'NunitoSans', fontSize: 12, letterSpacing: PP.subtitleSpacing, color: d.pageNumber }}>
            {subtitle}
          </Text>
          <InnoWebStacked />
          <RuledDetails
            d={d} plan={plan} x={[X0, 212.6, 281, 475.3]} top={PP.detailsTop} valueGap={PP.valueGap} ruleTop={181.5}
            spacing={PP.labelSpacing} rule={{ color: d.accent, height: 3 }} labelSize={7.6} valueSize={10.6} tbc="Por confirmar"
          />
        </View>
      )
    case 'espaco-luanda':
      return (
        <View style={{ position: 'relative' }}>
          <View style={{ backgroundColor: '#0D0D0D', height: 212, position: 'relative' }}>
            <Image src={abs('/streamline/espaco-luanda.png')} style={{ position: 'absolute', top: 36, left: 46, width: 92, height: 92 }} />
            <Text style={{ position: 'absolute', top: 41, left: 156, fontFamily: 'Playfair', fontSize: 36, color: '#FFFFFF' }}>
              {plan.clientName}
            </Text>
            <Text style={{ position: 'absolute', top: 97, left: 156, fontFamily: 'Cormorant', fontWeight: 600, fontStyle: 'italic', fontSize: 14, color: '#C9A35A' }}>
              {subtitle}
            </Text>
            <InnoWebStacked white />
            <View style={{ position: 'absolute', top: 156, left: 0, right: 0 }}>
              <Details d={d} plan={plan} />
            </View>
          </View>
          <View style={{ flexDirection: 'row', height: 3 }}>
            <View style={{ width: 417, backgroundColor: '#E8632F' }} />
            <View style={{ flex: 1, backgroundColor: '#C9A35A' }} />
          </View>
        </View>
      )
  }
}

function Tag({ d, filled, children }: { d: Design; filled: boolean; children: string }) {
  if (d.slantTags) {
    // CFMOTO: a slanted box (the shape only; the italic text stays upright in its own font).
    return (
      <View style={{ height: d.m?.tagHeight ?? 18.75, paddingHorizontal: 9.3, justifyContent: 'center', marginRight: d.m?.tagGap ?? 4.9, position: 'relative' }}>
        <View
          style={{
            position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, transform: 'skewX(-10deg)',
            backgroundColor: filled ? d.tagFill : 'transparent', borderWidth: filled ? 0 : 0.75, borderColor: d.tagLine,
          }}
        />
        <Text style={{ fontFamily: d.body, fontWeight: 700, fontSize: 7.2, letterSpacing: d.m?.tagSpacing ?? 0.5, color: filled ? d.tagFillText : d.tagLineText, ...slant(d) }}>
          {children.toUpperCase()}
        </Text>
      </View>
    )
  }
  if (d.capsTags) {
    // Oluango and DermeVet: small capitals; Oluango's filled tag is a gradient pill.
    const gradient = filled && d.tagGradient
    return (
      <View
        style={{
          height: d.m?.tagHeight ?? 17,
          paddingHorizontal: 9.4,
          borderRadius: (d.m?.tagHeight ?? 17) / 2,
          borderWidth: filled ? 0 : 0.75,
          borderColor: filled ? d.tagFill : d.tagLine,
          backgroundColor: filled && !gradient ? d.tagFill : 'transparent',
          justifyContent: 'center',
          marginRight: d.m?.tagGap ?? 4.9,
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {gradient ? (
          <Svg style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} viewBox="0 0 100 17" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="tagfill" x1="0" y1="0" x2="1" y2="0">
                {d.tagGradient!.map((c, i) => (
                  <Stop key={i} offset={i / (d.tagGradient!.length - 1)} stopColor={c} />
                ))}
              </LinearGradient>
            </Defs>
            <Rect x={0} y={0} width={100} height={17} fill="url(#tagfill)" />
          </Svg>
        ) : null}
        <Text style={{ fontFamily: d.body, fontWeight: 700, fontSize: 7.2, letterSpacing: d.m?.tagSpacing ?? 0.5, color: filled ? d.tagFillText : d.tagLineText }}>
          {children.toUpperCase()}
        </Text>
      </View>
    )
  }
  const own = d.tagColours?.[children]
  return (
    <View
      style={{
        height: d.m?.tagHeight ?? 20,
        paddingHorizontal: d.m?.tagPadH ?? 9,
        borderRadius: (d.m?.tagHeight ?? 20) / 2,
        borderWidth: 0.75,
        borderColor: own ? own.fill : filled ? d.tagFill : d.tagLine,
        backgroundColor: own ? own.fill : filled ? d.tagFill : 'transparent',
        justifyContent: 'center',
        marginRight: d.m?.tagGap ?? 6,
      }}
    >
      <Text style={{ fontFamily: d.body, fontWeight: d.sizes ? 700 : 600, fontSize: size(d, 'tag'), color: own ? own.text : filled ? d.tagFillText : d.tagLineText }}>
        {children}
      </Text>
    </View>
  )
}

/** The video frame's box: 9:16, as every reel is. */
const FRAME_W = 131
const FRAME_H = 232

/**
 * The frame's box. A video's is always 9:16 (its cover is cut to fit). The
 * creative's takes its own picture's shape, never cut or squeezed: as wide as
 * a video frame, or as tall as one for a picture taller than 9:16.
 */
function frameBox(v: PdfVideo): { w: number; h: number; cover: boolean } {
  if (v.kind !== 'creative') return { w: FRAME_W, h: FRAME_H, cover: true }
  // Unknown size (no picture yet): Instagram's usual 4:5 portrait.
  const ratio = v.frameWidth && v.frameHeight ? v.frameWidth / v.frameHeight : 4 / 5
  const h = FRAME_W / ratio
  if (h <= FRAME_H) return { w: FRAME_W, h: Math.round(h * 10) / 10, cover: false }
  return { w: Math.round(FRAME_H * ratio * 10) / 10, h: FRAME_H, cover: false }
}

/** The plan's LinkedIn posts: a heading as the creative's, then each post's number, title and description. */
function LinkedInPosts({ d, posts }: { d: Design; posts: { title: string; description: string }[] }) {
  return (
    <View>
      <HeadingTitle d={d}>LinkedIn</HeadingTitle>
      <View style={{ marginTop: 16 }}>
        {posts.map((p, i) => (
          <View key={i} wrap={false} style={{ flexDirection: 'row', marginTop: i === 0 ? 0 : 13 }}>
            <Text
              style={{ width: 28, marginTop: -6.9, fontFamily: d.headingFont, fontWeight: d.headingWeight, fontSize: 20, lineHeight: 1, color: d.accent, ...slant(d) }}
            >
              {i + 1}
            </Text>
            <View style={{ flex: 1 }}>
              {p.title.trim() ? (
                <Text style={{ fontFamily: d.headingFont, fontWeight: d.headingWeight, fontSize: 13, color: d.heading, ...slant(d) }}>
                  {d.upper ? p.title.trim().toUpperCase() : p.title.trim()}
                </Text>
              ) : null}
              {p.description.trim() ? (
                <Text
                  style={{
                    fontFamily: d.body, fontSize: size(d, 'para'), lineHeight: size(d, 'paraLineHeight'), color: d.text,
                    marginTop: p.title.trim() ? 4 : 0,
                  }}
                >
                  {p.description.trim()}
                </Text>
              ) : null}
            </View>
          </View>
        ))}
      </View>
    </View>
  )
}

/** Prime Pet's card for a video written from scratch: a paw, "Roteiro original" and the brand. */
function OriginalCard({ d, w, h, brand }: { d: Design; w: number; h: number; brand: string }) {
  const cx = w / 2
  return (
    <View style={{ width: w, height: h, borderRadius: 9, backgroundColor: d.accent, position: 'relative' }}>
      <Svg style={{ position: 'absolute', top: 0, left: 0 }} width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
        <Ellipse cx={cx + 0.25} cy={h * 0.4418} rx={10.15} ry={8.3} fill="#FFFFFF" />
        <Ellipse cx={cx - 11.7} cy={h * 0.3897} rx={4.3} ry={5.35} fill="#FFFFFF" />
        <Ellipse cx={cx - 3.9} cy={h * 0.3624} rx={4.2} ry={5.5} fill="#FFFFFF" />
        <Ellipse cx={cx + 4.4} cy={h * 0.3624} rx={4.2} ry={5.5} fill="#FFFFFF" />
        <Ellipse cx={cx + 12.2} cy={h * 0.3897} rx={4.3} ry={5.35} fill="#FFFFFF" />
      </Svg>
      <View style={{ position: 'absolute', left: 0, right: 0, top: h * OC.titleTop, alignItems: 'center' }}>
        <Text style={{ fontFamily: d.headingFont, fontWeight: d.headingWeight, fontSize: 16, color: '#FFFFFF' }}>Roteiro original</Text>
        <Text style={{ fontFamily: d.body, fontWeight: 700, fontSize: 8.5, letterSpacing: OC.brandSpacing, color: '#FFFFFF', marginTop: OC.brandGap }}>
          {brand.toUpperCase()}
        </Text>
      </View>
    </View>
  )
}
const OC = { titleTop: 0.528, brandSpacing: 1.5, brandGap: 0 }

function referenceLabel(v: PdfVideo): string {
  if (v.kind !== 'creative') return 'Vídeo de referência'
  if (v.mediaType === 'carousel') return 'Carrossel de referência'
  if (v.mediaType === 'video') return 'Publicação de referência'
  return 'Imagem de referência'
}

function VideoBlock({ d, v, top, brand }: { d: Design; v: PdfVideo; top: number; brand: string }) {
  // No reference at all: written from scratch, shown as such where the design has a card for it.
  const original = !!d.originalFrame && !v.link && !v.frame
  const para = { fontFamily: d.body, fontSize: size(d, 'para'), lineHeight: size(d, 'paraLineHeight'), color: d.text, marginBottom: d.m?.paraGap ?? 9 }
  const lead = { fontWeight: 700, color: d.strong }
  const box = frameBox(v)
  const creative = v.kind === 'creative'
  const slides = creative && v.mediaType === 'carousel' && (v.slides ?? 0) > 1 ? v.slides! : 0
  return (
    <View style={{ position: 'absolute', top, left: 0, right: 0 }}>
      {/* The frame and its source, linking to the video. */}
      <View style={{ position: 'absolute', left: X0, top: 0, width: FRAME_W }}>
        <Link src={v.link} style={{ textDecoration: 'none' }}>
          <View style={{ width: box.w, height: box.h, position: 'relative' }}>
            {v.frame ? (
              <Image src={v.frame} style={{ width: box.w, height: box.h, borderRadius: 9, objectFit: box.cover ? 'cover' : 'contain' }} />
            ) : original ? (
              <OriginalCard d={d} w={box.w} h={box.h} brand={brand} />
            ) : (
              <View style={{ width: box.w, height: box.h, borderRadius: 9, backgroundColor: d.rule }} />
            )}
            {/* A carousel: which picture this is, of how many. */}
            {slides ? (
              <View
                style={{
                  position: 'absolute', top: 6, right: 6, height: 15, paddingHorizontal: 6, borderRadius: 7.5,
                  backgroundColor: '#000000', opacity: 0.62, justifyContent: 'center',
                }}
              >
                <Text style={{ fontFamily: d.body, fontWeight: 600, fontSize: 7.4, color: '#FFFFFF' }}>1/{slides}</Text>
              </View>
            ) : null}
          </View>
        </Link>
        {original ? (
          // Written from scratch: no reference to link to.
          <>
            <Text style={{ fontFamily: d.body, fontWeight: 700, fontSize: size(d, 'refLabel'), color: d.refColor ?? d.strong, marginTop: d.m?.refTop ?? 7 }}>
              Sem {v.kind === 'creative' ? 'publicação' : 'vídeo'} de referência
            </Text>
            {/* As far below as the reference's account is: there, its underline sits between. */}
            <Text style={{ fontFamily: d.body, fontSize: 8.4, color: d.muted, marginTop: (d.m?.refMetaTop ?? 2) + (d.m?.refUnderline ?? 0), lineHeight: 1.3 }}>
              Criado e gravado de raiz
            </Text>
          </>
        ) : (
          <>
            <Link src={v.link} style={{ textDecoration: 'none', marginTop: d.m?.refTop ?? 7, alignSelf: 'flex-start' }}>
              <View style={{ borderBottomWidth: d.m?.refUnderline ?? 1, borderBottomColor: d.accent, paddingBottom: d.m?.refUnderline ? 0 : 1 }}>
                <Text style={{ fontFamily: d.body, fontWeight: 700, fontSize: size(d, 'refLabel'), color: d.refColor ?? d.strong }}>{referenceLabel(v)}</Text>
              </View>
            </Link>
            <Text style={{ fontFamily: d.body, fontSize: 8.4, color: d.muted, marginTop: d.m?.refMetaTop ?? 2, lineHeight: 1.3 }}>
              {[v.account, v.metric, slides ? `${slides} imagens` : ''].filter(Boolean).join(', ')}
            </Text>
          </>
        )}
      </View>

      {/* The text, centred on the frame. */}
      {/* At least the frame's height: a longer text grows down rather than squeezing. */}
      <View
        style={{
          position: 'absolute', left: d.m?.textLeft ?? 210, width: X1 - (d.m?.textLeft ?? 210) - (d.m?.videoRight ?? d.m?.textRight ?? 0), top: 0, justifyContent: 'center',
          paddingBottom: d.m?.textBottom ?? 0,
          // The creative's frame can be short: its text only grows down, under the page's heading.
          ...(d.m?.centreTall && !creative ? { height: box.h } : { minHeight: box.h }),
        }}
      >
        {/* Never squeezed: a text taller than the column overflows it evenly. */}
        <View style={{ flexShrink: 0 }}>
        {d.titleHang && !creative ? (
          // The number, then the title in its own column: a second line starts under the title.
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', marginBottom: d.m?.titleBottom ?? 8 }}>
            <Text style={{ fontFamily: d.headingFont, fontWeight: d.headingWeight, fontSize: d.numberSize ?? 30, color: d.accent, lineHeight: 1 }}>
              {v.position}
            </Text>
            <Text
              style={{
                flex: 1, marginLeft: 8, marginTop: d.m?.titleTop ?? 10, fontFamily: d.headingFont, fontWeight: d.headingWeight,
                fontSize: d.titleSize ?? 17, lineHeight: d.m?.titleLineHeight ?? 1.1, color: d.heading,
              }}
            >
              {d.upper ? v.title.toUpperCase() : v.title}
            </Text>
          </View>
        ) : (
        <Text style={{ fontFamily: d.headingFont, fontWeight: d.headingWeight, fontSize: d.titleSize ?? 17, color: d.heading, marginBottom: d.m?.titleBottom ?? 8, ...slant(d) }}>
          {/* The creative has no number: its page is headed "O criativo". */}
          {creative ? null : <Text style={{ fontSize: d.numberSize ?? 30, color: d.accent }}>{v.position}</Text>}
          {creative ? null : d.m?.numberGap ?? '\u00a0 '}
          {d.upper ? v.title.toUpperCase() : v.title}
        </Text>
        )}
        <View style={{ flexDirection: 'row', marginBottom: d.m?.tagsBottom ?? 12 }}>
          {v.purpose ? <Tag d={d} filled>{v.purpose}</Tag> : null}
          {v.subject ? <Tag d={d} filled={false}>{v.subject}</Tag> : null}
        </View>
        <Text style={para}>
          <Text style={lead}>A ideia.</Text> {withQuotes(v.idea)}
        </Text>
        <Text style={{ ...para, marginBottom: d.m?.paraGap2 ?? para.marginBottom }}>
          <Text style={lead}>Porque funciona.</Text> {withQuotes(v.why)}
        </Text>
        <Text style={{ ...para, marginBottom: 0 }}>
          <Text style={lead}>Precisamos de</Text> {withQuotes(v.needs)}
        </Text>
        </View>
      </View>
    </View>
  )
}

function PageNumber({ d }: { d: Design }) {
  const two = (n: number) => String(n).padStart(2, '0')
  if (d.pageTotal) {
    // "02/05": two texts, so each keeps its own size on the one baseline.
    return (
      <>
        <Text
          fixed
          style={{ position: 'absolute', top: CF.pageTop, right: 595.28 - X1 + CF.totalWidth, fontFamily: d.headingFont, fontWeight: d.headingWeight, fontSize: 20, color: d.strong, ...slant(d) }}
          render={({ pageNumber }) => two(pageNumber)}
        />
        <Text
          fixed
          style={{ position: 'absolute', top: CF.totalTop, right: 595.28 - X1, fontFamily: d.headingFont, fontWeight: d.headingWeight, fontSize: 10, color: d.pageNumber, ...slant(d) }}
          render={({ totalPages }) => `/${two(totalPages)}`}
        />
      </>
    )
  }
  return (
    <Text
      fixed
      style={
        d.headingPageNumber
          ? { position: 'absolute', top: d.m?.pageTop ?? 799, right: 595.28 - X1, fontFamily: d.headingFont, fontWeight: d.headingWeight, fontSize: 10, color: d.pageNumber }
          : { position: 'absolute', top: 797, right: 595.28 - X1, fontFamily: d.body, fontSize: 8.5, color: d.pageNumber }
      }
      render={({ pageNumber }) => `${pageNumber}`}
    />
  )
}

// ─── The document ───────────────────────────────────────────────────────────

function PlanDocument({ plan }: { plan: PdfPlan }) {
  const d = DESIGNS[plan.theme]
  const videos = plan.videos.filter((v) => v.kind !== 'creative').sort((a, b) => a.position - b.position)
  const creative = plan.videos.find((v) => v.kind === 'creative')
  const linkedin = (plan.linkedin ?? []).filter((p) => p.title.trim() || p.description.trim())
  const total = videos.length

  // Purposes, largest group first, then in the order they first appear.
  const groups: { purpose: string; videos: PdfVideo[] }[] = []
  for (const v of videos) {
    const g = groups.find((x) => x.purpose === v.purpose)
    if (g) g.videos.push(v)
    else groups.push({ purpose: v.purpose, videos: [v] })
  }
  if (d.legendInOrder) {
    // In the order of the design's own list of purposes; any other after, as they first appear.
    const order = designLists(plan.theme).purposes
    const rank = (p: string) => (order.includes(p) ? order.indexOf(p) : order.length)
    groups.sort((a, b) => rank(a.purpose) - rank(b.purpose))
  } else groups.sort((a, b) => b.videos.length - a.videos.length)

  const needs = plan.needs ?? { pessoas: [], produtos: [], espaco: [] }
  const needRows: [string, PlanNeeds['pessoas']][] = (
    [
      ['Pessoas', needs.pessoas],
      ['Produtos', needs.produtos],
      ['Espaço', needs.espaco],
    ] as [string, PlanNeeds['pessoas']][]
  ).filter(([, items]) => items?.length)

  // One line of the needs table: a bullet, the item, the videos it is for.
  const needItem = (item: PlanNeeds['pessoas'][number]) => (
    <View style={{ flexDirection: 'row' }}>
      <View
        style={{
          width: d.m?.bulletSize ?? 4, height: d.m?.bulletSize ?? 4, borderRadius: d.squareBullets ? 0 : (d.m?.bulletSize ?? 4) / 2,
          backgroundColor: d.bullet, marginTop: d.m?.needsBulletTop ?? 5.5, marginRight: (d.m?.bulletGap ?? 13) - (d.m?.bulletSize ?? 4),
        }}
      />
      <Text style={{ flex: 1, fontFamily: d.body, fontSize: size(d, 'needs'), color: d.text, lineHeight: d.m?.needsLineHeight ?? 1.45 }}>
        {item.text} <Text style={{ color: d.muted }}>{videosLabel(item.videos, total)}</Text>
      </Text>
    </View>
  )

  const pageStyle: Styles[string] = { backgroundColor: d.paper, fontFamily: d.body, color: d.text, position: 'relative' }
  const body = { fontFamily: d.body, fontSize: size(d, 'summary'), lineHeight: d.m?.bodyLineHeight ?? 1.55, color: d.text }

  const pairs: PdfVideo[][] = []
  for (let i = 0; i < videos.length; i += 2) pairs.push(videos.slice(i, i + 2))

  return (
    <Document title={`${plan.clientName}: plano de conteúdo, ${monthLabel(plan.month)}`} author="InnoWeb Soluções" language="pt-PT">
      <Page size="A4" style={{ ...pageStyle, paddingBottom: 26 }}>
        <Header d={d} plan={plan} />
        {!['espaco-luanda', 'oluango', 'dermevet', 'cfmoto', 'primepet'].includes(plan.theme) && <Details d={d} plan={plan} />}

        <View
          style={{ paddingLeft: X0, paddingRight: 595.28 - X1 + (d.m?.textRight ?? 0), marginTop: d.m?.contentTop ?? (plan.theme === 'espaco-luanda' ? 19 : 29) }}
        >
          <Heading d={d} first>
            O plano em resumo
          </Heading>
          <Text style={{ ...body, paddingRight: d.m?.summaryRight ?? 0 }}>{plan.summary}</Text>
          {plan.note ? (
            <Text style={{ fontFamily: d.body, fontSize: size(d, 'note'), color: d.muted, marginTop: d.m?.noteTop ?? 8, lineHeight: 1.45 }}>
              {plan.note}
            </Text>
          ) : null}

          <Heading d={d}>Os vídeos desta gravação</Heading>
          <View style={{ flexDirection: 'row', marginTop: d.m?.donutRowTop ?? 4, marginBottom: d.m?.donutRowBottom ?? 0 }} wrap={false}>
            <View style={{ width: d.m?.donutColWidth ?? 154, paddingTop: d.m?.donutTop ?? 0 }}>
              <View style={{ marginLeft: d.m?.donutLeft ?? 0 }}>
                <Donut d={d} groups={groups.map((g) => ({ count: g.videos.length }))} total={total} />
              </View>
            </View>
            <View style={{ flex: 1, paddingRight: d.m?.legendRight ?? 0 }}>
              {groups.map((g, i) => (
                <View key={g.purpose} style={{ marginBottom: d.m?.legendGap ?? (groups.length > 4 ? 5 : 8) }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <View
                      style={{
                        width: d.m?.legendDot ?? 9, height: d.m?.legendDot ?? 9, borderRadius: (d.m?.legendDot ?? 9) / 2,
                        backgroundColor: d.donut[i % d.donut.length], marginRight: d.m?.legendDotGap ?? 7,
                      }}
                    />
                    <Text style={{ fontFamily: d.body, fontWeight: d.sizes ? 700 : 600, fontSize: size(d, 'legendHead'), color: d.legendHead ?? d.strong }}>
                      {g.purpose}
                    </Text>
                    <Text style={{ fontFamily: d.body, fontSize: size(d, 'legendCount'), color: d.muted, marginLeft: d.m?.legendCountGap ?? 7 }}>
                      {g.videos.length} {g.videos.length === 1 ? 'vídeo' : 'vídeos'}
                    </Text>
                  </View>
                  {d.legendInOrder ? (
                    // Whole items, wrapped as blocks: a title is never split, nor squeezed onto a line.
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginLeft: d.m?.legendItemsLeft ?? 16, marginTop: d.m?.legendItemsTop ?? 3 }}>
                      {g.videos.map((v) => (
                        <Text
                          key={v.position}
                          style={{
                            fontFamily: d.body, fontSize: size(d, 'legendItems'), color: d.legendTitle ?? d.text,
                            lineHeight: d.m?.legendLineHeight ?? 1.45, marginRight: d.m?.legendItemGap ?? 10,
                          }}
                        >
                          <Text style={{ fontWeight: 700, color: d.legendNumber ?? d.strong }}>{v.position}</Text> {v.title}
                        </Text>
                      ))}
                    </View>
                  ) : (
                    <Text style={{ fontFamily: d.body, fontSize: size(d, 'legendItems'), color: d.legendTitle ?? d.text, marginLeft: d.m?.legendItemsLeft ?? 16, marginTop: d.m?.legendItemsTop ?? 3, lineHeight: d.m?.legendLineHeight ?? 1.45 }}>
                      {g.videos.map((v, j) => (
                        <Text key={v.position}>
                          <Text style={{ fontWeight: 700, color: d.legendNumber ?? d.strong }}>{v.position}</Text> {v.title}
                          {j < g.videos.length - 1 ? d.m?.legendSep ?? '\u00a0\u00a0\u00a0\u00a0 ' : ''}
                        </Text>
                      ))}
                    </Text>
                  )}
                </View>
              ))}
            </View>
          </View>

          {needRows.length > 0 && (
            <>
              <Heading d={d}>O que precisamos de vocês</Heading>
              <View style={{ borderTopWidth: 0.75, borderTopColor: d.rule, marginTop: d.m?.needsTableTop ?? 0 }}>
                {needRows.map(([label, items]) => {
                  // Two columns, filled across then down, as in the originals.
                  const cols = [items.filter((_, i) => i % 2 === 0), items.filter((_, i) => i % 2 === 1)]
                  return (
                    <View
                      key={label}
                      wrap={false}
                      style={{ flexDirection: 'row', paddingTop: d.m?.needsPadV ?? 8, paddingBottom: d.m?.needsPadBottom ?? d.m?.needsPadV ?? 8, borderBottomWidth: 0.75, borderBottomColor: d.rule }}
                    >
                      <Text style={{ width: d.m?.needsLabelWidth ?? 76, fontFamily: d.body, fontWeight: 700, fontSize: size(d, 'needsLabel'), color: d.needsLabel, marginTop: d.m?.needsLabelTop ?? 2 }}>
                        {label}
                      </Text>
                      {d.needsPairs ? (
                        // A grid: the two items of each pair start on the same line.
                        <View style={{ flex: 1 }}>
                          {cols[0].map((left, k) => (
                            <View key={k} style={{ flexDirection: 'row', marginTop: k === 0 ? 0 : d.m?.needsItemGap ?? 5 }}>
                              <View style={{ width: d.m?.needsColWidth ?? 207, paddingRight: d.m?.needsColGap ?? 10 }}>{needItem(left)}</View>
                              <View style={{ flex: 1 }}>{cols[1][k] ? needItem(cols[1][k]) : null}</View>
                            </View>
                          ))}
                        </View>
                      ) : (
                        cols.map((col, ci) => (
                          <View
                            key={ci}
                            // A measured first column; the second takes what is left.
                            style={d.m?.needsColWidth ? (ci === 0 ? { width: d.m.needsColWidth, paddingRight: 10 } : { flex: 1 }) : { width: 207, paddingRight: 10 }}
                          >
                            {col.map((item, ii) => (
                              <View key={ii} style={{ marginTop: ii === 0 ? 0 : d.m?.needsItemGap ?? 5 }}>
                                {needItem(item)}
                              </View>
                            ))}
                          </View>
                        ))
                      )}
                    </View>
                  )
                })}
              </View>
            </>
          )}
        </View>
        <PageNumber d={d} />
      </Page>

      {pairs.map((pair, pi) => (
        <Page key={pi} size="A4" style={pageStyle}>
          <Image src={abs('/streamline/innoweb-wide.png')} style={{ position: 'absolute', top: 45, left: 407, width: 137, height: 34 }} />
          {pair.map((v, i) => (
            <VideoBlock key={v.position} d={d} v={v} top={143 + i * 324} brand={plan.clientName} />
          ))}
          <PageNumber d={d} />
        </Page>
      ))}

      {/* O criativo: its own page after the videos, laid out as a video, with the LinkedIn posts under it. */}
      {creative && (
        <Page size="A4" style={pageStyle}>
          <Image src={abs('/streamline/innoweb-wide.png')} style={{ position: 'absolute', top: 45, left: 407, width: 137, height: 34 }} />
          <View style={{ position: 'absolute', top: 92, left: X0 }}>
            <HeadingTitle d={d}>O criativo</HeadingTitle>
          </View>
          <VideoBlock d={d} v={creative} top={143} brand={plan.clientName} />
          {linkedin.length > 0 && (
            <View style={{ position: 'absolute', top: 440, left: X0, right: 595.28 - X1 }}>
              <LinkedInPosts d={d} posts={linkedin} />
            </View>
          )}
          <PageNumber d={d} />
        </Page>
      )}

      {/* No creative: the LinkedIn posts on a page of their own. */}
      {!creative && linkedin.length > 0 && (
        <Page size="A4" style={pageStyle}>
          <Image src={abs('/streamline/innoweb-wide.png')} style={{ position: 'absolute', top: 45, left: 407, width: 137, height: 34 }} />
          <View style={{ position: 'absolute', top: 92, left: X0, right: 595.28 - X1 }}>
            <LinkedInPosts d={d} posts={linkedin} />
          </View>
          <PageNumber d={d} />
        </Page>
      )}
    </Document>
  )
}

/**
 * Fetches a picture into a data URL, with its own size, so a slow or failing
 * one fails here and the creative's frame can take the picture's shape.
 */
export async function loadPicture(url: string): Promise<{ src: string; width: number; height: number } | null> {
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    let blob = await res.blob()
    const bitmap = await createImageBitmap(blob)
    const { width, height } = bitmap
    // react-pdf draws JPEG and PNG only; anything else (a WebP cover) is
    // redrawn as a JPEG first.
    if (!/image\/(jpe?g|png)/.test(blob.type)) {
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0)
      blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not convert the picture.'))), 'image/jpeg', 0.9),
      )
    }
    bitmap.close()
    const src = await new Promise<string | null>((resolve) => {
      const r = new FileReader()
      r.onload = () => resolve(r.result as string)
      r.onerror = () => resolve(null)
      r.readAsDataURL(blob)
    })
    return src ? { src, width, height } : null
  } catch {
    return null
  }
}

/** Fetches a picture into a data URL, so a slow or failing one fails here. */
export async function toDataUrl(url: string): Promise<string | null> {
  return (await loadPicture(url))?.src ?? null
}

export async function buildPlanPdf(plan: PdfPlan): Promise<Blob> {
  registerFonts()
  return pdf(<PlanDocument plan={plan} />).toBlob()
}

/** "Okulya_Cafe_Plano_de_Conteudo_Dezembro_2026_1.pdf" */
export function planFileName(clientName: string, month: string, half: 1 | 2) {
  const [y, m] = month.split('-').map(Number)
  const ascii = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
  const monthName = MONTHS[m - 1]
  return `${ascii(clientName)}_Plano_de_Conteudo_${ascii(monthName[0].toUpperCase() + monthName.slice(1))}_${y}_${half}.pdf`
}
