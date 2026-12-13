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
  Document, Font, Image, Link, Page, Path, Svg, Circle, Text, View, pdf, type Styles,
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
import type { ReactNode } from 'react'
import type { PlanNeeds, PlanTheme } from '../../store/streamlineStore'

const abs = (u: string) => new URL(u, window.location.origin).href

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
  // Whole words only, as in the originals.
  Font.registerHyphenationCallback((word) => [word])
}

// ─── The four designs ───────────────────────────────────────────────────────

interface Design {
  paper: string
  /** Body text. */
  text: string
  /** Bold lead-ins, labels and legend numbers. */
  strong: string
  muted: string
  /** Headings and video titles. */
  heading: string
  headingFont: 'Caprasimo' | 'Playfair'
  headingWeight: number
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

const DESIGNS: Record<PlanTheme, Design> = {
  okulya: {
    paper: '#FFFEFB', text: '#2A1810', strong: '#2A1810', muted: '#5E4A3B',
    heading: '#2A1810', headingFont: 'Caprasimo', headingWeight: 400,
    accent: '#EE9B22', bullet: '#EE9B22',
    tagFill: '#FFD48A', tagFillText: '#2A1810', tagLine: '#D9D2CC', tagLineText: '#2A1810',
    donut: ['#EE9B22', '#2A1810', '#A9D8EA', '#FFD48A', '#B9673A', '#7C97D6', '#5E4A3B'],
    centre: '#2A1810', pageNumber: '#5E4A3B', rule: '#E8E2DC',
    detailLabel: '#5E4A3B', detailValue: '#2A1810', needsLabel: '#2A1810',
  },
  bessangana: {
    paper: '#FFFEFB', text: '#2A1D12', strong: '#2A1D12', muted: '#5E4A3B',
    heading: '#2A1D12', headingFont: 'Playfair', headingWeight: 900,
    accent: '#DC9E2C', bullet: '#DC9E2C',
    tagFill: '#F8D98E', tagFillText: '#2A1D12', tagLine: '#D9D2CC', tagLineText: '#2A1D12',
    donut: ['#DC9E2C', '#2A1D12', '#B9673A', '#8A5A1C', '#F8D98E', '#5E4A3B', '#C9A35A'],
    centre: '#2A1D12', pageNumber: '#5E4A3B', rule: '#E8E2DC',
    detailLabel: '#5E4A3B', detailValue: '#2A1D12', needsLabel: '#2A1D12',
  },
  'espaco-luanda': {
    paper: '#FFFFFF', text: '#1E1E1E', strong: '#111111', muted: '#62605D',
    heading: '#111111', headingFont: 'Playfair', headingWeight: 900,
    accent: '#E8632F', bullet: '#E8632F',
    tagFill: '#E8632F', tagFillText: '#FFFFFF', tagLine: '#C9A35A', tagLineText: '#111111',
    donut: ['#111111', '#E8632F', '#8A6A2F', '#C9A35A', '#A8401B', '#62605D', '#E0B98A'],
    centre: '#C9A35A', pageNumber: '#C9A35A', rule: '#E6E4E1',
    detailLabel: '#8F8A84', detailValue: '#FFFFFF', needsLabel: '#111111',
    headingBar: '#C9A35A',
  },
  'sra-tasca': {
    paper: '#FFFFFF', text: '#1D2333', strong: '#1D2333', muted: '#5A6380',
    heading: '#1A2F6E', headingFont: 'Playfair', headingWeight: 900,
    accent: '#C9A35A', bullet: '#C9A35A',
    tagFill: '#1A2F6E', tagFillText: '#FFFFFF', tagLine: '#C9A35A', tagLineText: '#1A2F6E',
    donut: ['#1A2F6E', '#2E4DA0', '#7C97D6', '#5B86D6', '#C9A35A', '#5A6380', '#B7C6EA'],
    centre: '#C9A35A', pageNumber: '#C9A35A', rule: '#E3E6EE',
    detailLabel: '#5A6380', detailValue: '#1A2F6E', needsLabel: '#1A2F6E',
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
const videosLabel = (ns: number[]) => {
  if (!ns.length) return ''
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
  const R = 58
  const r = 31.5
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
        <Text style={{ fontFamily: d.headingFont, fontWeight: d.headingWeight, fontSize: 24, color: d.centre, lineHeight: 1 }}>{total}</Text>
        <Text style={{ fontFamily: 'Hanken', fontSize: 9.8, color: d.muted, marginTop: 4 }}>vídeos</Text>
      </View>
    </View>
  )
}

function Heading({ d, children, first }: { d: Design; children: string; first?: boolean }) {
  return (
    <View style={{ marginTop: first ? 0 : 20, marginBottom: 10 }}>
      <Text style={{ fontFamily: d.headingFont, fontWeight: d.headingWeight, fontSize: 16, color: d.heading }}>{children}</Text>
      {d.headingBar && <View style={{ width: 28, height: 1.3, backgroundColor: d.headingBar, marginTop: 7 }} />}
    </View>
  )
}

function Details({ d, plan }: { d: Design; plan: PdfPlan }) {
  const cols = [
    ['Gravação', recordingLabel(plan.recordingDate)],
    ['Hora', plan.time],
    ['Local', plan.location],
  ].filter(([, v]) => v)
  const label = { fontFamily: 'Hanken', fontSize: plan.theme === 'espaco-luanda' ? 8.5 : 9, color: d.detailLabel, marginBottom: plan.theme === 'espaco-luanda' ? 4 : 6 }
  const value = { fontFamily: 'Hanken', fontWeight: 600, fontSize: 11, color: d.detailValue }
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
  return (
    <View
      style={{
        height: 20,
        paddingHorizontal: 9,
        borderRadius: 10,
        borderWidth: 0.75,
        borderColor: filled ? d.tagFill : d.tagLine,
        backgroundColor: filled ? d.tagFill : 'transparent',
        justifyContent: 'center',
        marginRight: 6,
      }}
    >
      <Text style={{ fontFamily: 'Hanken', fontWeight: 600, fontSize: 8.4, color: filled ? d.tagFillText : d.tagLineText }}>{children}</Text>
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

function referenceLabel(v: PdfVideo): string {
  if (v.kind !== 'creative') return 'Vídeo de referência'
  if (v.mediaType === 'carousel') return 'Carrossel de referência'
  if (v.mediaType === 'video') return 'Publicação de referência'
  return 'Imagem de referência'
}

function VideoBlock({ d, v, top }: { d: Design; v: PdfVideo; top: number }) {
  const para = { fontFamily: 'Hanken', fontSize: 10.1, lineHeight: 1.485, color: d.text, marginBottom: 9 }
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
                <Text style={{ fontFamily: 'Hanken', fontWeight: 600, fontSize: 7.4, color: '#FFFFFF' }}>1/{slides}</Text>
              </View>
            ) : null}
          </View>
        </Link>
        <Link src={v.link} style={{ textDecoration: 'none', marginTop: 7, alignSelf: 'flex-start' }}>
          <View style={{ borderBottomWidth: 1, borderBottomColor: d.accent, paddingBottom: 1 }}>
            <Text style={{ fontFamily: 'Hanken', fontWeight: 700, fontSize: 8.4, color: d.strong }}>{referenceLabel(v)}</Text>
          </View>
        </Link>
        <Text style={{ fontFamily: 'Hanken', fontSize: 8.4, color: d.muted, marginTop: 2, lineHeight: 1.3 }}>
          {[v.account, v.metric, slides ? `${slides} imagens` : ''].filter(Boolean).join(', ')}
        </Text>
      </View>

      {/* The text, centred on the frame. */}
      {/* At least the frame's height: a longer text grows down rather than squeezing. */}
      <View style={{ position: 'absolute', left: 210, width: X1 - 210, top: 0, minHeight: box.h, justifyContent: 'center' }}>
        <Text style={{ fontFamily: d.headingFont, fontWeight: d.headingWeight, fontSize: 17, color: d.heading, marginBottom: 8 }}>
          {/* The creative has no number: its page is headed "O criativo". */}
          {creative ? null : <Text style={{ fontSize: 30, color: d.accent }}>{v.position}</Text>}
          {creative ? null : '\u00a0 '}
          {v.title}
        </Text>
        <View style={{ flexDirection: 'row', marginBottom: 12 }}>
          {v.purpose ? <Tag d={d} filled>{v.purpose}</Tag> : null}
          {v.subject ? <Tag d={d} filled={false}>{v.subject}</Tag> : null}
        </View>
        <Text style={para}>
          <Text style={lead}>A ideia.</Text> {withQuotes(v.idea)}
        </Text>
        <Text style={para}>
          <Text style={lead}>Porque funciona.</Text> {withQuotes(v.why)}
        </Text>
        <Text style={{ ...para, marginBottom: 0 }}>
          <Text style={lead}>Precisamos de</Text> {withQuotes(v.needs)}
        </Text>
      </View>
    </View>
  )
}

function PageNumber({ d }: { d: Design }) {
  return (
    <Text
      fixed
      style={{ position: 'absolute', top: 797, right: 595.28 - X1, fontFamily: 'Hanken', fontSize: 8.5, color: d.pageNumber }}
      render={({ pageNumber }) => `${pageNumber}`}
    />
  )
}

// ─── The document ───────────────────────────────────────────────────────────

function PlanDocument({ plan }: { plan: PdfPlan }) {
  const d = DESIGNS[plan.theme]
  const videos = plan.videos.filter((v) => v.kind !== 'creative').sort((a, b) => a.position - b.position)
  const creative = plan.videos.find((v) => v.kind === 'creative')
  const total = videos.length

  // Purposes, largest group first, then in the order they first appear.
  const groups: { purpose: string; videos: PdfVideo[] }[] = []
  for (const v of videos) {
    const g = groups.find((x) => x.purpose === v.purpose)
    if (g) g.videos.push(v)
    else groups.push({ purpose: v.purpose, videos: [v] })
  }
  groups.sort((a, b) => b.videos.length - a.videos.length)

  const needs = plan.needs ?? { pessoas: [], produtos: [], espaco: [] }
  const needRows: [string, PlanNeeds['pessoas']][] = (
    [
      ['Pessoas', needs.pessoas],
      ['Produtos', needs.produtos],
      ['Espaço', needs.espaco],
    ] as [string, PlanNeeds['pessoas']][]
  ).filter(([, items]) => items?.length)

  const pageStyle: Styles[string] = { backgroundColor: d.paper, fontFamily: 'Hanken', color: d.text, position: 'relative' }
  const body = { fontFamily: 'Hanken', fontSize: 10.8, lineHeight: 1.55, color: d.text }

  const pairs: PdfVideo[][] = []
  for (let i = 0; i < videos.length; i += 2) pairs.push(videos.slice(i, i + 2))

  return (
    <Document title={`${plan.clientName}: plano de conteúdo, ${monthLabel(plan.month)}`} author="InnoWeb Soluções" language="pt-PT">
      <Page size="A4" style={{ ...pageStyle, paddingBottom: 26 }}>
        <Header d={d} plan={plan} />
        {plan.theme !== 'espaco-luanda' && <Details d={d} plan={plan} />}

        <View style={{ paddingLeft: X0, paddingRight: 595.28 - X1, marginTop: plan.theme === 'espaco-luanda' ? 19 : 29 }}>
          <Heading d={d} first>
            O plano em resumo
          </Heading>
          <Text style={body}>{plan.summary}</Text>
          {plan.note ? (
            <Text style={{ fontFamily: 'Hanken', fontSize: 9.6, color: d.muted, marginTop: 8, lineHeight: 1.45 }}>{plan.note}</Text>
          ) : null}

          <Heading d={d}>Os vídeos desta gravação</Heading>
          <View style={{ flexDirection: 'row', marginTop: 4 }} wrap={false}>
            <View style={{ width: 154 }}>
              <Donut d={d} groups={groups.map((g) => ({ count: g.videos.length }))} total={total} />
            </View>
            <View style={{ flex: 1 }}>
              {groups.map((g, i) => (
                <View key={g.purpose} style={{ marginBottom: groups.length > 4 ? 5 : 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <View style={{ width: 9, height: 9, borderRadius: 4.5, backgroundColor: d.donut[i % d.donut.length], marginRight: 7 }} />
                    <Text style={{ fontFamily: 'Hanken', fontWeight: 600, fontSize: 10.6, color: d.strong }}>{g.purpose}</Text>
                    <Text style={{ fontFamily: 'Hanken', fontSize: 9.4, color: d.muted, marginLeft: 7 }}>
                      {g.videos.length} {g.videos.length === 1 ? 'vídeo' : 'vídeos'}
                    </Text>
                  </View>
                  <Text style={{ fontFamily: 'Hanken', fontSize: 9.4, color: d.text, marginLeft: 16, marginTop: 3, lineHeight: 1.45 }}>
                    {g.videos.map((v, j) => (
                      <Text key={v.position}>
                        <Text style={{ fontWeight: 700, color: d.strong }}>{v.position}</Text> {v.title}
                        {j < g.videos.length - 1 ? '\u00a0\u00a0\u00a0\u00a0 ' : ''}
                      </Text>
                    ))}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          {needRows.length > 0 && (
            <>
              <Heading d={d}>O que precisamos de vocês</Heading>
              <View style={{ borderTopWidth: 0.75, borderTopColor: d.rule }}>
                {needRows.map(([label, items]) => {
                  // Two columns, filled across then down, as in the originals.
                  const cols = [items.filter((_, i) => i % 2 === 0), items.filter((_, i) => i % 2 === 1)]
                  return (
                    <View
                      key={label}
                      wrap={false}
                      style={{ flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 0.75, borderBottomColor: d.rule }}
                    >
                      <Text style={{ width: 76, fontFamily: 'Hanken', fontWeight: 700, fontSize: 10.4, color: d.needsLabel, marginTop: 2 }}>
                        {label}
                      </Text>
                      {cols.map((col, ci) => (
                        <View key={ci} style={{ width: 207, paddingRight: 10 }}>
                          {col.map((item, ii) => (
                            <View key={ii} style={{ flexDirection: 'row', marginTop: ii === 0 ? 0 : 5 }}>
                              <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: d.bullet, marginTop: 5.5, marginRight: 9 }} />
                              <Text style={{ flex: 1, fontFamily: 'Hanken', fontSize: 9.6, color: d.text, lineHeight: 1.45 }}>
                                {item.text} <Text style={{ color: d.muted }}>{videosLabel(item.videos)}</Text>
                              </Text>
                            </View>
                          ))}
                        </View>
                      ))}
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
            <VideoBlock key={v.position} d={d} v={v} top={143 + i * 324} />
          ))}
          <PageNumber d={d} />
        </Page>
      ))}

      {/* O criativo: its own page after the videos, laid out as a video. */}
      {creative && (
        <Page size="A4" style={pageStyle}>
          <Image src={abs('/streamline/innoweb-wide.png')} style={{ position: 'absolute', top: 45, left: 407, width: 137, height: 34 }} />
          <View style={{ position: 'absolute', top: 92, left: X0 }}>
            <Text style={{ fontFamily: d.headingFont, fontWeight: d.headingWeight, fontSize: 16, color: d.heading }}>O criativo</Text>
            {d.headingBar && <View style={{ width: 28, height: 1.3, backgroundColor: d.headingBar, marginTop: 7 }} />}
          </View>
          <VideoBlock d={d} v={creative} top={143} />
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
