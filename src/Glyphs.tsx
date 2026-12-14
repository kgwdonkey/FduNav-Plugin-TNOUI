import type { IconName } from '@host/shared/plugins'
import { Icon } from '@host/renderer/src/Icon'

// Line drawings share a 24-unit grid. Secondary strokes carry the small
// brass/ivory details that remain legible at toolbar scale.
const marks = {
    dashboard: ['#7fdfd2', 'M3 4h18v14H3z M8 21h8M12 18v3', 'M5 12h3l2-4 3 7 2-5 2 2h2'],
    daily: [
        '#efc285',
        'M5 3h16v16q0 2-2 2H5q-2 0-2-2V8h2M6 3v16q0 2-1 2M9 7h9M9 17h9',
        'M9 10h4v4H9zM16 10h2m-2 4h2'
    ],
    notices: ['#ff9982', 'M3 10h4l12-6v14L7 14H3zM7 10v4l2 6h3l-1.5-5M21 9v4', 'M11 6l-1-3M7 8 4 5M14 5l1-3'],
    chat: ['#c5adff', 'M3 4h18v13H11l-5 4v-4H3z', 'M6 8l3 2-3 2 M12 13h5'],
    mail: ['#83c4ff', 'M3 7h18v13H3zM3 8l9 7 9-7', 'M7 3h10M3 20l6-6m12 6-6-6'],
    calendar: ['#9fbfff', 'M3 5h18v16H3zM3 10h18M8 3v4m8-4v4', 'M7 14h2m3 0h1m3 0h1M7 17h2m3 0h1'],
    todos: ['#ade58d', 'M8 5H4v16h16V5h-4M8 3h8v4H8z', 'M7 13l3 3 7-6'],
    decisions: ['#ffd376', 'M3 5h8v6H3zM13 13h8v6h-8zM7 11v5h6', 'M15 6h5m-2-2 2 2-2 2M3 20h5'],
    overview: ['#87d9ec', 'M2 9l10-6 10 6H2zm2 9h16M2 21h20M5 11v5m14-5v5', 'M10 11v5m4-5v5'],
    campus: [
        '#93e3ac',
        'M2 5l7-2 6 3 7-2v15l-7 2-6-3-7 2zM9 3v6m6 7v5',
        'M6 14l3-2 4 1 4-4m-1-1 2 2m-2 0 2-2'
    ],
    week: ['#88c9ff', 'M2 5h20v15H2zM2 9h20M7 9v11M17 9v11', 'M10 12h4m-4 4h4M4 3v3m16-3v3'],
    tree: ['#ebc680', 'M9 2h6v6H9zM3 16h6v6H3zm12 0h6v6h-6z', 'M12 8v4M6 16v-4h12v4'],
    desk: ['#79dccd', 'M3 3h7v10H3zm11 8h7v10h-7z', 'M14 3h7v4h-7zM3 17h7v4H3z'],
    replay: ['#e0abf2', 'M3 4h18v16H3zM3 8h18M3 16h18', 'M7 4v4m10-4v4m-10 8v4m10-4v4M11 10l3 2-3 2z'],
    manager: ['#e39984', 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10', 'M7 5l9 4v4'],
    science: ['#9edbf4', 'M3 17C-1 10 18 1 21 7S6 23 3 17zM3 7C7 1 24 11 21 17S-1 13 3 7z', 'M11 11h2v2h-2z'],
    chemistry: [
        '#91dfbc',
        'M9 3h6m-5 0v7l-6 9q-1 2 1 2h14q2 0 1-2l-6-9V3',
        'M8 14q2-2 4 0t4 0M10 17h.3m4 1h.3'
    ],
    math: ['#e6b3f9', 'M18 7V4H5l8 8-8 8h13v-3', 'M15 11h6m-3-3v6'],
    code: ['#89dedc', 'M8 6l-6 6 6 6M16 6l6 6-6 6', 'M14 3l-4 18'],
    sport: [
        '#abe781',
        'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M5 7q5 1 7 5t1 9M12 12q1-5 6-6',
        'M9 4q6 2 6 6m5-1q-1 6-8 7M3 13q4 3 9-1'
    ],
    literature: [
        '#ffd68c',
        'M12 7Q8 3 2 5v14q5-2 10 1 5-3 10-1V5q-6-2-10 2zM12 7v13',
        'M5 9l4 1m-4 3 4 1m6-4 4-1m-4 5 4-1'
    ],
    language: ['#eeac8a', 'M2 6h12M8 3v3m3 0q-1 8-9 11m3-8q1 4 6 6', 'M12 21l5-12 5 12m-8-4h6'],
    history: ['#ebbf89', 'M4 21h16M5 3h14v4H5zM6 17h12v4H6zM7 7v10m10-10v10', 'M11 7v10m3-10v10'],
    biology: ['#b4df84', 'M20 3Q1 3 5 18q16 4 15-15zM3 21 16 8', 'M10 14H16M12 12V8'],
    civics: [
        '#f2a8a1',
        'M12 3v15m-6 3h12M4 7l8-2 8 2M4 7 2 14h6L4 7zm16 0-4 7h6z',
        'M2 14q2 4 6 0m8 0q3 4 6 0M9 18h6'
    ],
    lab: ['#f2b08f', 'M4 21h16M6 18q12 2 12-7a6 6 0 0 0-3-5M10 2l5 2-5 10-5-2z', 'M4 15h8M8 4l5 2'],
    lecture: ['#91c9ff', 'M3 4h18v12H3zM12 16v4m-4 1h8', 'M7 12l4-4 3 3 4-4'],
    exam: ['#ffab79', 'M12 3H4v18h16v-9M7 8h4m-4 4h2', 'M11 16l1-4 8-9 2 2-8 10-3 1z'],
    meeting: [
        '#91e2de',
        'M6 9a3 3 0 1 0 6 0 3 3 0 1 0-6 0M2 20q0-6 7-6t7 6H2z',
        'M15 6a3 3 0 0 1 0 6m2 2q5 0 5 6h-3'
    ],
    arts: [
        '#f3accc',
        'M8 17V5l12-2v12M8 9l12-2',
        'M8 17a3 2.5 0 1 1-6 0 3 2.5 0 1 1 6 0m12-2a3 2.5 0 1 1-6 0 3 2.5 0 1 1 6 0'
    ],
    course: ['#b5c9fa', 'M2 9l10-5 10 5-10 5L2 9zm4 3v5q6 5 12 0v-5', 'M22 9v8m-1 2h2'],
    reminder: ['#efb7a4', 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0', 'M12 6v6l4 3']
} as const
export type Glyph = keyof typeof marks
export function tint(name: string) {
    return Object.hasOwn(marks, name) ? marks[name as Glyph][0] : '#91d5d0'
}
export function GlyphIcon({ name, fallback = 'puzzle' }: { name: string; fallback?: IconName }) {
    if (!Object.hasOwn(marks, name)) return <Icon name={fallback} />
    const [, primary, detail] = marks[name as Glyph]
    return (
        <svg
            viewBox="0 0 24 24"
            data-symbol={name}
            className="tn-symbol"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
            strokeLinecap="round"
        >
            <path d={primary} />
            <path className="tn-symbol-etch" d={detail} />
        </svg>
    )
}
